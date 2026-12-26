const Database = require('better-sqlite3');
const path = require('node:path');

// Erstellt eine Datei "bot_daten.db" im Hauptordner
const dbPath = path.join(__dirname, 'bot_daten.db');
const db = new Database(dbPath);

// WAL-Modus: Die Webseite kann gleichzeitig lesen, während der Bot schreibt
db.pragma('journal_mode = WAL');

// Tabellen vorbereiten
db.exec(`
    -- Tabelle für Server-Einstellungen (Willkommen, Regeln, GIF, AutoRole)
    CREATE TABLE IF NOT EXISTS server_config (
        guild_id TEXT PRIMARY KEY,
        welcome_channel_id TEXT,
        welcome_message TEXT,
        rules_channel_id TEXT,
        welcome_gif_url TEXT,
        auto_role_id TEXT
    );

    -- Tabelle für die Skin-Codes der User
    CREATE TABLE IF NOT EXISTS skins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT,
        skin_name TEXT,
        skin_code TEXT
    );

    -- Tabelle für den "Regeln akzeptiert"-Button
    CREATE TABLE IF NOT EXISTS verify_config (
        guild_id TEXT PRIMARY KEY,
        verify_role_id TEXT
    );

    -- Tabelle für die überwachten Isle-Server
    CREATE TABLE IF NOT EXISTS isle_servers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT,
        label TEXT,
        host TEXT,
        port INTEGER
    );

    -- Tabelle für das Live-Status-Panel (welche Nachricht aktualisiert werden muss)
    CREATE TABLE IF NOT EXISTS isle_panels (
        guild_id TEXT PRIMARY KEY,
        channel_id TEXT,
        message_id TEXT
    );

    -- Tabelle für den "Kanal erstellen"-Sprachkanal pro Server
    CREATE TABLE IF NOT EXISTS tempvoice_config (
        guild_id TEXT PRIMARY KEY,
        creator_channel_id TEXT,
        category_id TEXT
    );

    -- Tabelle für die aktuell existierenden temporären Sprachkanäle
    CREATE TABLE IF NOT EXISTS temp_channels (
        channel_id TEXT PRIMARY KEY,
        guild_id TEXT,
        owner_id TEXT
    );

    -- Tabelle für den Bot-Guide-Kanal (welche Nachricht beim Aktualisieren bearbeitet wird)
    CREATE TABLE IF NOT EXISTS bot_guide (
        guild_id TEXT PRIMARY KEY,
        channel_id TEXT,
        message_id TEXT
    );

    -- Tabelle für das Bewerbungssystem pro Server
    CREATE TABLE IF NOT EXISTS application_config (
        guild_id TEXT PRIMARY KEY,
        panel_channel_id TEXT,
        review_channel_id TEXT,
        voter_role_id TEXT,
        questions TEXT,
        kick_on_reject INTEGER DEFAULT 1
    );

    -- Tabelle für die eingegangenen Bewerbungen (status: open, accepted, rejected, left)
    CREATE TABLE IF NOT EXISTS applications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT,
        user_id TEXT,
        answers TEXT,
        status TEXT DEFAULT 'open',
        review_channel_id TEXT,
        review_message_id TEXT,
        created_at INTEGER,
        joined_at INTEGER,
        decided_by TEXT,
        decided_at INTEGER,
        reason TEXT
    );

    -- Tabelle für die Stimmen der Clan-Mitglieder (vote: 1 = dafür, -1 = dagegen)
    CREATE TABLE IF NOT EXISTS application_votes (
        application_id INTEGER,
        user_id TEXT,
        vote INTEGER,
        PRIMARY KEY (application_id, user_id)
    );

    -- Tabelle für gespeicherte Zitate (Namen werden mitgespeichert, falls jemand den Server verlässt)
    CREATE TABLE IF NOT EXISTS quotes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT,
        channel_id TEXT,
        message_id TEXT,
        author_id TEXT,
        author_name TEXT,
        content TEXT,
        has_image INTEGER DEFAULT 0,
        created_at INTEGER,
        saved_by_id TEXT,
        saved_by_name TEXT,
        saved_at INTEGER,
        UNIQUE (guild_id, message_id)
    );

    -- Tabelle für die Zitate-Wand (Kanal, in dem jedes neue Zitat gepostet wird)
    CREATE TABLE IF NOT EXISTS quote_config (
        guild_id TEXT PRIMARY KEY,
        channel_id TEXT
    );

    -- Tabelle für die Aktivität pro Person und Monat (month: "2026-10")
    CREATE TABLE IF NOT EXISTS user_stats (
        guild_id TEXT,
        user_id TEXT,
        month TEXT,
        voice_seconds INTEGER DEFAULT 0,
        messages INTEGER DEFAULT 0,
        images INTEGER DEFAULT 0,
        PRIMARY KEY (guild_id, user_id, month)
    );

    -- Tabelle für Spiele-Rollen (created_*: 1, wenn der Bot Rolle/Kategorie selbst erstellt hat)
    CREATE TABLE IF NOT EXISTS games (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT,
        name TEXT,
        emoji TEXT,
        role_id TEXT,
        category_id TEXT,
        created_role INTEGER DEFAULT 0,
        created_category INTEGER DEFAULT 0
    );

    -- Tabelle für das Spiele-Panel (welche Nachricht aktualisiert werden muss)
    CREATE TABLE IF NOT EXISTS game_panel (
        guild_id TEXT PRIMARY KEY,
        channel_id TEXT,
        message_id TEXT
    );

    -- Tabelle für Partner-Discords (message_id: Infokarte im Partner-Kanal)
    CREATE TABLE IF NOT EXISTS partners (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT,
        partner_guild_id TEXT,
        name TEXT,
        description TEXT,
        invite_url TEXT,
        owner_id TEXT,
        icon_url TEXT,
        message_id TEXT,
        created_at INTEGER
    );

    -- Tabelle für Partner-Kanal und Partner-Rolle pro Server
    CREATE TABLE IF NOT EXISTS partner_config (
        guild_id TEXT PRIMARY KEY,
        channel_id TEXT,
        role_id TEXT
    );

    -- Tabelle für die Stats-Kategorie (channels: JSON mit Statistik -> Kanal-ID)
    CREATE TABLE IF NOT EXISTS stats_config (
        guild_id TEXT PRIMARY KEY,
        category_id TEXT,
        channels TEXT
    );

    -- Tabelle für den Kanal, dessen Beiträge auf der Webseite erscheinen
    CREATE TABLE IF NOT EXISTS web_feed_config (
        guild_id TEXT PRIMARY KEY,
        channel_id TEXT
    );

    -- Tabelle für die gespeicherten Beiträge (embeds/attachments: JSON, Bilder liegen in web_media/)
    CREATE TABLE IF NOT EXISTS web_announcements (
        message_id TEXT PRIMARY KEY,
        guild_id TEXT,
        channel_id TEXT,
        url TEXT,
        author_name TEXT,
        author_avatar TEXT,
        content TEXT,
        clean_content TEXT,
        embeds TEXT,
        attachments TEXT,
        created_at INTEGER,
        edited_at INTEGER
    );

    -- Tabelle für eingetragene Geburtstage (year ist freiwillig, nur für "wird 25")
    CREATE TABLE IF NOT EXISTS birthdays (
        guild_id TEXT,
        user_id TEXT,
        day INTEGER,
        month INTEGER,
        year INTEGER,
        PRIMARY KEY (guild_id, user_id)
    );

    -- Tabelle für den Geburtstagskanal (message_id: Übersicht, last_refresh: Tag des letzten Neuzeichnens)
    CREATE TABLE IF NOT EXISTS birthday_config (
        guild_id TEXT PRIMARY KEY,
        channel_id TEXT,
        message_id TEXT,
        last_refresh TEXT
    );

    -- Tabelle, wem in welchem Jahr schon gratuliert wurde (damit niemand doppelt gepingt wird)
    CREATE TABLE IF NOT EXISTS birthday_congrats (
        guild_id TEXT,
        user_id TEXT,
        year INTEGER,
        PRIMARY KEY (guild_id, user_id, year)
    );

    -- Tabelle für Glücksräder (items/settings: JSON, kind: custom, voice oder games, rotation: wo das Rad zuletzt stehen blieb)
    CREATE TABLE IF NOT EXISTS wheels (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT,
        owner_id TEXT,
        kind TEXT DEFAULT 'custom',
        name TEXT,
        items TEXT,
        settings TEXT,
        rotation REAL DEFAULT 0.3,
        created_at INTEGER
    );

    -- Tabelle für den Glücksrad-Kanal (message_id: Panel, current_wheel_id: gerade ausgewähltes Rad)
    CREATE TABLE IF NOT EXISTS wheel_config (
        guild_id TEXT PRIMARY KEY,
        channel_id TEXT,
        message_id TEXT,
        current_wheel_id INTEGER
    );

    -- Tabelle für alle Ergebnisse der Glücksräder
    CREATE TABLE IF NOT EXISTS wheel_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT,
        wheel_id INTEGER,
        label TEXT,
        spun_by TEXT,
        created_at INTEGER
    );
`);

