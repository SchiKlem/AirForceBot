const { Events } = require('discord.js');
const { recordMessage } = require('../stats.js');
<<<<<<< HEAD
const webFeed = require('../webFeed.js');
=======
const { handleFeedMessage } = require('../webFeed.js');
>>>>>>> f55abc7a65a769bdfad698be3f09020333a40fab

module.exports = {
    name: Events.MessageCreate,
    execute(message) {
        // Nachrichten und Bilder für die Server-Stats zählen
        try {
            recordMessage(message);
        } catch (error) {
            console.error(`Fehler beim Zählen einer Nachricht: ${error}`);
        }

<<<<<<< HEAD
        // Beiträge im News-Kanal für die Webseite speichern
        try {
            webFeed.handleCreate(message);
        } catch (error) {
            console.error(`Fehler beim Web-Feed: ${error}`);
        }
=======
        // Beiträge im Web-Feed-Kanal für die Webseite speichern
        handleFeedMessage(message).catch(error => console.error(`Fehler beim Speichern für den Web-Feed: ${error}`));
>>>>>>> f55abc7a65a769bdfad698be3f09020333a40fab
    },
};
