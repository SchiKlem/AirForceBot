const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');
const { removeChannelEntries } = require('../../webFeed.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove-web-feed')
        .setDescription('Schaltet den Web-Feed ab und entfernt die gespeicherten Beiträge von der Webseite')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        const saved = db.prepare('SELECT channel_id FROM web_feed_config WHERE guild_id = ?').get(interaction.guild.id);
        if (saved) removeChannelEntries(saved.channel_id);
        db.prepare('DELETE FROM web_feed_config WHERE guild_id = ?').run(interaction.guild.id);

        await interaction.reply({
            content: '🗑️ Web-Feed abgeschaltet. Die gespeicherten Beiträge sind von der Webseite entfernt, auf Discord bleibt alles unverändert.',
            ephemeral: true,
        });
    },
};
