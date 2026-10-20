const { Events } = require('discord.js');
const { handleFeedDelete } = require('../webFeed.js');

module.exports = {
    name: Events.MessageDelete,
    execute(message) {
        // Gelöschte Beiträge im Web-Feed-Kanal auch von der Webseite entfernen
        try {
            handleFeedDelete(message);
        } catch (error) {
            console.error(`Fehler beim Entfernen aus dem Web-Feed: ${error}`);
        }
    },
};
