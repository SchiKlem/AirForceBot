const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { buildModal, createDraft, findAnnouncementChannel } = require('../../announcements.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ankuendigung')
        .setDescription('Schreibt eine Ankündigung mit Vorschau und unsichtbarem Ping')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName('ping')
                .setDescription('Wer soll gepingt werden? (Standard: @everyone)')
                .addChoices(
                    { name: '@everyone', value: 'everyone' },
                    { name: '@here (nur wer online ist)', value: 'here' },
                    { name: 'Niemand', value: 'none' },
                )
                .setRequired(false))
        .addRoleOption(option =>
            option.setName('rolle')
                .setDescription('Optional: Stattdessen nur diese Rolle pingen')
                .setRequired(false))
        .addStringOption(option =>
            option.setName('farbe')
                .setDescription('Farbe des Balkens links (Standard: Rot)')
                .addChoices(
                    { name: '🔴 Rot', value: 'rot' },
                    { name: '🟠 Orange', value: 'orange' },
                    { name: '🟡 Gold', value: 'gold' },
                    { name: '🟢 Grün', value: 'gruen' },
                    { name: '🔵 Blau', value: 'blau' },
                    { name: '🟣 Lila', value: 'lila' },
                )
                .setRequired(false))
        .addAttachmentOption(option =>
            option.setName('bild')
                .setDescription('Optional: Großes Bild unter dem Text (z. B. Banner)')
                .setRequired(false))
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('Optional: Anderer Kanal (Standard: der Ankündigungen-Kanal)')
                .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
                .setRequired(false)),

    async execute(interaction) {
        const channel = interaction.options.getChannel('kanal') ?? findAnnouncementChannel(interaction.guild);
        if (!channel) {
            return interaction.reply({
                content: '❌ Ich finde keinen Ankündigungen-Kanal. Gib ihn bitte mit der Option `kanal` an.',
                ephemeral: true,
            });
        }

        const image = interaction.options.getAttachment('bild');
        if (image && !image.contentType?.startsWith('image/')) {
            return interaction.reply({ content: '❌ Bei `bild` geht nur ein Bild (PNG, JPG, GIF, ...).', ephemeral: true });
        }

        createDraft(interaction.id, {
            channelId: channel.id,
            ping: interaction.options.getString('ping') ?? 'everyone',
            roleId: interaction.options.getRole('rolle')?.id ?? null,
            color: interaction.options.getString('farbe') ?? 'rot',
            image: image && { url: image.url, name: image.name },
        });

        await interaction.showModal(buildModal(interaction.id));
    },
};
