const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');
<<<<<<< HEAD
=======
const { removeChannelEntries } = require('../../webFeed.js');
>>>>>>> f55abc7a65a769bdfad698be3f09020333a40fab

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove-web-feed')
<<<<<<< HEAD
        .setDescription('Zeigt keine News mehr auf der Webseite an')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        // Ohne Eintrag blendet die Webseite die gespeicherten Beiträge aus, sie bleiben aber erhalten
        db.prepare('DELETE FROM web_feed_config WHERE guild_id = ?').run(interaction.guild.id);
        await interaction.reply({
            content: '🗑️ Web-Feed abgeschaltet. Auf der Webseite erscheinen keine News mehr. Mit `/setup-web-feed` kannst du ihn jederzeit wieder einschalten.',
=======
        .setDescription('Schaltet den Web-Feed ab und entfernt die gespeicherten Beiträge von der Webseite')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        const saved = db.prepare('SELECT channel_id FROM web_feed_config WHERE guild_id = ?').get(interaction.guild.id);
        if (saved) removeChannelEntries(saved.channel_id);
        db.prepare('DELETE FROM web_feed_config WHERE guild_id = ?').run(interaction.guild.id);

        await interaction.reply({
            content: '🗑️ Web-Feed abgeschaltet. Die gespeicherten Beiträge sind von der Webseite entfernt, auf Discord bleibt alles unverändert.',
>>>>>>> f55abc7a65a769bdfad698be3f09020333a40fab
            ephemeral: true,
        });
    },
};
