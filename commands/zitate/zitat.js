const { SlashCommandBuilder } = require('discord.js');
const db = require('../../database.js');
const { buildQuoteMessage, getRandomQuote } = require('../../quotes.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('zitat')
        .setDescription('Zeigt ein zufälliges gespeichertes Zitat')
        .addUserOption(option =>
            option.setName('person')
                .setDescription('Optional: Nur Zitate von dieser Person')
                .setRequired(false))
        .addIntegerOption(option =>
            option.setName('nummer')
                .setDescription('Optional: Ein bestimmtes Zitat anzeigen')
                .setMinValue(1)
                .setRequired(false)),

    async execute(interaction) {
        const person = interaction.options.getUser('person');
        const number = interaction.options.getInteger('nummer');

        const quote = number
            ? db.prepare('SELECT * FROM quotes WHERE guild_id = ? AND id = ?').get(interaction.guild.id, number)
            : getRandomQuote(interaction.guild.id, person?.id);

        if (!quote) {
            let content = '❌ Es gibt noch keine Zitate. Rechtsklick auf eine Nachricht → **Apps** → **Zitat speichern**.';
            if (number) content = `❌ Zitat #${number} gibt es nicht.`;
            else if (person) content = `❌ Von ${person} gibt es noch keine Zitate.`;
            return interaction.reply({ content, ephemeral: true });
        }

        await interaction.deferReply();
        await interaction.editReply(await buildQuoteMessage(interaction.guild, quote, number ? null : person?.id));
    },
};
