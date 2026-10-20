const { Events } = require('discord.js');
const webFeed = require('../webFeed.js');

module.exports = {
    name: Events.MessageUpdate,
    async execute(oldMessage, newMessage) {
        // Bearbeitete Beiträge im News-Kanal auch auf der Webseite aktualisieren
        try {
            await webFeed.handleUpdate(newMessage);
        } catch (error) {
            console.error(`Fehler beim Web-Feed: ${error}`);
        }
    },
};
