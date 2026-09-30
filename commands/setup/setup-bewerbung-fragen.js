const { SlashCommandBuilder, PermissionFlagsBits, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { getConfig, getQuestions } = require('../../applications.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-bewerbung-fragen')
        .setDescription('Legt die (bis zu 5) Fragen im Bewerbungsformular fest')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        const questions = getQuestions(getConfig(interaction.guild.id));

        const modal = new ModalBuilder()
            .setCustomId('apply_questions')
            .setTitle('Bewerbungsfragen (leer = weglassen)');

        for (let i = 0; i < 5; i++) {
            const input = new TextInputBuilder()
                .setCustomId(`q${i}`)
                .setLabel(`Frage ${i + 1}`)
                .setStyle(TextInputStyle.Short)
                .setMaxLength(45) // Discord-Limit für Überschriften im Formular
                .setRequired(false);

            if (questions[i]) input.setValue(questions[i]);
            modal.addComponents(new ActionRowBuilder().addComponents(input));
        }

        await interaction.showModal(modal);
    },
};
