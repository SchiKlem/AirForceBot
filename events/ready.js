const { Events } = require('discord.js');
const { updateAllPanels } = require('../isleStatus.js');
const { cleanupTempChannels } = require('../tempVoice.js');
const { tickVoice, updateStatsChannels, VOICE_TICK_SECONDS } = require('../stats.js');
const { syncAllFeeds } = require('../webFeed.js');
const { checkAllBirthdays } = require('../birthdays.js');
const { refreshAllPanels } = require('../wheel.js');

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

        // Web-Feed nachholen: Beiträge, die während der Offline-Zeit gepostet, bearbeitet oder gelöscht wurden
        syncAllFeeds(client);

        // Glücksrad-Panels neu zeichnen, falls der Bot mitten in einer Drehung beendet wurde
        refreshAllPanels(client);

        // Voice-Zeit jede Minute zählen, Stats-Kanäle alle 10 Minuten umbenennen
        setInterval(() => {
            try {
                tickVoice(client);
            } catch (error) {
                console.error(`Fehler beim Zählen der Voice-Zeit: ${error}`);
            }
        }, VOICE_TICK_SECONDS * 1000);
        updateStatsChannels(client);
        setInterval(() => updateStatsChannels(client), 10 * 60 * 1000);

        // Geburtstage alle 5 Minuten prüfen: gratuliert kurz nach Mitternacht und zeichnet die Übersicht einmal am Tag neu
        checkAllBirthdays(client);
        setInterval(() => checkAllBirthdays(client), 5 * 60 * 1000);
    },
};