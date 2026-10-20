const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const db = require('../../database.js');
<<<<<<< HEAD
const { findAnnouncementChannel } = require('../../announcements.js');
const { syncChannel } = require('../../webFeed.js');
=======
const { syncChannel, removeChannelEntries } = require('../../webFeed.js');
>>>>>>> f55abc7a65a769bdfad698be3f09020333a40fab

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-web-feed')
<<<<<<< HEAD
        .setDescription('Zeigt die Beiträge eines Kanals als News auf der Webseite an')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('Optional: Welcher Kanal? Standard ist der Ankündigungskanal')
                .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                .setRequired(false)),
=======
        .setDescription('Speichert alle Beiträge eines Kanals für die Webseite (z. B. gefolgte Ankündigungen)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('Welcher Kanal soll auf der Webseite erscheinen?')
                .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                .setRequired(true)),
>>>>>>> f55abc7a65a769bdfad698be3f09020333a40fab

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });
        const guild = interaction.guild;
<<<<<<< HEAD
        const channel = interaction.options.getChannel('kanal') ?? findAnnouncementChannel(guild);

        if (!channel) {
            return interaction.editReply({ content: '❌ Kein Ankündigungskanal gefunden. Gib den Kanal bitte bei `kanal` an.' });
        }

        const perms = channel.permissionsFor(guild.members.me);
        if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory])) {
            return interaction.editReply({ content: `❌ Der Bot braucht in ${channel} die Rechte "Kanal ansehen" und "Nachrichtenverlauf lesen".` });
        }

        try {
            db.prepare(`INSERT INTO web_feed_config (guild_id, channel_id) VALUES (?, ?)
                        ON CONFLICT(guild_id) DO UPDATE SET channel_id = excluded.channel_id`).run(guild.id, channel.id);

            // Bisherige Beiträge gleich mit übernehmen, nicht erst ab jetzt
            const { total } = await syncChannel(channel);
            await interaction.editReply({
                content: `✅ Die Beiträge aus ${channel} erscheinen jetzt auf der Webseite. ${total} vorhandene Beiträge übernommen, neue, bearbeitete und gelöschte werden automatisch abgeglichen.`,
            });
        } catch (error) {
            console.error(`Fehler beim Einrichten des Web-Feeds (Guild ${guild.id}): ${error}`);
            await interaction.editReply({ content: '❌ Das hat nicht geklappt. Schau bitte in die Konsole des Bots.' });
=======

        try {
            const channel = await guild.channels.fetch(interaction.options.getChannel('kanal').id);
            const perms = channel.permissionsFor(guild.members.me);
            if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory])) {
                return interaction.editReply({ content: `❌ Dem Bot fehlen in ${channel} die Rechte "Kanal sehen" und "Nachrichtenverlauf lesen".` });
            }

            // Beim Kanalwechsel gehören die alten Beiträge nicht mehr auf die Webseite
            const saved = db.prepare('SELECT channel_id FROM web_feed_config WHERE guild_id = ?').get(guild.id);
            if (saved && saved.channel_id !== channel.id) removeChannelEntries(saved.channel_id);

            db.prepare(`INSERT INTO web_feed_config (guild_id, channel_id) VALUES (?, ?)
                        ON CONFLICT(guild_id) DO UPDATE SET channel_id = excluded.channel_id`).run(guild.id, channel.id);
            const count = await syncChannel(channel);

            await interaction.editReply({
                content: `✅ Beiträge aus ${channel} werden jetzt für die Webseite gespeichert. ${count} vorhandene Beiträge wurden übernommen.`,
            });
        } catch (error) {
            console.error(`Fehler beim Einrichten des Web-Feeds (Guild ${guild.id}): ${error}`);
            await interaction.editReply({ content: '❌ Das hat nicht geklappt. Kann der Bot den Kanal sehen und den Verlauf lesen?' });
>>>>>>> f55abc7a65a769bdfad698be3f09020333a40fab
        }
    },
};
