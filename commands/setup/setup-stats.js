const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { createStatsChannels } = require('../../stats.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-stats')
        .setDescription('Erstellt die Stats-Kategorie oder legt fehlende Stats-Kanäle neu an')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });

        try {
            const category = await createStatsChannels(interaction.guild);
            await interaction.editReply({
                content:
                    `✅ Die Kategorie **${category.name}** ist eingerichtet. Die Kanäle aktualisieren sich alle 10 Minuten.\n` +
                    'Nachrichten, Bilder und Voice-Zeit werden ab jetzt gezählt. Die Bestenliste gibt es mit `/stats`.',
            });
        } catch (error) {
            console.error(`Fehler beim Einrichten der Stats (Guild ${interaction.guild.id}): ${error}`);
            await interaction.editReply({ content: '❌ Das hat nicht geklappt. Hat der Bot das Recht "Kanäle verwalten"?' });
        }
    },
};
