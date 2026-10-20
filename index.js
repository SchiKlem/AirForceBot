require('dotenv').config();
require('./database.js');
const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Partials } = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildVoiceStates
    ],
<<<<<<< HEAD
    // Damit Bearbeiten/Löschen auch bei Nachrichten von vor dem letzten Neustart ankommt (Web-Feed)
=======
    // Damit Bearbeiten/Löschen auch bei Nachrichten von vor dem Bot-Start ankommt (Web-Feed)
>>>>>>> f55abc7a65a769bdfad698be3f09020333a40fab
    partials: [Partials.Message]
});

// Hier speichern wir später alle unsere Slash-Befehle
client.commands = new Collection();

// ==========================================
// 1. COMMAND HANDLER (Befehle laden)
// ==========================================
const foldersPath = path.join(__dirname, 'commands');
const commandFolders = fs.readdirSync(foldersPath);

for (const folder of commandFolders) {
    const commandsPath = path.join(foldersPath, folder);
    const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));
    
    for (const file of commandFiles) {
        const filePath = path.join(commandsPath, file);
        const command = require(filePath);
        // Prüfen, ob die Datei korrekt aufgebaut ist
        if ('data' in command && 'execute' in command) {
            client.commands.set(command.data.name, command);
        } else {
            console.log(`[WARNUNG] Dem Befehl in ${filePath} fehlt "data" oder "execute".`);
        }
    }
}

// ==========================================
// 2. EVENT HANDLER (Ereignisse laden)
// ==========================================
const eventsPath = path.join(__dirname, 'events');
const eventFiles = fs.readdirSync(eventsPath).filter(file => file.endsWith('.js'));

for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file);
    const event = require(filePath);
    
    if (event.once) {
        client.once(event.name, (...args) => event.execute(...args));
    } else {
        client.on(event.name, (...args) => event.execute(...args));
    }
}

// Bot einloggen
client.login(process.env.TOKEN);