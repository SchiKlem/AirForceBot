const { Events } = require('discord.js');
const { recordMessage } = require('../stats.js');
const { handleFeedMessage } = require('../webFeed.js');

module.exports = {
    name: Events.MessageCreate,
    execute(message) {
        // Nachrichten und Bilder für die Server-Stats zählen
        try {
            recordMessage(message);
        } catch (error) {
            console.error(`Fehler beim Zählen einer Nachricht: ${error}`);
        }

        // Beiträge im Web-Feed-Kanal für die Webseite speichern
        handleFeedMessage(message).catch(error => console.error(`Fehler beim Speichern für den Web-Feed: ${error}`));
    },
};
