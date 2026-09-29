const { SlashCommandBuilder } = require('discord.js');
const { buildStatusEmbeds } = require('../../isleStatus.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('isle-status')
        .setDescription('Zeigt den aktuellen Status eurer Isle-Server'),

    async execute(interaction) {
        await interaction.deferReply();
        const embeds = await buildStatusEmbeds(interaction.guild.id);
        await interaction.editReply({ embeds });
    },
};