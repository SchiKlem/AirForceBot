const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove-geburtstage')
        .setDescription('Schaltet die Geburtstage ab (eingetragene Geburtstage bleiben erhalten)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        db.prepare('DELETE FROM birthday_config WHERE guild_id = ?').run(interaction.guild.id);
        await interaction.reply({
            content: '🗑️ Geburtstage abgeschaltet, es wird niemandem mehr gratuliert. Die Einträge bleiben gespeichert und sind nach `/setup-geburtstage` wieder da. Den Kanal kannst du selbst löschen.',
            ephemeral: true,
        });
    },
};
