const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove-welcome')
        .setDescription('Löscht die Willkommens-Konfiguration aus der Datenbank')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        try {
            // Nur die Willkommens-Felder leeren, AutoRole bleibt bestehen
            const remove = db.prepare(`
                UPDATE server_config
                SET welcome_channel_id = NULL, rules_channel_id = NULL, welcome_gif_url = NULL, welcome_message = NULL
                WHERE guild_id = ?
            `);
            remove.run(interaction.guild.id);
            await interaction.reply({ content: '🗑️ Das Willkommens-Setup wurde erfolgreich gelöscht! Der Bot wird niemanden mehr begrüßen.', ephemeral: true });
        } catch (error) {
            await interaction.reply({ content: '❌ Fehler beim Löschen.', ephemeral: true });
        }
    },
};