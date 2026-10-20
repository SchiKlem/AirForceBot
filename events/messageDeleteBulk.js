const { Events } = require('discord.js');
const webFeed = require('../webFeed.js');

module.exports = {
    name: Events.MessageBulkDelete,
    execute(messages) {
        // Mehrere auf einmal gelöschte Beiträge (z. B. per Moderations-Bot) von der Webseite nehmen
        try {
            for (const message of messages.values()) webFeed.handleDelete(message);
        } catch (error) {
            console.error(`Fehler beim Web-Feed: ${error}`);
        }
    },
};
