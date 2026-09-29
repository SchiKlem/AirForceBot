const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-rules-button')
        .setDescription('Postet die Regeln mit einem "Akzeptieren"-Button')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('In welchen Kanal soll die Nachricht gepostet werden?')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(true))
        .addRoleOption(option =>
            option.setName('rolle')
                .setDescription('Welche Rolle soll man beim Klick bekommen?')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('nachricht')
                .setDescription('Regeltext. Nutze \\n für Zeilenumbrüche.')
                .setRequired(true)),

    async execute(interaction) {
        const channel = interaction.options.getChannel('kanal');
        const role = interaction.options.getRole('rolle');
        const text = interaction.options.getString('nachricht').replaceAll('\\n', '\n');
        const guildId = interaction.guild.id;

        // Rolle für diesen Server speichern
        const insert = db.prepare(`
            INSERT OR REPLACE INTO verify_config (guild_id, verify_role_id)
            VALUES (?, ?)
        `);
        insert.run(guildId, role.id);

        const rulesEmbed = new EmbedBuilder()
            .setColor('#8B0000')
            .setDescription(text);

        const button = new ButtonBuilder()
            .setCustomId('accept_rules')
            .setLabel('Ich habe die Regeln gelesen und akzeptiere diese')
            .setEmoji('✅')
            .setStyle(ButtonStyle.Success);

        const row = new ActionRowBuilder().addComponents(button);

        try {
            await channel.send({ embeds: [rulesEmbed], components: [row] });
            await interaction.reply({
                content: `✅ Regeln in ${channel} gepostet. Klick auf den Button gibt die Rolle ${role}.`,
                ephemeral: true
            });
        } catch (error) {
            console.error(error);
            await interaction.reply({ content: '❌ Fehler beim Posten der Nachricht.', ephemeral: true });
        }
    },
};