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

---

## 🛠️ Tech-Stack

| Bereich | Technologie |
|---|---|
| Laufzeit | Node.js 22 |
| Discord-Library | [discord.js](https://discord.js.org/) v14 |
| Datenbank | [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) (lokale `bot_daten.db`) |
| Server-Abfragen | [gamedig](https://github.com/gamedig/node-gamedig) |
| Prozess-Manager | [pm2](https://pm2.keymetrics.io/) |

---

## 📂 Projektstruktur

```
AirForceBot/
├── commands/
│   ├── general/          # Allgemeine Befehle (z. B. Status)
│   ├── setup/             # Willkommen, Regeln-Button, AutoRole
│   ├── skins/              # Skin-Datenbank & Panel
│   └── isle/                # Isle-Server-Verwaltung & Status
├── events/
│   ├── guildMemberAdd.js  # Willkommen + AutoRole
│   ├── interactionCreate.js # Slash-Commands, Buttons, Modals, Select-Menus
│   └── ready.js            # Login-Bestätigung + Panel-Update-Timer
├── database.js            # SQLite-Setup & Tabellen
├── isleStatus.js           # Server-Query-Logik & Embed-Bau
├── skinsView.js             # Skin-Listen-Ansicht mit Pagination
├── deploy-commands.js       # Registriert Slash-Commands bei Discord
├── index.js                # Bot-Einstiegspunkt
└── .env                     # Zugangsdaten (nicht im Repo)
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

## 📜 Wichtige Slash-Commands

| Befehl | Berechtigung | Beschreibung |
|---|---|---|
| `/setup-welcome` | Admin | Willkommens-Nachricht konfigurieren |
| `/test-welcome` | Admin | Vorschau der Willkommens-Nachricht |
| `/setup-autorole` | Admin | Automatische Rolle für neue Mitglieder festlegen |
| `/setup-rules-button` | Admin | Regeln + Akzeptieren-Button posten |
| `/setup-skin-panel` | Admin | Skin-Datenbank-Panel posten |
| `/skin-add` | Jeder | Skin-Code manuell hinzufügen |
| `/skin-remove` | Admin | Skin-Code entfernen |
| `/skins` | Jeder | Skin-Liste anzeigen |
| `/isle-server-add` | Admin | Isle-Server zur Überwachung hinzufügen |
| `/isle-server-remove` | Admin | Isle-Server entfernen |
| `/isle-status` | Jeder | Aktuellen Server-Status abrufen |
| `/setup-isle-panel` | Admin | Automatisches Live-Status-Panel posten |
| Rechtsklick → Apps → `Zitat speichern` | Jeder | Nachricht als Zitat speichern |
| `/zitat` | Jeder | Zufälliges Zitat anzeigen (optional von einer Person oder per Nummer) |
| `/zitat-loeschen` | Zitierte Person, Speichernder, Mods | Zitat löschen |
| `/setup-zitate` | Admin | Zitate-Wand mit Panel erstellen (legt den Kanal an oder nutzt einen vorhandenen) |
| `/remove-zitate` | Admin | Zitate-Wand abschalten (Zitate bleiben gespeichert) |
| `/setup-stats` | Admin | Stats-Kategorie mit Live-Kanälen erstellen (Voice-Zeit, Nachrichten, Bilder, …) |
| `/remove-stats` | Admin | Stats-Kategorie löschen (gezählte Daten bleiben erhalten) |
| `/stats` | Jeder | Bestenlisten des Servers anzeigen (Top 5 je Statistik) |

---

## 🔒 Sicherheit

- `.env` und `bot_daten.db` sind über `.gitignore` vom Repository ausgeschlossen
- Der Server nutzt einen dedizierten **Deploy-Key** mit Lesezugriff, um dieses private Repository zu klonen
- Admin-Befehle sind über `PermissionFlagsBits.Administrator` abgesichert

---

<p align="center">Gebaut mit ❤️ für die AirForce1</p>
