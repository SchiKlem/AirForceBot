const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const db = require('../../database.js');
const { repostPanel } = require('../../quotes.js');

async function createQuoteChannel(interaction) {
    const guild = interaction.guild;
    const category = interaction.options.getChannel('kategorie');

    // Alle dürfen lesen und reagieren, aber nur der Bot schreibt (Zitate kommen über das Panel)
    return guild.channels.create({
        name: '💬・zitate',
        type: ChannelType.GuildText,
        parent: category?.id ?? null,
        topic: 'Die besten Sprüche, für immer festgehalten. Neue Zitate über das Panel unten.',
        permissionOverwrites: [
            {
                id: guild.roles.everyone.id,
                allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AddReactions],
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
                    PermissionFlagsBits.EmbedLinks,
                    PermissionFlagsBits.ReadMessageHistory,
                    PermissionFlagsBits.ManageMessages,
                ],
            },
        ],
    });
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-zitate')
        .setDescription('Erstellt die Zitate-Wand mit Panel, oder holt das Panel wieder nach unten')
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
            const saved = db.prepare('SELECT * FROM quote_config WHERE guild_id = ?').get(guild.id);
            const savedChannel = saved && await guild.channels.fetch(saved.channel_id).catch(() => null);
            const channel = interaction.options.getChannel('kanal') ?? savedChannel ?? await createQuoteChannel(interaction);

            // Beim Kanalwechsel gehört das alte Panel nicht mehr zur Wand
            if (saved && saved.channel_id !== channel.id) {
                const oldPanel = await savedChannel?.messages.fetch(saved.panel_message_id).catch(() => null);
                await oldPanel?.delete().catch(() => null);
                db.prepare('UPDATE quote_config SET panel_message_id = NULL WHERE guild_id = ?').run(guild.id);
            }

            db.prepare(`INSERT INTO quote_config (guild_id, channel_id) VALUES (?, ?)
                        ON CONFLICT(guild_id) DO UPDATE SET channel_id = excluded.channel_id`).run(guild.id, channel.id);
            await repostPanel(guild, channel);

            await interaction.editReply({ content: `✅ Die Zitate-Wand ist in ${channel} eingerichtet.` });
        } catch (error) {
            console.error(`Fehler beim Einrichten der Zitate-Wand (Guild ${guild.id}): ${error}`);
            await interaction.editReply({ content: '❌ Das hat nicht geklappt. Hat der Bot die Rechte "Kanäle verwalten" und "Nachrichten senden"?' });
        }
    },
};
