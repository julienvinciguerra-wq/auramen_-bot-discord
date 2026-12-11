// Pannello "Staff Online": un messaggio con i membri online per ruolo.
// Si aggiorna quando cambia la presenza (WebSocket del gateway) e ogni 2 minuti.

const { EmbedBuilder, Events } = require('discord.js');
const { getGuildConfig, setGuildConfig } = require('../database/database');

const BRAND_COLOR = 0xA855F7;
const UPDATE_INTERVAL_MS = 2 * 60 * 1000;
const PRESENCE_THROTTLE_MS = 20 * 1000;
const ONLINE_STATUSES = new Set(['online', 'idle', 'dnd']);

function getStaffOnlineConfig(guildId) {
  const stored = getGuildConfig(guildId).staffOnline || {};
  return {
    channelId: stored.channelId || null,
    messageId: stored.messageId || null,
    updatedAt: Number(stored.updatedAt) || null,
    roleIds: Array.isArray(stored.roleIds)
      ? stored.roleIds.filter(id => /^\d{15,25}$/.test(String(id)))
      : []
  };
}

function updateStaffOnlineConfig(guildId, patch) {
  const config = getGuildConfig(guildId);
  config.staffOnline = { ...(config.staffOnline || {}), ...patch };
  setGuildConfig(guildId, config);
  return getStaffOnlineConfig(guildId);
}

function onlineMembersForRole(guild, roleId) {
  return [...guild.members.cache.values()]
    .filter(member => !member.user?.bot && ONLINE_STATUSES.has(member.presence?.status) && member.roles?.cache?.has(roleId))
    .sort((a, b) => String(a.displayName).localeCompare(String(b.displayName), 'it'));
}

function formatLastUpdate(updatedAt) {
  if (!updatedAt) return 'adesso';
  const minutes = Math.floor((Date.now() - updatedAt) / 60000);
  if (minutes < 1) return 'adesso';
  if (minutes === 1) return '1 minuto fa';
  return `${minutes} minuti fa`;
}

function buildStaffOnlineEmbed(guild, roleIds, updatedAt) {
  let total = 0;
  const lines = roleIds.map(roleId => {
    const members = onlineMembersForRole(guild, roleId);
    total += members.length;
    const names = members.map(member => member.displayName).join(', ') || 'Nessuno';
    return `• <@&${roleId}> (**${members.length}**): ${names}`;
  });

  return new EmbedBuilder()
    .setColor(BRAND_COLOR)
    .setTitle(`Staff Online (${total}):`)
    .setDescription([...lines, 'Questa è la lista di tutti i nostri staffer online al momento.'].join('\n\n').slice(0, 4096))
    .setFooter({ text: `Ultimo aggiornamento: ${formatLastUpdate(updatedAt)}` });
}

/** Modifica il messaggio esistente; se manca o è stato cancellato ne invia uno nuovo. */
async function refreshStaffOnline(client, guildId) {
  const config = getStaffOnlineConfig(guildId);
  if (!config.channelId || !config.roleIds.length) return false;

  const guild = client.guilds.cache.get(guildId);
  if (!guild) return false;
  const channel = await guild.channels.fetch(config.channelId).catch(() => null);
  if (!channel?.isTextBased()) return false;

  const embed = buildStaffOnlineEmbed(guild, config.roleIds, config.updatedAt);
  if (config.messageId) {
    const message = await channel.messages.fetch(config.messageId).catch(() => null);
    if (message) {
      await message.edit({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
      updateStaffOnlineConfig(guildId, { updatedAt: Date.now() });
      return true;
    }
  }

  const sent = await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
  if (sent) updateStaffOnlineConfig(guildId, { messageId: sent.id, updatedAt: Date.now() });
  return Boolean(sent);
}

function startStaffOnline(client) {
  const lastRefresh = new Map();

  function refreshGuild(guildId) {
    if (!getStaffOnlineConfig(guildId).channelId) return;
    const now = Date.now();
    if (now - (lastRefresh.get(guildId) || 0) < PRESENCE_THROTTLE_MS) return;
    lastRefresh.set(guildId, now);
    refreshStaffOnline(client, guildId)
      .catch(error => console.error('Aggiornamento staff online fallito:', error.message));
  }

  const timer = setInterval(() => {
    for (const guild of client.guilds.cache.values()) refreshGuild(guild.id);
  }, UPDATE_INTERVAL_MS);
  if (typeof timer.unref === 'function') timer.unref();

  // Presenze in arrivo dal gateway: aggiornamento quasi immediato.
  client.on(Events.PresenceUpdate, (_oldPresence, newPresence) => {
    const guildId = newPresence?.guild?.id;
    if (guildId) refreshGuild(guildId);
  });

  client.once(Events.ClientReady, () => {
    const startup = setTimeout(() => {
      for (const guild of client.guilds.cache.values()) refreshGuild(guild.id);
    }, 10000);
    if (typeof startup.unref === 'function') startup.unref();
  });
}

module.exports = {
  getStaffOnlineConfig,
  updateStaffOnlineConfig,
  buildStaffOnlineEmbed,
  refreshStaffOnline,
  startStaffOnline
};
