const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const db = require('../../database.js');
const { updateOverview, withLock } = require('../../birthdays.js');

async function createBirthdayChannel(interaction) {
    const guild = interaction.guild;
    const category = interaction.options.getChannel('kategorie');

    // Im Kanal schreibt nur der Bot, gratuliert wird in den Threads unter den Glückwünschen
    return guild.channels.create({
        name: '🎂・geburtstage',
        type: ChannelType.GuildText,
        parent: category?.id ?? null,
        topic: 'Trag deinen Geburtstag ein, der Bot gratuliert dir an deinem Tag. Glückwünsche gehen in die Threads.',
        permissionOverwrites: [
            {
                id: guild.roles.everyone.id,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.ReadMessageHistory,
                    PermissionFlagsBits.AddReactions,
                    PermissionFlagsBits.SendMessagesInThreads,
                ],
                deny: [
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.CreatePublicThreads,
                    PermissionFlagsBits.CreatePrivateThreads,
                ],
            },
            {
                id: interaction.client.user.id,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.SendMessagesInThreads,
                    PermissionFlagsBits.CreatePublicThreads,
                    PermissionFlagsBits.EmbedLinks,
                    PermissionFlagsBits.AttachFiles,
                    PermissionFlagsBits.ReadMessageHistory,
                    PermissionFlagsBits.ManageMessages,
                ],
            },
        ],
    });
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-geburtstage')
        .setDescription('Erstellt den Geburtstagskanal mit Übersicht, oder holt die Übersicht wieder nach unten')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('Optional: Vorhandenen Kanal nutzen, statt einen neuen zu erstellen')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(false))
        .addChannelOption(option =>
            option.setName('kategorie')
                .setDescription('Optional: In welcher Kategorie soll der neue Kanal erstellt werden?')
                .addChannelTypes(ChannelType.GuildCategory)
                .setRequired(false)),

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });
        const guild = interaction.guild;

        try {
            const saved = db.prepare('SELECT * FROM birthday_config WHERE guild_id = ?').get(guild.id);
            const savedChannel = saved && await guild.channels.fetch(saved.channel_id).catch(() => null);
            const channel = interaction.options.getChannel('kanal') ?? savedChannel ?? await createBirthdayChannel(interaction);

            // Beim Kanalwechsel gehört die alte Übersicht nicht mehr dazu
            if (saved && saved.channel_id !== channel.id) {
                const old = await savedChannel?.messages.fetch(saved.message_id).catch(() => null);
                await old?.delete().catch(() => null);
                db.prepare('UPDATE birthday_config SET message_id = NULL WHERE guild_id = ?').run(guild.id);
            }

            db.prepare(`INSERT INTO birthday_config (guild_id, channel_id) VALUES (?, ?)
                        ON CONFLICT(guild_id) DO UPDATE SET channel_id = excluded.channel_id`).run(guild.id, channel.id);
            await withLock(guild.id, () => updateOverview(guild, { repost: true }));

            await interaction.editReply({ content: `✅ Der Geburtstagskanal ist in ${channel} eingerichtet.` });
        } catch (error) {
            console.error(`Fehler beim Einrichten der Geburtstage (Guild ${guild.id}): ${error}`);
            await interaction.editReply({ content: '❌ Das hat nicht geklappt. Hat der Bot die Rechte "Kanäle verwalten", "Nachrichten senden" und "Dateien anhängen"?' });
        }
    },
};
