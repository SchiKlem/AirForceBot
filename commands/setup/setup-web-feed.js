const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const db = require('../../database.js');
const { syncChannel, removeChannelEntries } = require('../../webFeed.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-web-feed')
        .setDescription('Speichert alle Beiträge eines Kanals für die Webseite (z. B. gefolgte Ankündigungen)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('Welcher Kanal soll auf der Webseite erscheinen?')
                .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                .setRequired(true)),

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });
        const guild = interaction.guild;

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
        }
    },
};
