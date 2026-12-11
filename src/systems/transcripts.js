// Generazione dei transcript dei ticket in un unico file HTML.
// Lo stesso file viene allegato all'archivio e pubblicato online.

const MAX_MESSAGES = 1000;

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function formatDate(value) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return escapeHtml(value);
  return date.toLocaleString('it-IT', { timeZone: 'Europe/Rome' });
}

/** Data e ora come nel transcript: "07/11/2026 15:14:43". */
function formatTimestamp(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const day = date.toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });
  const time = date.toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour12: false });
  return `${day} ${time}`;
}

/** Scarica i messaggi del canale dal più vecchio al più recente (max 1000). */
async function fetchTranscriptMessages(channel) {
  const messages = [];
  let before;
  for (let page = 0; page < 10 && messages.length < MAX_MESSAGES; page++) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) }).catch(() => null);
    if (!batch?.size) break;
    messages.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  messages.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  return messages.slice(0, MAX_MESSAGES);
}

function isImageAttachment(file) {
  if (String(file?.contentType || '').startsWith('image/')) return true;
  if (file?.width && file?.height) return true;
  return /\.(png|jpe?g|gif|webp|avif)$/i.test(String(file?.name || ''));
}

function renderAttachments(message) {
  const files = [...(message.attachments?.values?.() || [])];
  return files.map(file => {
    const name = escapeHtml(file?.name || 'Allegato');
    const url = escapeHtml(file?.url || '');
    if (!url) return `<div class="chatlog__attachment">📎 ${name}</div>`;
    if (isImageAttachment(file)) {
      return `<div class="chatlog__attachment"><img class="chatlog__attachment-thumbnail" src="${url}" alt="${name}" loading="lazy"></div>`;
    }
    return `<div class="chatlog__attachment">📎 <a href="${url}" target="_blank" rel="noopener noreferrer">${name}</a></div>`;
  }).join('');
}

function renderEmbeds(message) {
  return (message.embeds || []).map(embed => {
    const data = embed?.data || embed || {};
    const color = Number(data.color) > 0 ? `#${Number(data.color).toString(16).padStart(6, '0')}` : '#5f00b8';
    const title = data.title ? `<div class="chatlog__embed-title">${escapeHtml(data.title)}</div>` : '';
    const description = data.description ? `<div class="chatlog__embed-description">${escapeHtml(data.description).replace(/\n/g, '<br>')}</div>` : '';
    const fields = (Array.isArray(data.fields) ? data.fields : []).map(field =>
      `<div class="chatlog__embed-field"><div class="chatlog__embed-field-name">${escapeHtml(field?.name || '')}</div><div class="chatlog__embed-field-value">${escapeHtml(field?.value || '').replace(/\n/g, '<br>')}</div></div>`
    ).join('');
    const image = data.image?.url
      ? `<img class="chatlog__attachment-thumbnail" src="${escapeHtml(data.image.url)}" alt="" loading="lazy">`
      : '';
    const footer = data.footer?.text ? `<div class="chatlog__embed-footer">${escapeHtml(data.footer.text)}</div>` : '';
    if (!title && !description && !fields && !image && !footer) return '';
    return `<div class="chatlog__embed" style="--embed-color: ${color};">${title}${description}${fields ? `<div class="chatlog__embed-fields">${fields}</div>` : ''}${image}${footer}</div>`;
  }).join('');
}

function renderBadge(message) {
  if (message.webhookId) return '<span class="badge">WEBHOOK</span>';
  if (message.author?.bot) return '<span class="badge">BOT</span>';
  return '';
}

function renderMessage(message) {
  const author = message.author?.displayName || message.author?.globalName || message.author?.username
    || message.author?.tag || 'Utente sconosciuto';
  const avatarUrl = message.author?.displayAvatarURL?.({ extension: 'png', size: 1024 }) || '';
  const avatar = avatarUrl
    ? `<img class="chatlog__avatar" src="${escapeHtml(avatarUrl)}" alt="Avatar" loading="lazy">`
    : '';
  const raw = typeof message.content === 'string' && message.content.length
    ? message.content
    : String(message.cleanContent || '');
  const content = escapeHtml(raw).replace(/\n/g, '<br>');

  return `<div class="chatlog__message-group"><div class="chatlog__message"><div class="chatlog__message-aside">${avatar}</div><div class="chatlog__message-primary"><div class="chatlog__header"><span class="chatlog__author-name">${escapeHtml(author)}</span>${renderBadge(message)}<span class="chatlog__timestamp">${escapeHtml(formatTimestamp(message.createdTimestamp))}</span></div><div class="chatlog__content">${content}</div>${renderAttachments(message)}${renderEmbeds(message)}</div></div></div>`;
}

/** Nome leggibile del membro; se il fetch fallisce si usa "utente <id>". */
async function resolveMemberName(guild, userId) {
  if (!userId) return null;
  try {
    const member = await guild?.members?.fetch?.(userId);
    if (!member) return null;
    const name = member.displayName || member.user?.globalName || member.user?.username || member.user?.tag;
    return name ? String(name) : null;
  } catch {
    return null;
  }
}

