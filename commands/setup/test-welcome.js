const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');
const { buildWelcomeEmbed } = require('../../welcomeEmbed.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('test-welcome')
        .setDescription('Testet das aktuelle Willkommens-Setup')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        // Konfiguration laden
        const getConfig = db.prepare('SELECT * FROM server_config WHERE guild_id = ?');
        const config = getConfig.get(interaction.guild.id);

        if (!config || !config.welcome_channel_id) {
            return interaction.reply({ content: '❌ Es ist noch kein Willkommens-System eingerichtet. Nutze /setup-welcome', ephemeral: true });
        }

        // Gleicher Embed wie in guildMemberAdd.js, mit dir als Test-Person
        const welcomeEmbed = buildWelcomeEmbed(config, interaction.user, interaction.guild);

        await interaction.reply({
            content: `Vorschau (Ping wie in echt): <@${interaction.user.id}>\n\nSo sieht deine Willkommensnachricht aktuell aus:`,
            embeds: [welcomeEmbed]
        });
    },
};
