const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('zitat-loeschen')
        .setDescription('Löscht ein gespeichertes Zitat')
        .addIntegerOption(option =>
            option.setName('nummer')
                .setDescription('Nummer des Zitats (steht unten im Zitat)')
                .setMinValue(1)
                .setRequired(true)),

    async execute(interaction) {
        const number = interaction.options.getInteger('nummer');
        const quote = db.prepare('SELECT * FROM quotes WHERE guild_id = ? AND id = ?').get(interaction.guild.id, number);

        if (!quote) {
            return interaction.reply({ content: `❌ Zitat #${number} gibt es nicht.`, ephemeral: true });
        }

        // Löschen dürfen: die zitierte Person, wer es gespeichert hat, und Mods
        const allowed = interaction.user.id === quote.author_id
            || interaction.user.id === quote.saved_by_id
            || interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages);

        if (!allowed) {
            return interaction.reply({
                content: '❌ Nur die zitierte Person, wer das Zitat gespeichert hat, oder ein Mod kann es löschen.',
                ephemeral: true,
            });
        }

        db.prepare('DELETE FROM quotes WHERE id = ?').run(quote.id);
        await interaction.reply({ content: `🗑️ Zitat #${quote.id} von **${quote.author_name}** wurde gelöscht.`, ephemeral: true });
    },
};
