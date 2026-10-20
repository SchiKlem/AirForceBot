const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const db = require('../../database.js');
const { findAnnouncementChannel } = require('../../announcements.js');
const { syncChannel } = require('../../webFeed.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-web-feed')
        .setDescription('Zeigt die Beiträge eines Kanals als News auf der Webseite an')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('Optional: Welcher Kanal? Standard ist der Ankündigungskanal')
                .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                .setRequired(false)),

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });
        const guild = interaction.guild;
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
        }
    },
};
