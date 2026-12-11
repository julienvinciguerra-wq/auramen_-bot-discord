// Accesso ai transcript online: OAuth2 Discord e sessione firmata in un cookie.
// Il transcript si vede solo dopo il login, e solo per chi ha aperto il ticket o per lo staff.

const crypto = require('node:crypto');
// Stesso dominio pubblico dei link dei transcript (default incluso).
const { PUBLIC_BASE_URL: BASE_URL } = require('./transcript-store');

const CLIENT_ID = process.env.CLIENT_ID || process.env.DISCORD_CLIENT_ID || '';
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || '';
const SESSION_SECRET = process.env.TRANSCRIPT_SESSION_SECRET || CLIENT_SECRET;
const COOKIE_NAME = 'auramen_transcript';
const SESSION_MAX_AGE = 7 * 24 * 60 * 60; // secondi

function isConfigured() {
  return Boolean(CLIENT_ID && CLIENT_SECRET);
}

function sign(value) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(String(value)).digest('hex');
}

function validSignature(value, signature) {
  const left = Buffer.from(String(signature));
  const right = Buffer.from(sign(value));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/** Link Discord per il login. Lo state è firmato e legato al token (10 minuti). */
function loginUrl(token) {
  const state = `${token}.${Date.now() + 10 * 60 * 1000}`;
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: `${BASE_URL}/auth/discord/callback`,
    response_type: 'code',
    scope: 'identify',
    state: `${state}.${sign(state)}`
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}

/** Controlla lo state del callback e restituisce il token, oppure null. */
function readState(state) {
  const [token, expires, signature] = String(state || '').split('.');
  if (!token || !expires || !signature) return null;
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  if (!Number(expires) || Number(expires) < Date.now()) return null;
  return validSignature(`${token}.${expires}`, signature) ? token : null;
}

/** Scambia il codice OAuth con Discord e restituisce il profilo dell'utente. */
async function loginWithCode(code) {
  const tokenResponse = await fetch('https://discord.com/api/v10/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      grant_type: 'authorization_code',
      code,
      redirect_uri: `${BASE_URL}/auth/discord/callback`
    })
  });
  if (!tokenResponse.ok) throw new Error(`Scambio del codice OAuth fallito (${tokenResponse.status})`);
  const { access_token: accessToken } = await tokenResponse.json();
  if (!accessToken) throw new Error('Token OAuth mancante nella risposta di Discord');

  const profile = await fetch('https://discord.com/api/v10/users/@me', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!profile.ok) throw new Error(`Lettura del profilo Discord fallita (${profile.status})`);
  const user = await profile.json();
  if (!/^\d{15,25}$/.test(String(user?.id || ''))) throw new Error('ID utente Discord non valido');
  return user;
}

function readCookie(header, name) {
  const match = String(header || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function cookie(value, maxAge) {
  const secure = BASE_URL.startsWith('https://') ? '; Secure' : '';
  return `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/transcripts; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function sessionCookie(userId) {
  const payload = `${userId}.${Date.now() + SESSION_MAX_AGE * 1000}`;
  return cookie(`${payload}.${sign(payload)}`, SESSION_MAX_AGE);
}

function clearCookie() {
  return cookie('', 0);
}

/** Restituisce l'ID dell'utente loggato, oppure null. */
function readSession(request) {
  const [userId, expires, signature] = String(readCookie(request.headers.cookie, COOKIE_NAME) || '').split('.');
  if (!/^\d{15,25}$/.test(String(userId || ''))) return null;
  if (!Number(expires) || Number(expires) < Date.now()) return null;
  return validSignature(`${userId}.${expires}`, signature) ? userId : null;
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function page(title, heading, message, action = '') {
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#36393f;color:#dcddde;font-family:'gg sans','Helvetica Neue',Helvetica,Arial,sans-serif;padding:20px}
  .box{background:#2f3136;border-left:5px solid #5f00b8;border-radius:8px;box-shadow:0 4px 10px rgba(0,0,0,.3);padding:24px;max-width:440px;width:100%;text-align:center}
  h1{margin:0 0 12px;font-size:20px;color:#fff}
  p{margin:0 0 18px;color:#b9bbbe;font-size:14px;line-height:1.5}
  .btn{display:inline-block;background:#5865f2;color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:10px 18px;border-radius:4px}
  .btn:hover{background:#4752c4}
  .link{display:block;margin-top:14px;color:#00a8fc;font-size:13px;text-decoration:none}
  </style></head><body><div class="box"><h1>${escapeHtml(heading)}</h1><p>${escapeHtml(message)}</p>${action}</div></body></html>`;
}

function loginPage(token) {
  return page(
    'Transcript protetto',
    '🔒 Transcript protetto',
    'Per vedere questo transcript devi accedere con il tuo account Discord e autorizzare il bot.',
    `<a class="btn" href="/auth/discord/login?token=${encodeURIComponent(token)}">Accedi con Discord</a>`
  );
}

function forbiddenPage(token) {
  return page(
    'Transcript non accessibile',
    '🚫 Accesso negato',
    'Questo transcript è visibile solo a chi ha aperto il ticket e allo staff del server.',
    `<a class="link" href="/auth/logout?token=${encodeURIComponent(token)}">Accedi con un altro account</a>`
  );
}

function messagePage(heading, message) {
  return page('Transcript', heading, message);
}

module.exports = {
  isConfigured,
  loginUrl,
  readState,
  loginWithCode,
  readSession,
  sessionCookie,
  clearCookie,
  loginPage,
  forbiddenPage,
  messagePage
};
