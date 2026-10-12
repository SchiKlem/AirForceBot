const { Events } = require('discord.js');
const { handleFeedMessage } = require('../webFeed.js');

module.exports = {
    name: Events.MessageUpdate,
    execute(oldMessage, newMessage) {
        // Bearbeitete Beiträge im Web-Feed-Kanal auch auf der Webseite aktualisieren
        handleFeedMessage(newMessage).catch(error => console.error(`Fehler beim Aktualisieren im Web-Feed: ${error}`));
    },
};
