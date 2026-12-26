# 🦖 AirForceBot

Ein maßgeschneiderter Discord-Bot für den **AirForce1**-ClanServer, gebaut mit [discord.js](https://discord.js.org/) und [better-sqlite3](https://github.com/WiseLibs/better-sqlite3). Von Willkommens-Automatisierung über eine eigene Skin-Code-Datenbank bis hin zu Live-Status-Anzeigen für unsere Lieblings-Isle-Server, alles in einem schlanken, selbst gehosteten Bot.

---

## ✨ Features

### 👋 Willkommens-System
- Automatische Begrüßungsnachricht für neue Mitglieder als Embed mit GIF, Kanalübersicht und Verweis auf die Regeln
- Frei konfigurierbarer Text über `/setup-welcome`, Live-Vorschau über `/test-welcome`
- **AutoRole**: neue Mitglieder bekommen automatisch eine Basis-Rolle

### 📜 Regeln-Akzeptieren per Button
- `/setup-rules-button` postet die Serverregeln mit einem "✅ Ich habe die Regeln gelesen und akzeptiere diese"-Button
- Klick vergibt automatisch die konfigurierte Rolle, dauerhaft funktionsfähig, auch nach Bot-Neustarts

### 🦖 Skin-Code Datenbank (The Isle)
- Gemeinsame Server-Liste mit Skin-Codes, jeder kann mitmachen
- `/setup-skin-panel` postet ein Panel mit zwei Buttons:
  - **➕ Skin hinzufügen** öffnet ein Formular (Name, Dino, Code)
  - **📋 Skins anzeigen** zeigt eine durchsuchbare, paginierte Liste per Dropdown-Menü
- Ausgewählter Skin wird privat mit Copy-fertigem Codeblock angezeigt

### 🌍 Live Isle-Server-Status
- Beliebig viele Isle-Server (Evrima) lassen sich hinterlegen (`/isle-server-add`)
- `/isle-status` zeigt den aktuellen Status auf Zuruf
- `/setup-isle-panel` postet ein Panel, das sich **automatisch alle 2 Minuten selbst aktualisiert**, inklusive Server-Icon, Spieleranzahl und Map

### 🔊 Temporäre Sprachkanäle
- `/setup-tempvoice` legt einen "Kanal erstellen"-Sprachkanal fest. Wer ihn betritt, bekommt automatisch einen **eigenen Sprachkanal**
- Steuerpanel im Kanal-Chat: **Umbenennen**, **Personenlimit**, **Personen entfernen** und **Kanal übernehmen**, wenn der Besitzer geht
- Leere Kanäle werden automatisch gelöscht, auch die, die leer wurden, während der Bot offline war

### 📝 Bewerbungssystem mit Community-Abstimmung
- `/setup-bewerbung` postet ein Panel mit **Jetzt bewerben**-Button, Bewerbungen landen in einem Clan-Kanal
- Bis zu 5 eigene Fragen über `/setup-bewerbung-fragen`, optional eine Ping-Rolle für neue Bewerbungen
- Clan-Mitglieder ab einem festgelegten Rang stimmen **anonym** mit 👍 / 👎 ab, Admins sehen, wer wie gestimmt hat
- Admins entscheiden final: Annahme vergibt AutoRole und Willkommensnachricht, Ablehnung schickt die Begründung per DM, optional mit Kick

### 🎮 Spiele-Rollen
- `/game-add` legt für ein Spiel eine Rolle und eine Kategorie mit Chat und Voice an, die **nur mit dieser Rolle sichtbar** ist. Vorhandene Rollen oder Kategorien lassen sich stattdessen auch verknüpfen
- `/setup-game-panel` postet ein Panel mit einem Button pro Spiel: Klick gibt die Rolle, nochmal klicken nimmt sie wieder weg
- Das Panel aktualisiert sich automatisch, wenn Spiele hinzukommen oder entfernt werden (max. 25)

### 🤝 Partner
- `/setup-partner` erstellt den Kanal `🤝・partner` und die Rolle **🤝 Partner** für die Owner der Partner-Discords
- `/partner-add` öffnet ein Formular (Einladungslink, Owner, Beschreibung). Name, Logo, Banner und Mitgliederzahl holt der Bot automatisch aus der Einladung
- Jeder Partner bekommt eine Infokarte mit **Server beitreten**-Button. Der Owner erhält die Partner-Rolle, auch bei späterem Beitritt
- Nur dauerhafte Einladungslinks werden akzeptiert, `/setup-partner` aktualisiert alle Karten (z. B. Mitgliederzahl)

### 💬 Zitate
- Nachrichten per **Rechtsklick → Apps → Zitat speichern** festhalten, inklusive Bildern
- `/setup-zitate` erstellt eine **Zitate-Wand**: Kanal mit Panel, über das man per Formular Zitate hinzufügt (Person, Zitat, optionaler Kontext). Ideal für Sprüche aus dem Voice
- `/zitat` zeigt ein zufälliges Zitat, optional von einer bestimmten Person oder per Nummer, mit **🎲 Noch eins**-Button
- Löschen dürfen die zitierte Person, wer das Zitat gespeichert hat, und Mods

### 🎂 Geburtstage
- `/setup-geburtstage` erstellt den Kanal `🎂・geburtstage` mit einer Übersicht, die sich selbst aktualisiert
- **🎂 Geburtstag eintragen** öffnet ein Formular (Tag, Monat aus Dropdown, Geburtsjahr optional), **Austragen** entfernt den Eintrag
- Die Übersicht ist ein **gerendertes Bild**: Zeitstrahl ab heute mit Profilbildern der nächsten 6, Countdown, „wird 25“ und einem Mini-Diagramm „Geburtstage pro Monat“. Darunter steht die komplette Liste nach Monaten
- Am Geburtstag (deutsche Zeit) pingt der Bot die Person mit einer eigenen **Glückwunsch-Karte** und öffnet einen Thread für Glückwünsche. Jeder wird nur einmal pro Jahr gepingt
- Wer am 29. Februar Geburtstag hat, wird in normalen Jahren am 28. gefeiert. Ausgetretene erscheinen nicht, ihr Eintrag bleibt aber gespeichert

### 🎡 Glücksrad
- `/setup-gluecksrad` erstellt den Kanal `🎡・glücksrad` mit einem Panel, über das jeder Räder bauen und **live für alle** drehen kann
- Aussehen und Dreh-Physik stammen aus der Desktop-App "gluecksrad". Der Gewinner wird zuerst gewichtet ausgelost, danach zeichnet der Bot die passende Drehung als GIF
- **➕ Neues Rad**: ein Eintrag pro Zeile, dazu optional Personen (mit Profilbild) und eigene Bilder. `Pizza x2 #ff8800 | mit Käse` heißt doppelte Chance, eigene Farbe und Beschreibung
- **🎙️ Voice-Rad** nimmt alle aus dem eigenen Sprachkanal, **🎮 Spiele-Rad** alle Spiele aus `/game-add`
- **🎨 Design**: 9 Farbpaletten, 3 Auslauf-Arten, Dauer, Text in der Mitte, Konfetti und "Gewinner danach pausieren"
- **📜 Verlauf** mit Statistik. Bearbeiten und löschen können ein Rad nur sein Ersteller und Mods mit "Nachrichten verwalten"
- Hochgeladene Bilder liegen in `wheel_media/`

### 📊 Server-Stats
- `/setup-stats` erstellt oben im Server eine Kategorie mit gesperrten Kanälen, deren **Namen die Stats live anzeigen** (Aktualisierung alle 10 Minuten):
  - Mitgliederzahl, meiste Voice-Zeit, meiste Nachrichten, meiste Bilder, meistzitiert, am längsten dabei
- `/stats` zeigt die **Top 5** jeder Statistik
- Gezählt wird pro Monat, Bots und der AFK-Kanal zählen nicht mit

### 📢 Ankündigungen
- `/ankuendigung` öffnet ein Formular (Titel, Text, optionale Fußzeile) und zeigt erst eine **private Vorschau** mit Senden / Bearbeiten / Abbrechen
- Gepostet wird als Embed im Ankündigungen-Kanal (wird am Namen erkannt, sonst Option `kanal`), optional mit Farbe und großem Bild
- Der Ping (@everyone, @here oder eine Rolle) ist **unsichtbar**: Alle werden benachrichtigt, im Kanal sieht man nur das Embed

### 🌐 Web-Feed
- `/setup-web-feed` legt einen Kanal fest, dessen Beiträge für die Webseite in der Datenbank gespeichert werden (Tabelle `web_announcements`), z. B. ein Kanal, dem die Ankündigungen eines anderen Servers folgen
- Neue, bearbeitete und gelöschte Beiträge werden sofort übernommen, beim Start gleicht der Bot die letzten 50 Beiträge ab
- Bilder landen in `web_media/`, weil Discord-Links nach ca. 24 Stunden ablaufen
- Die Datenbank läuft im WAL-Modus, damit die Webseite gleichzeitig lesen kann

### 📖 Bot-Guide
- `/setup-bot-guide` erstellt einen schreibgeschützten Kanal, der alle Funktionen des Bots erklärt
- Zeigt nur, was auf dem Server tatsächlich eingerichtet ist. Erneut ausführen aktualisiert den Guide

---

## 🛠️ Tech-Stack

| Bereich | Technologie |
|---|---|
| Laufzeit | Node.js 22 |
| Discord-Library | [discord.js](https://discord.js.org/) v14 |
| Datenbank | [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) (lokale `bot_daten.db`) |
| Server-Abfragen | [gamedig](https://github.com/gamedig/node-gamedig) |
| Bilder | [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) mit Schrift Poppins (`assets/fonts/`, OFL-Lizenz) |
| Prozess-Manager | [pm2](https://pm2.keymetrics.io/) |

---

## 📂 Projektstruktur

```
AirForceBot/
├── commands/
│   ├── ankuendigung/          # Ankündigungen mit Vorschau
│   ├── geburtstage/           # Geburtstagskanal einrichten
│   ├── games/                 # Spiele-Rollen & Spiele-Panel
│   ├── gluecksrad/            # Glücksrad-Kanal einrichten
│   ├── general/               # Für alle: Status, Stats-Bestenlisten
│   ├── setup/                 # Admin-Einrichtung: Willkommen, Regeln, AutoRole, Temp-Voice,
│   │                          #   Bewerbungen, Bot-Guide, Stats, Web-Feed (jeweils setup-/remove-)
│   ├── skins/                 # Skin-Datenbank & Panel
│   ├── isle/                  # Isle-Server-Verwaltung & Status
│   ├── partner/               # Partner-Discords mit Infokarten
│   └── zitate/                # Zitate speichern, anzeigen, löschen & Zitate-Wand
├── events/
│   ├── guildMemberAdd.js      # Willkommen + AutoRole + Partner-Rolle
│   ├── interactionCreate.js   # Slash-Commands, Rechtsklick-Befehle, Buttons, Formulare, Menüs
│   ├── messageCreate.js       # Zählt Nachrichten & Bilder für die Stats, speichert Web-Feed-Beiträge
│   ├── messageUpdate.js       # Bearbeitete Web-Feed-Beiträge aktualisieren
│   ├── messageDelete.js       # Gelöschte Web-Feed-Beiträge entfernen
│   ├── ready.js               # Login + Timer (Isle-Panel, Voice-Zeit, Stats-Kanäle) + Web-Feed-Abgleich
│   └── voiceStateUpdate.js    # Temporäre Sprachkanäle erstellen & aufräumen
├── announcements.js           # Ankündigungen: Formular, Vorschau, unsichtbarer Ping
├── applications.js            # Bewerbungssystem mit Community-Abstimmung
├── birthdays.js               # Geburtstage: Formular, Übersicht, tägliche Glückwünsche
├── birthdayCard.js            # Zeichnet Zeitstrahl und Glückwunsch-Karte als Bild
├── botGuide.js                # Baut den Bot-Guide je nach eingerichteten Funktionen
├── games.js                   # Spiele-Rollen: Panel, Kategorien & Rechte
├── isleStatus.js              # Server-Query-Logik & Embed-Bau
├── partners.js                # Partner: Infokarten, Formular & Partner-Rolle
├── quotes.js                  # Zitate: Anzeige, Formular, Zitate-Wand-Panel
├── skinsView.js               # Skin-Listen-Ansicht mit Pagination
├── stats.js                   # Aktivität zählen, Bestenlisten & Stats-Kanäle
├── tempVoice.js               # Temporäre Sprachkanäle mit Steuerpanel
├── webFeed.js                 # Web-Feed: Beiträge & Bilder für die Webseite speichern
├── welcomeEmbed.js            # Willkommensnachricht bauen
├── wheel.js                   # Glücksrad: Panel, Formulare, Drehung, Verlauf
├── wheelRender.js             # Zeichnet Rad und Dreh-Animation in einem eigenen Thread
├── wheelGif.js                # GIF-Encoder, der nur geänderte Pixel speichert
├── database.js                # SQLite-Setup & Tabellen
├── deploy-commands.js         # Registriert Slash-Commands bei Discord
├── index.js                   # Bot-Einstiegspunkt
└── .env                       # Zugangsdaten (nicht im Repo)
```

---

## ⚙️ Setup

### Voraussetzungen
- Node.js ≥ 22
- Ein Discord-Bot-Token ([Discord Developer Portal](https://discord.com/developers/applications))
- Server Members Intent aktiviert (für AutoRole & Willkommen)

### Installation

```bash
git clone git@github.com:SchiKlem/AirForceBot.git
cd AirForceBot
npm install
```

`.env`-Datei im Hauptordner anlegen:

```env
DISCORD_TOKEN=dein_bot_token
CLIENT_ID=deine_application_id
```

Slash-Commands bei Discord registrieren:

```bash
node deploy-commands.js
```

Bot starten:

```bash
pm2 start index.js --name airforcebot
pm2 save
pm2 startup
```

---

## 🔄 Workflow für Änderungen

**Lokal:**
```bash
git add .
git commit -m "Beschreibung der Änderung"
git push
```

**Auf dem Server:**
```bash
cd ~/AirForceBot
git pull
npm install        # nur bei neuen Paketen nötig
node deploy-commands.js  # nur bei neuen/geänderten Slash-Commands nötig
pm2 restart airforcebot
```

---

## 📜 Alle Befehle

**Für alle**

| Befehl | Beschreibung |
|---|---|
| `/status` | Prüfen, ob der Bot einsatzbereit ist |
| `/skins` | Skin-Liste anzeigen |
| `/skin-add` | Skin-Code hinzufügen |
| `/isle-status` | Aktuellen Status der Isle-Server abrufen |
| Rechtsklick → Apps → `Zitat speichern` | Nachricht als Zitat speichern |
| `/zitat` | Zufälliges Zitat anzeigen (optional von einer Person oder per Nummer) |
| `/zitat-loeschen` | Zitat löschen (zitierte Person, wer es gespeichert hat, oder Mods mit "Nachrichten verwalten") |
| `/stats` | Bestenlisten des Servers anzeigen (Top 5 je Statistik) |

**Für Admins**

| Bereich | Befehl | Beschreibung |
|---|---|---|
| 👋 Willkommen | `/setup-welcome` | Willkommens-Kanal inkl. GIF und Regeln einrichten |
| | `/setup-welcome-kanaele` | "Wichtige Kanäle"-Liste in der Willkommensnachricht festlegen |
| | `/test-welcome` | Vorschau der Willkommensnachricht |
| | `/remove-welcome` | Willkommens-Konfiguration löschen |
| | `/setup-autorole` | Automatische Rolle für neue Mitglieder festlegen |
| 📜 Regeln | `/setup-rules-button` | Regeln mit Akzeptieren-Button posten |
| 🦖 Skins | `/setup-skin-panel` | Skin-Panel mit Buttons posten |
| | `/skin-remove` | Skin-Code entfernen |
| 🌍 Isle-Status | `/isle-server-add` | Isle-Server zur Überwachung hinzufügen |
| | `/isle-server-remove` | Isle-Server entfernen |
| | `/setup-isle-panel` | Automatisches Live-Status-Panel posten |
| 🔊 Temp-Voice | `/setup-tempvoice` | "Kanal erstellen"-Sprachkanal einrichten |
| | `/remove-tempvoice` | Temporäre Sprachkanäle abschalten |
| 📝 Bewerbungen | `/setup-bewerbung` | Bewerbungssystem einrichten und Panel posten |
| | `/setup-bewerbung-fragen` | Bis zu 5 eigene Fragen für das Formular festlegen |
| | `/remove-bewerbung` | Bewerbungssystem abschalten (neue Mitglieder bekommen wieder direkt die AutoRole) |
| 🎮 Spiele | `/game-add` | Spiel mit Rolle und eigener, nur damit sichtbarer Kategorie hinzufügen |
| | `/game-remove` | Spiel entfernen, optional samt der vom Bot erstellten Rolle und Kategorie |
| | `/setup-game-panel` | Spiele-Panel mit Rollen-Buttons posten |
| 🤝 Partner | `/setup-partner` | Partner-Kanal und -Rolle einrichten oder alle Infokarten aktualisieren |
| | `/partner-add` | Partner-Discord per Formular hinzufügen |
| | `/partner-remove` | Partner samt Infokarte entfernen |
| 💬 Zitate | `/setup-zitate` | Zitate-Wand mit Panel erstellen oder das Panel wieder nach unten holen |
| | `/remove-zitate` | Zitate-Wand abschalten (Zitate bleiben gespeichert) |
| 🎂 Geburtstage | `/setup-geburtstage` | Geburtstagskanal mit Übersicht erstellen oder die Übersicht wieder nach unten holen |
| | `/remove-geburtstage` | Geburtstage abschalten (Einträge bleiben gespeichert) |
| 🎡 Glücksrad | `/setup-gluecksrad` | Glücksrad-Kanal erstellen oder das Rad wieder nach unten holen |
| | `/remove-gluecksrad` | Glücksrad abschalten (Räder bleiben gespeichert) |
| 📊 Stats | `/setup-stats` | Stats-Kategorie mit Live-Kanälen erstellen oder fehlende Kanäle neu anlegen |
| | `/remove-stats` | Stats-Kategorie löschen (gezählte Daten bleiben erhalten) |
| 📢 Ankündigungen | `/ankuendigung` | Ankündigung per Formular mit Vorschau und unsichtbarem Ping posten |
| 🌐 Web-Feed | `/setup-web-feed` | Kanal festlegen, dessen Beiträge auf der Webseite erscheinen |
| | `/remove-web-feed` | Web-Feed abschalten und gespeicherte Beiträge entfernen |
| 📖 Bot-Guide | `/setup-bot-guide` | Bot-Guide-Kanal erstellen oder aktualisieren |

---

## 🔒 Sicherheit

- `.env`, `bot_daten.db` (inkl. WAL-Dateien), `web_media/` und `wheel_media/` sind über `.gitignore` vom Repository ausgeschlossen
- Der Server nutzt einen dedizierten **Deploy-Key** mit Lesezugriff, um dieses private Repository zu klonen
- Admin-Befehle sind über `PermissionFlagsBits.Administrator` abgesichert

---

<p align="center">Gebaut mit ❤️ für die AirForce1</p>
