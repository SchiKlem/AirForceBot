const { SlashCommandBuilder } = require('discord.js');
const { buildSkinsPage } = require('../../skinsView.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('skins')
        .setDescription('Zeigt alle verfügbaren Skin-Codes an'),

    async execute(interaction) {
        const page = buildSkinsPage(interaction.guild.id, 0);
        await interaction.reply(page);
    },
};