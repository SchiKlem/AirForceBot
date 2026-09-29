const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('isle-server-remove')
        .setDescription('Entfernt einen überwachten Isle-Server')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName('name')
                .setDescription('Anzeigename des Servers')
                .setRequired(true)),

    async execute(interaction) {
        const label = interaction.options.getString('name').trim();
        const existing = db.prepare('SELECT * FROM isle_servers WHERE guild_id = ? AND label = ? COLLATE NOCASE')
            .get(interaction.guild.id, label);

        if (!existing) {
            return interaction.reply({ content: `❌ Kein Server namens **${label}** gefunden.`, ephemeral: true });
        }

        db.prepare('DELETE FROM isle_servers WHERE id = ?').run(existing.id);
        await interaction.reply({ content: `🗑️ **${existing.label}** wurde entfernt.`, ephemeral: true });
    },
};