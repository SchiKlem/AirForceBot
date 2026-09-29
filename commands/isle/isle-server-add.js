const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('isle-server-add')
        .setDescription('Fügt einen Isle-Server zur Status-Überwachung hinzu')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName('name')
                .setDescription('Anzeigename, z.B. Omnex oder Oasis')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('host')
                .setDescription('IP oder Hostname des Servers')
                .setRequired(true))
        .addIntegerOption(option =>
            option.setName('port')
                .setDescription('Verbindungsport des Servers')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('icon_url')
                .setDescription('Optional: Link zum Server-/Community-Logo')
                .setRequired(false)),

    async execute(interaction) {
        const label = interaction.options.getString('name').trim();
        const host = interaction.options.getString('host').trim();
        const port = interaction.options.getInteger('port');
        const iconUrl = interaction.options.getString('icon_url');

        db.prepare('INSERT INTO isle_servers (guild_id, label, host, port, icon_url) VALUES (?, ?, ?, ?, ?)')
            .run(interaction.guild.id, label, host, port, iconUrl);

        await interaction.reply({
            content: `✅ **${label}** (${host}:${port}) wird jetzt überwacht. Zu sehen über \`/isle-status\`.`,
            ephemeral: true
        });
    },
};