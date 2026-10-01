const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { removeStatsChannels } = require('../../stats.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove-stats')
        .setDescription('Löscht die Stats-Kategorie mit ihren Kanälen (die gezählten Daten bleiben erhalten)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });
        const removed = await removeStatsChannels(interaction.guild);

        await interaction.editReply({
            content: removed
                ? '🗑️ Die Stats-Kategorie wurde gelöscht. Die gezählten Daten bleiben erhalten, `/stats` funktioniert weiterhin.'
                : '❌ Auf diesem Server gibt es keine Stats-Kategorie.',
        });
    },
};
