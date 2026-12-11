const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Events, ActivityType, PermissionFlagsBits } = require('discord.js');
const { getTranscript } = require('./transcript-store');
const { db, getGuildConfig } = require('../database/database');
const transcriptAuth = require('./transcript-auth');

const USER_ID = process.env.DISCORD_USER_ID || '';
const GUILD_ID = process.env.DISCORD_GUILD_ID || '1550243283438018660';
const PORT = Number(process.env.PORT || process.env.PROFILE_API_PORT || 3001);
const allowedOrigins = (process.env.SITE_ORIGIN || '')
  .split(',')
  .map(value => value.trim())
  .filter(Boolean);

function findCachedPresence(client) {
  for (const guild of client.guilds.cache.values()) {
    const member = guild.members.cache.get(USER_ID);
    if (member && member.presence) return member.presence;
  }
  return null;
}

function makeCustomStatus(presence) {
  if (!presence || !Array.isArray(presence.activities)) return '';
  const activity = presence.activities.find(item => item.type === ActivityType.Custom);
  if (!activity) return '';
  const emoji = activity.emoji && activity.emoji.name ? activity.emoji.name : '';
  const state = typeof activity.state === 'string' ? activity.state : '';
  return [emoji, state].filter(Boolean).join(' ').trim();
}


/** Il transcript online si apre solo a chi ha aperto il ticket o allo staff del server. */
async function canViewTranscript(client, transcript, userId) {
  const ticket = transcript.ticket_id != null
    ? db.prepare('SELECT opener_id FROM tickets WHERE id = ? AND guild_id = ?').get(transcript.ticket_id, transcript.guild_id)
    : null;
  if (ticket?.opener_id === userId) return true;

  const guild = client.guilds.cache.get(transcript.guild_id);
  if (!guild) return false;
  try {
    const member = await guild.members.fetch(userId);
    if (!member) return false;
    if (member.permissions?.has(PermissionFlagsBits.Administrator)) return true;
    const staffRoleIds = getGuildConfig(transcript.guild_id).tickets?.staffRoleIds || [];
    return staffRoleIds.some(id => member.roles?.cache?.has(id));
  } catch {
    return false;
  }
}

function sendPage(response, status, html) {
  response.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow'
  });
  response.end(html);
}

function sendRedirect(response, location, cookie) {
  const headers = { Location: location, 'Cache-Control': 'no-store' };
  if (cookie) headers['Set-Cookie'] = cookie;
  response.writeHead(302, headers);
  response.end();
}