try {
    db.exec('ALTER TABLE skins ADD COLUMN dino_type TEXT');
} catch (error) {
    // Spalte existiert schon, kann ignoriert werden
}

try {
    db.exec('ALTER TABLE isle_servers ADD COLUMN icon_url TEXT');
} catch (error) {
    // Spalte existiert schon, kann ignoriert werden
}

try {
    db.exec('ALTER TABLE application_config ADD COLUMN ping_role_id TEXT');
} catch (error) {
    // Spalte existiert schon, kann ignoriert werden
}

try {
    db.exec('ALTER TABLE quotes ADD COLUMN context TEXT');
} catch (error) {
    // Spalte existiert schon, kann ignoriert werden
}

try {
    db.exec('ALTER TABLE quote_config ADD COLUMN panel_message_id TEXT');
} catch (error) {
    // Spalte existiert schon, kann ignoriert werden
}

// Daten aus der Zeit vor dem Multi-Server-Umbau gehören alle zum AirForce-Server
const LEGACY_GUILD_ID = '1551961285376221215';

try {
    db.exec('ALTER TABLE skins ADD COLUMN guild_id TEXT');
} catch (error) {
    // Spalte existiert schon, kann ignoriert werden
}
db.prepare('UPDATE skins SET guild_id = ? WHERE guild_id IS NULL').run(LEGACY_GUILD_ID);

try {
    db.exec('ALTER TABLE server_config ADD COLUMN welcome_channels_text TEXT');
    // Nur beim ersten Anlegen: bisher fest eingebaute Kanal-Liste übernehmen
    db.prepare('UPDATE server_config SET welcome_channels_text = ? WHERE guild_id = ?').run(
        '🎨 Skins: <#1552656740951261344>\n🤡 Memes: <#1551962263999615028>\n💬 Chat: <#1551962258119204866>\n📍 Links: <#1551962252687442071>',
        LEGACY_GUILD_ID,
    );
} catch (error) {
    // Spalte existiert schon, kann ignoriert werden
}

console.log('📦 Datenbank erfolgreich geladen und bereit!');

module.exports = db;