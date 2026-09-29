const { SlashCommandBuilder } = require('discord.js');

module.exports = {
    // Hier wird definiert, wie der Befehl in Discord aussieht
    data: new SlashCommandBuilder()
        .setName('status')
        .setDescription('Zeigt den Status des Bots an!'),
        
    // Hier steht, was passiert, wenn jemand den Befehl ausführt
    async execute(interaction) {
        await interaction.reply('Der Bot ist aktiv und einsatzbereit! 🚀');
    },
};