function startProfileApi(client) {
  let latestPresence = null;
  let profileSnapshot = {
    userId: USER_ID,
    displayName: 'auramen_',
    username: 'auramen_',
    avatarUrl: null,
    status: 'offline',
    customStatus: '',
    updatedAt: new Date().toISOString()
  };
  let serverSnapshot = {
    available: false,
    guildId: GUILD_ID || null,
    name: '',
    iconUrl: null,
    bannerUrl: null,
    description: '',
    memberCount: null,
    updatedAt: new Date().toISOString()
  };

  let serversSnapshot = {
    available: true,
    servers: [],
    updatedAt: new Date().toISOString()
  };

  async function refreshServers() {
    try {
      const servers = client.guilds.cache.map(guild => ({
        id: guild.id,
        name: guild.name,
        memberCount: guild.memberCount ?? null
      })).sort((a, b) => a.name.localeCompare(b.name, 'it'));
      serversSnapshot = {
        available: true,
        servers,
        updatedAt: new Date().toISOString()
      };
    } catch (error) {
      console.error('Aggiornamento contatori server Discord non riuscito:', error.message);
      serversSnapshot = { ...serversSnapshot, available: false, updatedAt: new Date().toISOString() };
    }
  }

  async function refreshProfile() {
    if (!USER_ID || !/^\d{17,20}$/.test(USER_ID)) return;
    try {
      const user = await client.users.fetch(USER_ID, { force: true });
      const presence = latestPresence || findCachedPresence(client);
      profileSnapshot = {
        userId: USER_ID,
        displayName: user.globalName || user.username,
        username: user.username,
        avatarUrl: user.displayAvatarURL({ extension: 'png', size: 256 }),
        status: presence && presence.status ? presence.status : 'offline',
        customStatus: makeCustomStatus(presence),
        updatedAt: new Date().toISOString()
      };
    } catch (error) {
      console.error('Aggiornamento profilo Discord non riuscito:', error.message);
    }
  }

  function resolveGuildId() {
    if (GUILD_ID && /^\d{17,20}$/.test(GUILD_ID)) return GUILD_ID;
    if (client.guilds.cache.size === 1) return client.guilds.cache.first().id;
    return null;
  }

  async function refreshServer() {
    const guildId = resolveGuildId();
    if (!guildId) {
      console.warn('Server Discord non selezionato: configura DISCORD_GUILD_ID su Render.');
      return;
    }

    try {
      const guild = await client.guilds.fetch(guildId);
      serverSnapshot = {
        available: true,
        guildId: guild.id,
        name: guild.name,
        iconUrl: guild.iconURL({ extension: 'png', size: 512 }),
        bannerUrl: guild.bannerURL({ extension: 'png', size: 1024 }),
        description: guild.description || '',
        memberCount: guild.memberCount ?? null,
        updatedAt: new Date().toISOString()
      };
      await refreshServers();
    } catch (error) {
      console.error('Aggiornamento server Discord non riuscito:', error.message);
      serverSnapshot = { ...serverSnapshot, available: false, updatedAt: new Date().toISOString() };
    }
  }

  const server = http.createServer(async (request, response) => {
    const origin = request.headers.origin;
    if (origin && allowedOrigins.length && !allowedOrigins.includes(origin)) {
      response.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8', 'Vary': 'Origin' });
      response.end(JSON.stringify({ error: 'Origin non autorizzata' }));
      return;
    }

    if (origin) {
      response.setHeader('Access-Control-Allow-Origin', allowedOrigins.length ? origin : '*');
      if (allowedOrigins.length) response.setHeader('Vary', 'Origin');
    }
    response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Accept');
    response.setHeader('Cache-Control', 'public, max-age=15');
    response.setHeader('X-Content-Type-Options', 'nosniff');

    if (request.method === 'OPTIONS') {
      response.writeHead(204);
      response.end();
      return;
    }

    const url = new URL(request.url, 'http://localhost');
    const pathname = url.pathname;

    // Login con Discord per i transcript.
    if (pathname.startsWith('/auth/discord/') || pathname === '/auth/logout') {
      if (request.method !== 'GET') {
        response.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Metodo non consentito');
        return;
      }
      if (!transcriptAuth.isConfigured()) {
        sendPage(response, 503, transcriptAuth.messagePage('Accesso non configurato', 'Manca DISCORD_CLIENT_SECRET sul server del bot.'));
        return;
      }
      if (pathname === '/auth/logout') {
        const token = encodeURIComponent(url.searchParams.get('token') || '');
        sendRedirect(response, `/transcripts/${token}`, transcriptAuth.clearCookie());
        return;
      }
      if (pathname === '/auth/discord/login') {
        const token = url.searchParams.get('token') || '';
        if (!getTranscript(token)) {
          sendPage(response, 404, transcriptAuth.messagePage('Transcript non trovato', 'Questo transcript non esiste o è stato rimosso.'));
          return;
        }
        sendRedirect(response, transcriptAuth.loginUrl(token));
        return;
      }

      // /auth/discord/callback?code=...&state=...
      const token = transcriptAuth.readState(url.searchParams.get('state'));
      const code = url.searchParams.get('code');
      if (!token || !code) {
        sendPage(response, 400, transcriptAuth.messagePage('Login non valido', 'La richiesta di accesso è scaduta. Torna al transcript e riprova.'));
        return;
      }
      try {
        const user = await transcriptAuth.loginWithCode(code);
        console.log(`Transcript: accesso con Discord di ${user.username} (${user.id})`);
        sendRedirect(response, `/transcripts/${token}`, transcriptAuth.sessionCookie(user.id));
      } catch (error) {
        console.error('Login Discord per il transcript fallito:', error.message);
        sendPage(response, 502, transcriptAuth.messagePage('Accesso non riuscito', 'Non sono riuscito a completare il login con Discord. Riprova tra poco.'));
      }
      return;
    }

    // Immagini del progetto (es. banner del benvenuto), servite dal sito del bot.
    const assetMatch = pathname.match(/^\/assets\/([a-z0-9._-]+\.(?:png|jpe?g|webp|gif))$/i);
    if (assetMatch) {
      const types = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
      const ext = path.extname(assetMatch[1]).slice(1).toLowerCase();
      try {
        const image = fs.readFileSync(path.join(__dirname, '..', '..', 'assets', assetMatch[1]));
        response.writeHead(200, { 'Content-Type': types[ext], 'Cache-Control': 'public, max-age=86400' });
        response.end(image);
      } catch {
        response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Immagine non trovata');
      }
      return;
    }

    // Transcript dei ticket: serve il login con Discord e il permesso sul ticket.
    const transcriptMatch = pathname.match(/^\/transcripts\/([a-f0-9]{32})$/);
    if (transcriptMatch) {
      if (request.method !== 'GET') {
        response.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        response.end('Metodo non consentito');
        return;
      }
      const token = transcriptMatch[1];
      const transcript = getTranscript(token);
      if (!transcript) {
        sendPage(response, 404, transcriptAuth.messagePage('Transcript non trovato', 'Questo transcript non esiste o è stato rimosso.'));
        return;
      }
      if (!transcriptAuth.isConfigured()) {
        sendPage(response, 503, transcriptAuth.messagePage('Accesso non configurato', 'Manca DISCORD_CLIENT_SECRET sul server del bot.'));
        return;
      }
      const viewerId = transcriptAuth.readSession(request);
      if (!viewerId) {
        sendPage(response, 200, transcriptAuth.loginPage(token));
        return;
      }
      if (!(await canViewTranscript(client, transcript, viewerId))) {
        sendPage(response, 403, transcriptAuth.forbiddenPage(token));
        return;
      }
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow'
      });
      response.end(transcript.html);
      return;
    }

    if (request.method !== 'GET' || !['/api/discord-profile', '/api/discord-server', '/api/discord-servers'].includes(pathname)) {
      response.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: 'Not found' }));
      return;
    }

    if (pathname === '/api/discord-profile' && (!USER_ID || !/^\d{17,20}$/.test(USER_ID))) {
      response.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: 'DISCORD_USER_ID non configurato' }));
      return;
    }

    if (pathname === '/api/discord-servers' && !serversSnapshot.available) {
      response.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: 'Contatori server Discord non ancora disponibili' }));
      return;
    }

    if (pathname === '/api/discord-server' && !serverSnapshot.available) {
      response.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: 'Server Discord non ancora disponibile' }));
      return;
    }

    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(pathname === '/api/discord-profile' ? profileSnapshot : pathname === '/api/discord-servers' ? serversSnapshot : serverSnapshot));
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log('API Discord in ascolto sulla porta ' + PORT);
    if (!USER_ID) console.warn('DISCORD_USER_ID non configurato: API profilo disattivata.');
  });

  client.on(Events.UserUpdate, (_oldUser, newUser) => {
    if (newUser && newUser.id === USER_ID) refreshProfile();
  });
  client.on(Events.PresenceUpdate, (_oldPresence, newPresence) => {
    if (newPresence && newPresence.userId === USER_ID) {
      latestPresence = newPresence;
      refreshProfile();
    }
  });

  const refreshGuildIfTarget = guild => {
    const targetId = resolveGuildId();
    if (guild && targetId && guild.id === targetId) refreshServer();
  };
  client.on(Events.GuildUpdate, (_oldGuild, newGuild) => { refreshGuildIfTarget(newGuild); refreshServers(); });
  client.on(Events.GuildCreate, () => refreshServers());
  client.on(Events.GuildDelete, () => refreshServers());
  client.on(Events.GuildMemberAdd, member => { refreshGuildIfTarget(member.guild); refreshServers(); });
  client.on(Events.GuildMemberRemove, member => { refreshGuildIfTarget(member.guild); refreshServers(); });
  client.on(Events.ChannelCreate, channel => refreshGuildIfTarget(channel.guild));
  client.on(Events.ChannelDelete, channel => refreshGuildIfTarget(channel.guild));
  client.on(Events.ChannelUpdate, (_oldChannel, newChannel) => refreshGuildIfTarget(newChannel.guild));

  client.once(Events.ClientReady, () => {
    refreshProfile();
    refreshServer();
    refreshServers();
    const timer = setInterval(() => {
      refreshProfile();
      refreshServer();
      refreshServers();
    }, 60000);
    if (typeof timer.unref === 'function') timer.unref();
  });

  return server;
}

module.exports = { startProfileApi };
