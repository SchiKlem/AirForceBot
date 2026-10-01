const { Events } = require('discord.js');
const { recordMessage } = require('../stats.js');

module.exports = {
    name: Events.MessageCreate,
    execute(message) {
        // Nachrichten und Bilder für die Server-Stats zählen
        try {
            recordMessage(message);
        } catch (error) {
            console.error(`Fehler beim Zählen einer Nachricht: ${error}`);
        }
    },
};
