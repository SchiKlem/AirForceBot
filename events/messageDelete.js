const { Events } = require('discord.js');
<<<<<<< HEAD
const webFeed = require('../webFeed.js');
=======
const { handleFeedDelete } = require('../webFeed.js');
>>>>>>> f55abc7a65a769bdfad698be3f09020333a40fab

module.exports = {
    name: Events.MessageDelete,
    execute(message) {
<<<<<<< HEAD
        // Gelöschte Beiträge im News-Kanal auch von der Webseite nehmen
        try {
            webFeed.handleDelete(message);
        } catch (error) {
            console.error(`Fehler beim Web-Feed: ${error}`);
=======
        // Gelöschte Beiträge im Web-Feed-Kanal auch von der Webseite entfernen
        try {
            handleFeedDelete(message);
        } catch (error) {
            console.error(`Fehler beim Entfernen aus dem Web-Feed: ${error}`);
>>>>>>> f55abc7a65a769bdfad698be3f09020333a40fab
        }
    },
};
