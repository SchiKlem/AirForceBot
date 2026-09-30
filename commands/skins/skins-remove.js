const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('skin-remove')
        .setDescription('Entfernt einen Skin-Code aus der Liste')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName('name')
                .setDescription('Name des Skins')
                .setRequired(true)),

    async execute(interaction) {
        const name = interaction.options.getString('name').trim();
        const existing = db.prepare('SELECT * FROM skins WHERE guild_id = ? AND skin_name = ? COLLATE NOCASE')
            .get(interaction.guild.id, name);

        if (!existing) {
            return interaction.reply({ content: `❌ Kein Skin namens **${name}** gefunden.`, ephemeral: true });
        }

        db.prepare('DELETE FROM skins WHERE id = ?').run(existing.id);
        await interaction.reply({ content: `🗑️ **${existing.skin_name}** wurde entfernt.`, ephemeral: true });
    },
};