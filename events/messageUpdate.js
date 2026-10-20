const { Events } = require('discord.js');
<<<<<<< HEAD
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
=======
const { handleFeedMessage } = require('../webFeed.js');

module.exports = {
    name: Events.MessageUpdate,
    execute(oldMessage, newMessage) {
        // Bearbeitete Beiträge im Web-Feed-Kanal auch auf der Webseite aktualisieren
        handleFeedMessage(newMessage).catch(error => console.error(`Fehler beim Aktualisieren im Web-Feed: ${error}`));
>>>>>>> f55abc7a65a769bdfad698be3f09020333a40fab
    },
};
