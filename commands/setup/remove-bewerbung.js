const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove-bewerbung')
        .setDescription('Schaltet das Bewerbungssystem ab (neue Mitglieder bekommen wieder direkt die AutoRole)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        // Nur abschalten, eigene Fragen bleiben für ein späteres erneutes Einrichten erhalten
        db.prepare(`
            UPDATE application_config
            SET panel_channel_id = NULL, review_channel_id = NULL, voter_role_id = NULL
            WHERE guild_id = ?
        `).run(interaction.guild.id);
        await interaction.reply({
            content: '🗑️ Das Bewerbungssystem ist abgeschaltet. Neue Mitglieder bekommen ab jetzt wieder direkt die AutoRole. Das alte Panel kannst du löschen.',
            ephemeral: true,
        });
    },
};
