const { Events } = require('discord.js');
const { updateAllPanels } = require('../isleStatus.js');
const { cleanupTempChannels } = require('../tempVoice.js');

module.exports = {
    name: Events.ClientReady,
    once: true,
    execute(client) {
        console.log(`✅ Erfolgreich eingeloggt als ${client.user.tag}!`);
        console.log('Der Handler funktioniert, alle Systeme sind bereit.');

        // Isle-Server-Panels alle 2 Minuten aktualisieren
        updateAllPanels(client);
        setInterval(() => updateAllPanels(client), 2 * 60 * 1000);

        // Temporäre Sprachkanäle löschen, die leer wurden, während der Bot offline war
        cleanupTempChannels(client);
    },
};