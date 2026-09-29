const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-skin-panel')
        .setDescription('Postet das Skin-Code Panel mit Buttons')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('In welchen Kanal soll das Panel gepostet werden?')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(true))
        .addStringOption(option =>
            option.setName('banner_url')
                .setDescription('Optional: Bild-URL für den Banner oben im Embed')
                .setRequired(false)),

    async execute(interaction) {
        const channel = interaction.options.getChannel('kanal');
        const bannerUrl = interaction.options.getString('banner_url');

        const embed = new EmbedBuilder()
            .setColor('#8B0000')
            .setTitle('🦖 Skin-Code Station')
            .setDescription(
                'Hier sammeln wir Skin-Codes für **The Isle**! Jeder kann eigene Codes hinzufügen ' +
                'und sich die komplette Liste ansehen.'
            )
            .addFields(
                {
                    name: '➕ Skin hinzufügen',
                    value: 'Öffnet ein kurzes Formular für Name, Dino und Code.',
                },
                {
                    name: '📋 Skins anzeigen',
                    value: 'Zeigt dir eine Liste zum Auswählen. Der Code wird dir privat mit Copy-Feld angezeigt.',
                },
            )
            .setFooter({ text: 'Bitte nur echte, funktionierende Codes eintragen 🙏' });

        if (bannerUrl) embed.setImage(bannerUrl);

        const addButton = new ButtonBuilder()
            .setCustomId('skin_panel_add')
            .setLabel('Skin hinzufügen')
            .setEmoji('➕')
            .setStyle(ButtonStyle.Success);

        const listButton = new ButtonBuilder()
            .setCustomId('skin_panel_list')
            .setLabel('Skins anzeigen')
            .setEmoji('📋')
            .setStyle(ButtonStyle.Primary);

        const row = new ActionRowBuilder().addComponents(addButton, listButton);

        try {
            await channel.send({ embeds: [embed], components: [row] });
            await interaction.reply({ content: `✅ Panel in ${channel} gepostet.`, ephemeral: true });
        } catch (error) {
            console.error(error);
            await interaction.reply({ content: '❌ Fehler beim Posten des Panels.', ephemeral: true });
        }
    },
};