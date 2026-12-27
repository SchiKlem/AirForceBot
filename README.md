# AirForceBot

Discord-Bot für den Clan-Server von AirForce1. Er übernimmt Aufnahme und Begrüßung neuer Mitglieder, verwaltet Rollen und Sprachkanäle und bringt eigene Community-Funktionen mit, darunter ein animiertes Glücksrad und einen Geburtstagskalender.

Geschrieben in Node.js mit [discord.js](https://discord.js.org/). Alle Daten liegen in einer lokalen SQLite-Datenbank, getrennt nach Server.

## Funktionen

### Verwaltung

| Funktion | Beschreibung |
|---|---|
| Willkommen | Begrüßung mit eigenem Text, GIF und Kanalliste, dazu eine automatische Rolle für neue Mitglieder |
| Regeln | Regeltext mit Button, der nach dem Bestätigen eine Rolle vergibt |
| Bewerbungen | Formular mit bis zu fünf eigenen Fragen. Mitglieder ab einem festgelegten Rang stimmen anonym ab, Admins entscheiden |
| Ankündigungen | Formular mit privater Vorschau. Der Ping benachrichtigt, bleibt im Kanal aber unsichtbar |
| Partner | Infokarten für befreundete Server. Name, Logo und Mitgliederzahl kommen aus der Einladung |
| Web-Feed | Speichert die Beiträge eines Kanals in der Datenbank, damit eine Webseite sie anzeigen kann |
| Bot-Guide | Kanal mit einer Anleitung, die nur die eingerichteten Funktionen aufführt |

### Community

| Funktion | Beschreibung |
|---|---|
| Glücksrad | Eigene Räder mit Text, Personen oder Bildern. Die Drehung ist im Kanal für alle sichtbar |
| Geburtstage | Abflugtafel mit den nächsten Geburtstagen und eine Bordkarte als Glückwunsch |
| Zitate | Nachrichten per Rechtsklick oder Formular speichern und zufällig wieder abrufen |
| Statistiken | Bestenlisten für Voice-Zeit, Nachrichten, Bilder und Zitate, auch als Kanalnamen |
| Sprachkanäle | Eigener Kanal beim Betreten, mit Steuerpanel für Name, Limit und Teilnehmer. Leere Kanäle werden gelöscht |
| Spiele-Rollen | Rolle und eigene Kategorie pro Spiel, nur mit dieser Rolle sichtbar |
| The Isle | Sammlung von Skin-Codes und Live-Status der eingetragenen Server, alle zwei Minuten aktualisiert |

## Installation

Voraussetzungen:

- Node.js 22 oder neuer
- Eine Anwendung im [Discord Developer Portal](https://discord.com/developers/applications) mit aktiviertem **Server Members Intent** und **Message Content Intent**
- Einladung des Bots mit den Scopes `bot` und `applications.commands`

```bash
git clone https://github.com/SchiKlem/AirForceBot.git
cd AirForceBot
npm install
```

Im Hauptordner eine Datei `.env` anlegen:

```env
TOKEN=token_des_bots
CLIENT_ID=id_der_anwendung
```

Befehle bei Discord registrieren und den Bot starten:

```bash
node deploy-commands.js
node index.js
```

Für den Dauerbetrieb auf einem Server eignet sich [pm2](https://pm2.keymetrics.io/):

```bash
pm2 start index.js --name airforcebot
pm2 save
pm2 startup
```

Danach werden die Funktionen in Discord mit den `/setup-…`-Befehlen eingerichtet.

## Aktualisieren

```bash
git pull
npm install
node deploy-commands.js
pm2 restart airforcebot
```

`npm install` ist nur bei geänderten Paketen nötig, `deploy-commands.js` nur bei neuen oder geänderten Befehlen.

## Befehle

### Für alle

| Befehl | Beschreibung |
|---|---|
| `/zitat` | Zufälliges Zitat anzeigen, wahlweise nach Person oder Nummer |
| `/zitat-loeschen` | Zitat löschen. Das dürfen die zitierte Person, wer es gespeichert hat, und Moderatoren |
| Rechtsklick → Apps → `Zitat speichern` | Nachricht als Zitat speichern |
| `/stats` | Bestenlisten des Servers |
| `/skins` | Skin-Codes durchsuchen |
| `/skin-add` | Skin-Code hinzufügen |
| `/isle-status` | Status der Isle-Server abfragen |
| `/status` | Prüfen, ob der Bot läuft |

Glücksrad, Geburtstage, Spiele-Rollen und Sprachkanäle werden über Buttons in ihren Kanälen bedient.

### Für Administratoren

| Bereich | Einrichten und verwalten | Abschalten |
|---|---|---|
| Willkommen | `/setup-welcome`, `/setup-welcome-kanaele`, `/setup-autorole`, `/test-welcome` | `/remove-welcome` |
| Regeln | `/setup-rules-button` | |
| Bewerbungen | `/setup-bewerbung`, `/setup-bewerbung-fragen` | `/remove-bewerbung` |
| Ankündigungen | `/ankuendigung` | |
| Partner | `/setup-partner`, `/partner-add`, `/partner-remove` | |
| Web-Feed | `/setup-web-feed` | `/remove-web-feed` |
| Bot-Guide | `/setup-bot-guide` | |
| Glücksrad | `/setup-gluecksrad` | `/remove-gluecksrad` |
| Geburtstage | `/setup-geburtstage` | `/remove-geburtstage` |
| Zitate | `/setup-zitate` | `/remove-zitate` |
| Statistiken | `/setup-stats` | `/remove-stats` |
| Sprachkanäle | `/setup-tempvoice` | `/remove-tempvoice` |
| Spiele-Rollen | `/setup-game-panel`, `/game-add`, `/game-remove` | |
| Isle-Status | `/setup-isle-panel`, `/isle-server-add`, `/isle-server-remove` | |
| Skin-Codes | `/setup-skin-panel`, `/skin-remove` | |

Beim Abschalten bleiben Zitate, Geburtstage, Räder und gezählte Statistiken gespeichert. Der Web-Feed löscht seine gespeicherten Beiträge.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `index.js` | Einstiegspunkt, lädt Befehle und Events |
| `deploy-commands.js` | Registriert die Befehle bei Discord |
| `database.js` | Datenbankverbindung und Tabellen |
| `commands/` | Slash-Befehle, nach Bereich sortiert |
| `events/` | Reaktionen auf Discord-Events. `interactionCreate.js` verteilt Buttons und Formulare, `ready.js` startet die Timer |
| `*.js` im Hauptordner | Logik der einzelnen Funktionen, zum Beispiel `birthdays.js`, `quotes.js` oder `wheel.js` |
| `assets/fonts/` | Schriftart für die gezeichneten Bilder |

Bilder und Animationen entstehen mit [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas), das Glücksrad in einem eigenen Thread. Die Abfrage der Spielserver übernimmt [gamedig](https://github.com/gamedig/node-gamedig).

## Daten

Diese Dateien entstehen im Betrieb und sind vom Repository ausgeschlossen:

| Pfad | Inhalt |
|---|---|
| `.env` | Zugangsdaten |
| `bot_daten.db` | Datenbank mit allen Einstellungen und Inhalten |
| `web_media/` | Bilder aus dem Web-Feed |
| `wheel_media/` | Hochgeladene Bilder für das Glücksrad |

Die Datenbank läuft im WAL-Modus, eine Webseite kann also parallel zum Bot lesen.

## Lizenzen

Die Schriftart Poppins steht unter der [SIL Open Font License](assets/fonts/OFL.txt).
