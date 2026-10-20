const { Events } = require('discord.js');
const webFeed = require('../webFeed.js');

module.exports = {
    name: Events.MessageDelete,
    execute(message) {
        // Gelöschte Beiträge im News-Kanal auch von der Webseite nehmen
        try {
            webFeed.handleDelete(message);
        } catch (error) {
            console.error(`Fehler beim Web-Feed: ${error}`);
        }
    },
};
