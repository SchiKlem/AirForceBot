const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const db = require('../../database.js');
const { setupPanel } = require('../../wheel.js');

async function createWheelChannel(interaction) {
    const guild = interaction.guild;
    const category = interaction.options.getChannel('kategorie');

    // Im Kanal schreibt nur der Bot, damit das Rad immer sichtbar bleibt
    return guild.channels.create({
        name: '🎡・glücksrad',
        type: ChannelType.GuildText,
        parent: category?.id ?? null,
        topic: 'Bau dir dein eigenes Glücksrad und dreh es live für alle.',
        permissionOverwrites: [
            {
                id: guild.roles.everyone.id,
                allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
                deny: [
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.CreatePublicThreads,
                    PermissionFlagsBits.CreatePrivateThreads,
                    PermissionFlagsBits.SendMessagesInThreads,
                ],
            },
            {
                id: interaction.client.user.id,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.EmbedLinks,
                    PermissionFlagsBits.AttachFiles,
                    PermissionFlagsBits.ReadMessageHistory,
                ],
            },
        ],
    });
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-gluecksrad')
        .setDescription('Erstellt den Glücksrad-Kanal, oder holt das Rad wieder nach unten')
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
            const saved = db.prepare('SELECT * FROM wheel_config WHERE guild_id = ?').get(guild.id);
            const savedChannel = saved && await guild.channels.fetch(saved.channel_id).catch(() => null);
            const channel = interaction.options.getChannel('kanal') ?? savedChannel ?? await createWheelChannel(interaction);

            await setupPanel(guild, channel, interaction.user.id);
            await interaction.editReply({ content: `✅ Das Glücksrad steht in ${channel}.` });
        } catch (error) {
            console.error(`Fehler beim Einrichten des Glücksrads (Guild ${guild.id}): ${error}`);
            await interaction.editReply({ content: '❌ Das hat nicht geklappt. Hat der Bot die Rechte "Kanäle verwalten", "Nachrichten senden" und "Dateien anhängen"?' });
        }
    },
};
