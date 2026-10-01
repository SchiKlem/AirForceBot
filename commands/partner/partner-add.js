const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { buildAddModal, getConfig } = require('../../partners.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('partner-add')
        .setDescription('Fügt einen Partner-Discord hinzu (öffnet ein Formular)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        if (!getConfig(interaction.guild.id)) {
            return interaction.reply({ content: '❌ Richte zuerst mit `/setup-partner` den Partner-Kanal ein.', ephemeral: true });
        }
        await interaction.showModal(buildAddModal());
    },
};
