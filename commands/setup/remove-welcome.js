const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove-welcome')
        .setDescription('Löscht die Willkommens-Konfiguration aus der Datenbank')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        try {
            const remove = db.prepare('DELETE FROM server_config WHERE guild_id = ?');
            remove.run(interaction.guild.id);
            await interaction.reply({ content: '🗑️ Das Willkommens-Setup wurde erfolgreich gelöscht! Der Bot wird niemanden mehr begrüßen.', ephemeral: true });
        } catch (error) {
            await interaction.reply({ content: '❌ Fehler beim Löschen.', ephemeral: true });
        }
    },
};