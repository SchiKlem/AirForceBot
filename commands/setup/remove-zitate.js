const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove-zitate')
        .setDescription('Schaltet die Zitate-Wand ab (gespeicherte Zitate bleiben erhalten)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        db.prepare('DELETE FROM quote_config WHERE guild_id = ?').run(interaction.guild.id);
        await interaction.reply({
            content: '🗑️ Zitate-Wand abgeschaltet. Alle Zitate bleiben gespeichert und sind weiter über `/zitat` erreichbar. Den Kanal kannst du selbst löschen.',
            ephemeral: true,
        });
    },
};
