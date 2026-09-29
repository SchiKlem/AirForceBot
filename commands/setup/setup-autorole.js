const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-autorole')
        .setDescription('Legt fest, welche Rolle neue Mitglieder automatisch bekommen')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addRoleOption(option =>
            option.setName('rolle')
                .setDescription('Welche Rolle sollen neue Mitglieder automatisch bekommen?')
                .setRequired(true)),

    async execute(interaction) {
        const role = interaction.options.getRole('rolle');
        const guildId = interaction.guild.id;

        // Prüfen, ob für diesen Server schon eine Zeile existiert
        const getConfig = db.prepare('SELECT * FROM server_config WHERE guild_id = ?');
        const existing = getConfig.get(guildId);

        if (existing) {
            db.prepare('UPDATE server_config SET auto_role_id = ? WHERE guild_id = ?').run(role.id, guildId);
        } else {
            db.prepare('INSERT INTO server_config (guild_id, auto_role_id) VALUES (?, ?)').run(guildId, role.id);
        }

        await interaction.reply({
            content: `✅ Neue Mitglieder bekommen ab jetzt automatisch die Rolle ${role}.`,
            ephemeral: true
        });
    },
};