require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const {
  Client,
  Collection,
  GatewayIntentBits,
  Partials,
  Events,
  REST,
  Routes
} = require('discord.js');

if (!process.env.DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN mancante. Copia .env.example in .env e inserisci il token.');
  process.exit(1);
}

const { registerLogs } = require('./events/register-logs');
const { handleButton, handleModal } = require('./systems/tickets');
const { handleTicketMessage } = require('./systems/ticket-assistant');
const { startProfileApi } = require('./systems/profile-api');
const { startCounters } = require('./systems/counters');
const { handleCountingMessage } = require('./systems/counting');
const { handleGameInteraction } = require('./systems/games-ui');
const { handleHelpButton } = require('./systems/help-panel');
const { sendWelcome } = require('./systems/welcome');
const { startSocialFeeds } = require('./systems/social-announce');
const { startStaffOnline } = require('./systems/staff-online');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildPresences
  ],
  partials: [Partials.Message, Partials.Channel, Partials.User]
});

registerLogs(client);
startProfileApi(client);
startCounters(client);
startSocialFeeds(client);
startStaffOnline(client);

// Assistente impostazioni: risponde solo nei ticket aperti registrati nel database.
client.on(Events.MessageCreate, async message => {
  try { await handleTicketMessage(message); }
  catch (error) { console.error('[Ticket assistant] Errore:', error); }
  try { await handleCountingMessage(message); }
  catch (error) { console.error('[Conteggio] Errore:', error); }
});

client.commands = new Collection();
const commandsPath = path.join(__dirname, 'commands');
for (const file of fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'))) {
  const command = require(path.join(commandsPath, file));
  client.commands.set(command.data.name, command);
}

client.on(Events.GuildMemberAdd, member => {
  sendWelcome(member).catch(error => console.error('[Benvenuto] Errore:', error));
});

client.once(Events.ClientReady, async readyClient => {
  console.log(`auramen bot online come ${readyClient.user.tag}`);

  // Sincronizza i comandi slash a ogni avvio: un deploy non lascia comandi mancanti
  // senza dover lanciare npm run deploy.
  const guildId = String(process.env.GUILD_ID || process.env.DISCORD_GUILD_ID || '').trim();
  try {
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
    const body = [...client.commands.values()].map(command => command.data.toJSON());
    const route = guildId
      ? Routes.applicationGuildCommands(readyClient.user.id, guildId)
      : Routes.applicationCommands(readyClient.user.id);
    await rest.put(route, { body });
    console.log(`Comandi sincronizzati ${guildId ? `nel server ${guildId}` : 'globalmente'} (${body.length}).`);
  } catch (error) {
    console.error('Sincronizzazione comandi fallita:', error.message);
  }
});

client.on(Events.InteractionCreate, async interaction => {
  // Giochi: pulsanti e menu hanno customId "game:…" e gestiscono da soli la risposta.
  if (interaction.isButton() || interaction.isStringSelectMenu()) {
    if (interaction.customId?.startsWith('game:')) {
      await handleGameInteraction(interaction);
      return;
    }
    if (!interaction.isButton()) return;
  }

  if (interaction.isModalSubmit()) {
    if (interaction.customId === 'auramen:ticket:close_modal') {
      try { await handleModal(interaction); }
      catch (error) {
        console.error('Errore chiusura ticket:', error);
        const payload = { content: 'Operazione ticket non riuscita.', ephemeral: true };
        if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
        else await interaction.reply(payload).catch(() => {});
      }
    }
    return;
  }

  if (interaction.isButton()) {
    // Pannello /help: pulsanti "help:…" che aggiornano la scheda mostrata.
    if (interaction.customId?.startsWith('help:')) {
      try { await handleHelpButton(interaction); }
      catch (error) { console.error('Errore pannello help:', error); }
      return;
    }
    try { await handleButton(interaction); }
    catch (error) {
      console.error('Errore ticket button:', error);
      const payload = { content: 'Operazione ticket non riuscita.', ephemeral: true };
      if (interaction.replied || interaction.deferred) await interaction.followUp(payload).catch(() => {});
      else await interaction.reply(payload).catch(() => {});
    }
    return;
  }
  if (!interaction.isChatInputCommand()) return;
  const command = client.commands.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(interaction, client);
  } catch (error) {
    console.error(`Errore comando /${interaction.commandName}:`, error);
    const payload = { content: 'Si è verificato un errore. Controlla i log del bot.', ephemeral: true };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(payload).catch(() => {});
    } else {
      await interaction.reply(payload).catch(() => {});
    }
  }
});

client.login(process.env.DISCORD_TOKEN);
