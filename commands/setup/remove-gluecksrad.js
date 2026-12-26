const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { removePanel } = require('../../wheel.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('remove-gluecksrad')
        .setDescription('Schaltet das Glücksrad ab (gespeicherte Räder bleiben erhalten)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });
        const removed = await removePanel(interaction.guild);
        await interaction.editReply({
            content: removed
                ? '🗑️ Glücksrad abgeschaltet. Die Räder bleiben gespeichert und sind nach `/setup-gluecksrad` wieder da. Den Kanal kannst du selbst löschen.'
                : '❌ Hier ist kein Glücksrad eingerichtet.',
        });
    },
};
