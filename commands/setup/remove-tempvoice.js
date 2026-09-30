const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove-tempvoice')
        .setDescription('Schaltet die temporären Sprachkanäle ab')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        db.prepare('DELETE FROM tempvoice_config WHERE guild_id = ?').run(interaction.guild.id);
        await interaction.reply({
            content: '🗑️ Temporäre Sprachkanäle sind abgeschaltet. Bestehende Kanäle werden weiterhin gelöscht, sobald sie leer sind.',
            ephemeral: true,
        });
    },
};