const STYLE = `
      body {
        background-color: #36393f;
        font-family: 'gg sans', 'Helvetica Neue', Helvetica, Arial, sans-serif;
        font-size: 16px;
        color: #fff;
        margin: 0;
        padding: 20px;
      }
      .panel {
        background-color: #2f3136;
        padding: 15px 20px;
        border-radius: 8px;
        margin-bottom: 20px;
        border-left: 5px solid #5f00b8;
        box-shadow: 0 4px 10px rgba(0,0,0,0.3);
      }
      .panel h1 {
        margin: 0 0 10px 0;
        font-size: 22px;
        color: #ffffff;
      }
      .panel p {
        margin: 4px 0;
        color: #b9bbbe;
        font-size: 14px;
      }
      .chatlog__message-group {
        display: flex;
        margin-bottom: 12px;
        padding: 8px 0;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      }
      .chatlog__message {
        display: flex;
        width: 100%;
      }
      .chatlog__message-aside {
        width: 50px;
        flex-shrink: 0;
      }
      .chatlog__avatar {
        width: 40px;
        height: 40px;
        border-radius: 50%;
      }
      .chatlog__message-primary {
        flex-grow: 1;
        min-width: 0;
      }
      .chatlog__header {
        margin-bottom: 4px;
      }
      .chatlog__author-name {
        font-weight: 600;
        color: #ffffff;
        margin-right: 6px;
      }
      .badge {
        background: #5865f2;
        color: #ffffff;
        padding: 1px 4px;
        border-radius: 3px;
        font-size: 10px;
        font-weight: 600;
        margin-right: 6px;
      }
      .chatlog__timestamp {
        color: #72767d;
        font-size: 12px;
      }
      .chatlog__content {
        color: #dcddde;
        line-height: 1.4;
        word-break: break-word;
      }
      .chatlog__attachment {
        margin-top: 8px;
      }
      .chatlog__attachment-thumbnail {
        max-width: 400px;
        max-height: 300px;
        border-radius: 5px;
      }
      .chatlog__attachment a {
        color: #00a8fc;
        text-decoration: none;
      }
      .chatlog__embed {
        background-color: #2f3136;
        border-left: 4px solid var(--embed-color);
        padding: 10px 15px;
        border-radius: 4px;
        margin-top: 8px;
        max-width: 500px;
      }
      .chatlog__embed-title {
        font-weight: 600;
        color: #fff;
        margin-bottom: 5px;
      }
      .chatlog__embed-description {
        color: #dcddde;
        font-size: 14px;
      }
      .chatlog__embed-fields {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 20px;
        margin-top: 8px;
      }
      .chatlog__embed-field {
        min-width: 120px;
      }
      .chatlog__embed-field-name {
        color: #fff;
        font-weight: 600;
        font-size: 13px;
      }
      .chatlog__embed-field-value {
        color: #dcddde;
        font-size: 13px;
      }
      .chatlog__embed-footer {
        color: #b9bbbe;
        font-size: 12px;
        margin-top: 8px;
      }
      .chatlog__empty {
        color: #b9bbbe;
      }
      @media (max-width: 600px) {
        body { padding: 12px; }
        .panel { padding: 12px 14px; }
        .panel h1 { font-size: 18px; }
        .chatlog__message-aside { width: 44px; }
        .chatlog__avatar { width: 36px; height: 36px; }
        .chatlog__attachment-thumbnail { max-width: 100%; }
      }
`;

/**
 * Costruisce il file HTML del transcript di un ticket.
 * `messages` è opzionale: se non viene passato, i messaggi vengono scaricati dal canale.
 */
async function buildTicketTranscript(channel, ticket, messages) {
  const list = Array.isArray(messages) ? messages.slice(0, MAX_MESSAGES) : await fetchTranscriptMessages(channel);
  const guild = channel?.guild || null;
  const serverName = guild?.name || 'Server Discord';
  const channelName = channel?.name || `ticket-${ticket?.id ?? ''}`;
  const openerId = String(ticket?.opener_id || '');
  const closerId = String(ticket?.closed_by || '');
  const openerName = (await resolveMemberName(guild, openerId)) || `utente ${openerId || 'sconosciuto'}`;
  const closerName = closerId ? ((await resolveMemberName(guild, closerId)) || `utente ${closerId}`) : '—';
  const openerRef = /^\d{15,25}$/.test(openerId) ? `<@${openerId}>` : '';
  const reason = String(ticket?.reason || ticket?.close_reason || '').trim() || 'Nessun motivo indicato';
  const archivedAt = escapeHtml(formatTimestamp(new Date()));

  const body = list.length
    ? list.map(renderMessage).join('\n')
    : '<p class="chatlog__empty">Nessun messaggio nel ticket.</p>';

  const html = `<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8">
    <title>Transcript ticket #${escapeHtml(ticket?.id ?? '?')}</title>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>${STYLE}    </style>
  </head>
  <body>
    <div class="panel">
      <h1>🎫 Transcript ticket #${escapeHtml(ticket?.id ?? '?')} — #${escapeHtml(channelName)}</h1>
      <p><strong>Aperto da:</strong> <span${openerRef ? ` data-mention="${openerRef}"` : ''}>${escapeHtml(openerName)}</span></p>
      <p><strong>Chiuso da:</strong> ${escapeHtml(closerName)}</p>
      <p><strong>Motivo Chiusura:</strong> ${escapeHtml(reason)}</p>
      <p><strong>Data Archiviazione:</strong> ${archivedAt}</p>
      <p><strong>Server:</strong> ${escapeHtml(serverName)}</p>
      <p>Messaggi: ${list.length}</p>
    </div>
    <div class="chatlog">
${body}
    </div>
  </body>
</html>`;

  return Buffer.from(html, 'utf8');
}

module.exports = {
  escapeHtml,
  formatDate,
  fetchTranscriptMessages,
  buildTicketTranscript,
  MAX_MESSAGES
};
