const { Events } = require('discord.js');
const { handleFeedDelete } = require('../webFeed.js');

module.exports = {
    name: Events.MessageBulkDelete,
    execute(messages) {
        // Mehrere auf einmal gelöschte Beiträge (z. B. per Moderations-Bot) auch von der Webseite entfernen
        try {
            for (const message of messages.values()) handleFeedDelete(message);
        } catch (error) {
            console.error(`Fehler beim Entfernen aus dem Web-Feed: ${error}`);
        }
    },
};
