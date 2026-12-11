const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const {
  getStaffOnlineConfig, updateStaffOnlineConfig, refreshStaffOnline
} = require('../systems/staff-online');

function buildData() {
  const data = new SlashCommandBuilder()
    .setName('staffonline')
    .setDescription('Pannello con lo staff online, aggiornato da solo.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sub => {
      sub.setName('setup')
        .setDescription('Pubblica o aggiorna il pannello dello staff online.')
        .addChannelOption(option => option.setName('canale')
          .setDescription('Canale in cui pubblicare il pannello')
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true));
      for (let i = 1; i <= 5; i++) {
        sub.addRoleOption(option => option.setName(`ruolo${i}`)
          .setDescription(i === 1 ? 'Primo ruolo da mostrare' : 'Altro ruolo da mostrare')
          .setRequired(i === 1));
      }
      return sub;
    })
    .addSubcommand(sub => sub.setName('aggiorna').setDescription('Aggiorna subito il pannello.'))
    .addSubcommand(sub => sub.setName('disattiva').setDescription('Smetti di aggiornare il pannello.'));
  return data;
}

module.exports = {
  data: buildData(),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      return interaction.reply({ content: 'Usa questo comando dentro un server.', ephemeral: true });
    }
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({ content: 'Solo gli amministratori possono gestire il pannello staff online.', ephemeral: true });
    }

    const sub = interaction.options.getSubcommand();
    if (sub === 'disattiva') {
      updateStaffOnlineConfig(interaction.guildId, { channelId: null, messageId: null });
      return interaction.reply({ content: 'Pannello staff online disattivato. Il messaggio resta, ma non si aggiorna più.', ephemeral: true });
    }

    if (sub === 'aggiorna') {
      const updated = await refreshStaffOnline(interaction.client, interaction.guildId);
      return interaction.reply({
        content: updated ? 'Pannello aggiornato.' : 'Nessun pannello configurato: usa `/staffonline setup`.',
        ephemeral: true
      });
    }

    const channel = interaction.options.getChannel('canale', true);
    if (channel.type !== ChannelType.GuildText) {
      return interaction.reply({ content: 'Scegli un canale di testo.', ephemeral: true });
    }
    const roles = [1, 2, 3, 4, 5]
      .map(index => interaction.options.getRole(`ruolo${index}`))
      .filter(Boolean);
    const roleIds = [...new Set(roles.map(role => role.id))];

    const current = getStaffOnlineConfig(interaction.guildId);
    updateStaffOnlineConfig(interaction.guildId, {
      channelId: channel.id,
      roleIds,
      messageId: current.channelId === channel.id ? current.messageId : null
    });

    await interaction.deferReply({ ephemeral: true });
    const updated = await refreshStaffOnline(interaction.client, interaction.guildId);
    if (!updated) {
      return interaction.editReply({ content: 'Non sono riuscito a pubblicare il pannello: controlla i permessi del bot nel canale.' });
    }
    return interaction.editReply({
      content: `Pannello staff online ${current.messageId ? 'aggiornato' : 'pubblicato'} in ${channel}. Si aggiorna da solo con le presenze, più ogni 2 minuti.`
    });
  }
};
