const { SlashCommandBuilder, PermissionFlagsBits, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const db = require('../../database.js');
const { mentionsToChannelNames } = require('../../welcomeEmbed.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-welcome-kanaele')
        .setDescription('Legt die "Wichtige Kanäle"-Liste in der Willkommensnachricht fest')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        const config = db.prepare('SELECT welcome_channels_text FROM server_config WHERE guild_id = ?').get(interaction.guild.id);

        const textInput = new TextInputBuilder()
            .setCustomId('welcome_channels_text')
            .setLabel('Kanäle (#kanalname), leer = ausblenden')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('🎨 Skins: #skins\n💬 Chat: #chat')
            .setMaxLength(1000)
            .setRequired(false);

        // Aktuellen Stand vorausfüllen, mit lesbaren Kanalnamen statt IDs
        if (config?.welcome_channels_text) {
            textInput.setValue(mentionsToChannelNames(config.welcome_channels_text, interaction.guild));
        }

        const modal = new ModalBuilder()
            .setCustomId('welcome_channels_modal')
            .setTitle('Wichtige Kanäle')
            .addComponents(new ActionRowBuilder().addComponents(textInput));

        await interaction.showModal(modal);
    },
};
