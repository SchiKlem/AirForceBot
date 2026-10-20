const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove-web-feed')
        .setDescription('Zeigt keine News mehr auf der Webseite an')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        // Ohne Eintrag blendet die Webseite die gespeicherten Beiträge aus, sie bleiben aber erhalten
        db.prepare('DELETE FROM web_feed_config WHERE guild_id = ?').run(interaction.guild.id);
        await interaction.reply({
            content: '🗑️ Web-Feed abgeschaltet. Auf der Webseite erscheinen keine News mehr. Mit `/setup-web-feed` kannst du ihn jederzeit wieder einschalten.',
            ephemeral: true,
        });
    },
};
