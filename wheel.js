const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const {
    ActionRowBuilder,
    AttachmentBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder,
    EmbedBuilder,
    FileUploadBuilder,
    LabelBuilder,
    MediaGalleryBuilder,
    MediaGalleryItemBuilder,
    MessageFlags,
    ModalBuilder,
    PermissionFlagsBits,
    StringSelectMenuBuilder,
    TextDisplayBuilder,
    TextInputBuilder,
    TextInputStyle,
    UserSelectMenuBuilder,
    escapeMarkdown,
} = require('discord.js');
const db = require('./database.js');
const { getGames } = require('./games.js');
const { PALETTES, paletteColor, planSpin, renderInWorker } = require('./wheelRender.js');

const COLOR = 0xa855f7;
const MEDIA_DIR = path.join(__dirname, 'wheel_media');

const MAX_WHEELS = 25; // Mehr passen nicht in ein Discord-Dropdown
const MAX_ITEMS = 50;
const MAX_LABEL = 40;
const MAX_DESCRIPTION = 100;
const MAX_WEIGHT = 99;
const MAX_LIST_LENGTH = 4000; // Grenze eines Discord-Textfelds
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_SIDE = 6000;

const DEFAULT_SETTINGS = {
    palette: 'neon',
    easing: 'smooth',
    duration: 6,
    centerText: 'DREH!',
    removeWinner: false,
    fillImages: false,
    confetti: true,
};
const EASINGS = {
    smooth: { label: 'Sanft', description: 'Läuft natürlich aus' },
    suspense: { label: 'Nervenkitzel', description: 'Kriecht am Ende langsam über die Kanten' },
    bounce: { label: 'Federnd', description: 'Schießt übers Ziel hinaus und federt zurück' },
};
const DEMO_ITEMS = ['Pizza', 'Sushi', 'Burger', 'Tacos', 'Pasta', 'Ramen', 'Döner', 'Salat'];

// Fehler, deren Text direkt an den User geht
class WheelError extends Error {}

// ---------- Daten ----------

function parseWheel(row) {
    return row && { ...row, items: JSON.parse(row.items), settings: { ...DEFAULT_SETTINGS, ...JSON.parse(row.settings) } };
}

function getConfig(guildId) {
    return db.prepare('SELECT * FROM wheel_config WHERE guild_id = ?').get(guildId);
}

function getWheels(guildId) {
    return db.prepare('SELECT * FROM wheels WHERE guild_id = ? ORDER BY name COLLATE NOCASE').all(guildId).map(parseWheel);
}

function getWheel(guildId, id) {
    return parseWheel(db.prepare('SELECT * FROM wheels WHERE guild_id = ? AND id = ?').get(guildId, id));
}

function getCurrentWheel(guildId) {
    const id = getConfig(guildId)?.current_wheel_id;
    return (id && getWheel(guildId, id)) || getWheels(guildId)[0];
}

function setCurrentWheel(guildId, id) {
    db.prepare('UPDATE wheel_config SET current_wheel_id = ? WHERE guild_id = ?').run(id, guildId);
}

function createWheel(guildId, ownerId, { name, items, kind = 'custom', settings = {} }) {
    const count = db.prepare('SELECT COUNT(*) AS n FROM wheels WHERE guild_id = ?').get(guildId).n;
    if (count >= MAX_WHEELS) throw new WheelError(`Es gibt schon ${MAX_WHEELS} Räder. Löscht erst eins, das ihr nicht mehr braucht.`);

    return db.prepare('INSERT INTO wheels (guild_id, owner_id, kind, name, items, settings, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(guildId, ownerId, kind, name, JSON.stringify(items), JSON.stringify(settings), Date.now()).lastInsertRowid;
}

function saveItems(id, items) {
    db.prepare('UPDATE wheels SET items = ? WHERE id = ?').run(JSON.stringify(items), id);
}

function activeItems(wheel) {
    return wheel.items.filter(item => item.enabled);
}

function canEdit(member, wheel) {
    return wheel.owner_id === member.id || member.permissions.has(PermissionFlagsBits.ManageMessages);
}

// ---------- Einträge als Text: "Pizza x2 #ff0000 | Beschreibung", pausierte beginnen mit 🚫 ----------

const WEIGHT_REGEX = /\s+[x×]\s?(\d{1,2}(?:[.,]\d{1,2})?)$/i;
const COLOR_REGEX = /\s+(#[0-9a-f]{6})$/i;

function createItem(label, extra = {}) {
    return { id: randomUUID().slice(0, 8), label: label.slice(0, MAX_LABEL), weight: 1, enabled: true, ...extra };
}

// Fremde Namen (User, Dateien, Spiele) dürfen kein Trennzeichen enthalten
function safeLabel(text, fallback) {
    return text.replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL).trim() || fallback;
}

function parseLine(line) {
    const [head, ...rest] = line.split('|');
    const description = rest.join('|').trim().slice(0, MAX_DESCRIPTION);
    let label = head.trim();
    const item = { weight: 1, enabled: true };

    if (label.startsWith('🚫')) {
        item.enabled = false;
        label = label.slice('🚫'.length).trim();
    }
    const color = label.match(COLOR_REGEX);
    if (color) {
        item.color = color[1].toLowerCase();
        label = label.slice(0, color.index);
    }
    const weight = label.match(WEIGHT_REGEX);
    if (weight) {
        const value = Number(weight[1].replace(',', '.'));
        if (value > 0) {
            item.weight = Math.min(Math.max(value, 0.1), MAX_WEIGHT);
            label = label.slice(0, weight.index);
        }
    }
    if (description) item.description = description;
    return label.trim() ? { label: label.trim(), ...item } : null;
}

// Bilder und Personen stehen nicht im Text, sie werden über den Namen vom alten Eintrag übernommen
function parseItems(text, oldItems = []) {
    const remaining = [...oldItems];
    return text.split('\n').map(parseLine).filter(Boolean).map(({ label, ...rest }) => {
        const index = remaining.findIndex(old => old.label === label.slice(0, MAX_LABEL));
        const old = index >= 0 ? remaining.splice(index, 1)[0] : {};
        const item = createItem(label, rest);
        if (old.id) item.id = old.id;
        if (old.image) item.image = old.image;
        if (old.user_id) item.user_id = old.user_id;
        return item;
    });
}

function formatItems(items) {
    return items.map(item => {
        let line = item.enabled ? item.label : `🚫 ${item.label}`;
        // Endet der Name selbst auf "x2", muss das Gewicht dahinter stehen, sonst würde er beim Speichern abgeschnitten
        if (item.weight !== 1 || WEIGHT_REGEX.test(item.label)) line += ` x${String(item.weight).replace('.', ',')}`;
        if (item.color) line += ` ${item.color}`;
        if (item.description) line += ` | ${item.description}`;
        return line;
    }).join('\n');
}

function validateItems(items) {
    if (items.length < 2) throw new WheelError('Ein Rad braucht mindestens **2 Einträge**.');
    if (items.length > MAX_ITEMS) throw new WheelError(`Ein Rad kann höchstens **${MAX_ITEMS} Einträge** haben, das wären ${items.length}.`);
    if (formatItems(items).length > MAX_LIST_LENGTH) throw new WheelError('Die Einträge sind zusammen zu lang. Kürze am besten die Beschreibungen.');
}

// ---------- Bilder ----------

// Verkleinert hochgeladene Bilder und speichert sie selbst, weil Discord-Links nach kurzer Zeit ablaufen
async function storeImage(attachment) {
    const name = safeLabel(attachment.name.replace(/\.[^.]+$/, '').replace(/_/g, ' '), 'Bild');
    const tooBig = attachment.size > MAX_IMAGE_BYTES || Math.max(attachment.width ?? 0, attachment.height ?? 0) > MAX_IMAGE_SIDE;
    if (!attachment.contentType?.startsWith('image/') || !attachment.width) throw new WheelError(`**${escapeMarkdown(name)}** ist kein Bild.`);
    if (tooBig) throw new WheelError(`**${escapeMarkdown(name)}** ist zu groß (höchstens 8 MB und ${MAX_IMAGE_SIDE} Pixel pro Seite).`);

    let image;
    try {
        const response = await fetch(attachment.url, { signal: AbortSignal.timeout(20_000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        image = await loadImage(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
        console.error(`Glücksrad-Bild konnte nicht geladen werden: ${error}`);
        throw new WheelError(`**${escapeMarkdown(name)}** konnte ich nicht lesen. Am besten klappen PNG und JPG.`);
    }

    const scale = Math.min(1, 512 / Math.max(image.width, image.height));
    const canvas = createCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);

    const file = `${randomUUID()}.png`;
    await fs.promises.mkdir(MEDIA_DIR, { recursive: true });
    await fs.promises.writeFile(path.join(MEDIA_DIR, file), await canvas.encode('png'));
    return createItem(name, { image: file });
}

function deleteImages(items, keep = []) {
    const kept = new Set(keep.map(item => item.image));
    for (const { image } of items) {
        if (image && !kept.has(image)) fs.promises.unlink(path.join(MEDIA_DIR, image)).catch(() => null);
    }
}

// Pfad oder Link zum Bild eines Eintrags. Profilbilder kommen immer frisch von Discord
async function resolveImage(guild, item) {
    if (item.image) return path.join(MEDIA_DIR, item.image);
    if (!item.user_id) return null;
    const user = await guild.members.fetch(item.user_id).catch(() => null)
        ?? await guild.client.users.fetch(item.user_id).catch(() => null);
    return user?.displayAvatarURL({ extension: 'png', forceStatic: true, size: 128 }) ?? null;
}

// Alles, was der Zeichen-Thread über das Rad wissen muss
async function buildJob(guild, wheel) {
    const visible = activeItems(wheel).length ? activeItems(wheel) : wheel.items;
    return {
        name: wheel.name,
        rotation: wheel.rotation,
        centerText: wheel.settings.centerText,
        fillImages: wheel.settings.fillImages,
        confetti: wheel.settings.confetti,
        items: await Promise.all(visible.map(async item => ({
            id: item.id,
            label: item.label,
            weight: item.weight,
            // Farbe nach Position im ganzen Rad, damit sie gleich bleibt, wenn andere Einträge pausieren
            color: item.color ?? paletteColor(wheel.settings.palette, wheel.items.indexOf(item), wheel.items.length),
            image: await resolveImage(guild, item),
        }))),
    };
}

// ---------- Panel ----------

const spinning = new Set();
const lastImages = new Map(); // guildId -> zuletzt gezeigtes Panel-Bild
const lastResults = new Map(); // guildId -> Gewinner, der gerade im Panel steht

// Pro Server immer nur eine Änderung am Panel gleichzeitig
const locks = new Map();
function withLock(guildId, task) {
    const run = (locks.get(guildId) ?? Promise.resolve()).then(task, task);
    locks.set(guildId, run.catch(() => null));
    return run;
}

function button(id, label, emoji, style = ButtonStyle.Secondary, disabled = false) {
    return new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);
}

function plural(count) {
    return `${count} ${count === 1 ? 'Eintrag' : 'Einträge'}`;
}

function buildPanel(guild, wheel, { image, fileName, spinnerId = null, result = null }) {
    const wheels = getWheels(guild.id);
    const locked = spinnerId !== null;
    const active = activeItems(wheel).length;
    const paused = wheel.items.length - active;

    let status;
    if (locked) {
        status = `### 🥁 <@${spinnerId}> dreht das Rad …`;
    } else if (result) {
        status = `### 🏆 ${escapeMarkdown(result.label)}${result.user_id ? ` (<@${result.user_id}>)` : ''}\n` +
            (result.description ? `${escapeMarkdown(result.description)}\n` : '') +
            `-# Gedreht von <@${result.spinnerId}>`;
    } else {
        status = '-# Wähle ein Rad aus oder erstelle dein eigenes. Drehen darf jeder, alle sehen es live.';
    }

    const main = new ActionRowBuilder().addComponents(
        button('wheel_spin', result ? 'NOCHMAL!' : 'DREHEN!', '🎡', ButtonStyle.Success, locked),
    );
    const winner = result && wheel.items.find(item => item.id === result.itemId);
    if (winner?.enabled && !locked) main.addComponents(button(`wheel_pause_${wheel.id}_${winner.id}`, 'Gewinner entfernen', '🚫'));
    if (paused > 0) main.addComponents(button(`wheel_reset_${wheel.id}`, `Alle zurückholen (${paused})`, '♻️', ButtonStyle.Secondary, locked));

    const quick = new ActionRowBuilder().addComponents(button('wheel_voice', 'Voice-Rad', '🎙️', ButtonStyle.Secondary, locked));
    if (getGames(guild.id).length >= 2) quick.addComponents(button('wheel_games', 'Spiele-Rad', '🎮', ButtonStyle.Secondary, locked));
    quick.addComponents(button('wheel_history', 'Verlauf', '📜'));

    const container = new ContainerBuilder()
        .setAccentColor(COLOR)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `## 🎡 ${escapeMarkdown(wheel.name)}\n-# ${plural(active)}${paused ? `, ${paused} pausiert` : ''} • erstellt von <@${wheel.owner_id}>`,
        ))
        .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(
            new MediaGalleryItemBuilder().setURL(`attachment://${fileName}`).setDescription(`Glücksrad ${wheel.name}`.slice(0, 200)),
        ))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(status))
        .addActionRowComponents(main)
        .addActionRowComponents(new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
                .setCustomId('wheel_select')
                .setPlaceholder('Anderes Rad auswählen')
                .setDisabled(locked)
                .addOptions(wheels.map(w => ({
                    label: w.name,
                    value: String(w.id),
                    description: plural(w.items.length),
                    default: w.id === wheel.id,
                }))),
        ))
        .addActionRowComponents(quick)
        .addActionRowComponents(new ActionRowBuilder().addComponents(
            button('wheel_new', 'Neues Rad', '➕', ButtonStyle.Primary),
            button(`wheel_edit_${wheel.id}`, 'Einträge', '📝', ButtonStyle.Secondary, locked),
            button(`wheel_design_${wheel.id}`, 'Design', '🎨', ButtonStyle.Secondary, locked),
            button(`wheel_delete_${wheel.id}`, 'Löschen', '🗑️', ButtonStyle.Secondary, locked),
        ));

    return {
        flags: MessageFlags.IsComponentsV2,
        components: [container],
        files: [new AttachmentBuilder(image, { name: fileName })],
        allowedMentions: { parse: [] },
    };
}

async function fetchPanel(guild) {
    const config = getConfig(guild.id);
    const channel = config && await guild.channels.fetch(config.channel_id).catch(() => null);
    const message = config?.message_id && await channel?.messages.fetch(config.message_id).catch(() => null);
    return { channel, message: message || null };
}

// Panel mit dem aktuell ausgewählten Rad neu zeichnen. repost: löschen und unten im Kanal neu posten
async function updatePanel(guild, { repost = false } = {}) {
    const { channel, message } = await fetchPanel(guild);
    const wheel = getCurrentWheel(guild.id);
    if (!channel || !wheel) return null;

    const { png } = await renderInWorker({ type: 'still', ...await buildJob(guild, wheel) });
    lastImages.set(guild.id, png);
    lastResults.delete(guild.id);
    const payload = buildPanel(guild, wheel, { image: png, fileName: 'gluecksrad.png' });

    if (message && !repost) return message.edit({ ...payload, attachments: [] });

    await message?.delete().catch(() => null);
    const posted = await channel.send(payload);
    db.prepare('UPDATE wheel_config SET message_id = ? WHERE guild_id = ?').run(posted.id, guild.id);
    return posted;
}

// Während einer Drehung bleibt das Panel, wie es ist. Gespeicherte Änderungen erscheinen beim nächsten Zeichnen
async function refreshPanel(guild) {
    if (!spinning.has(guild.id)) await withLock(guild.id, () => updatePanel(guild));
}

// Nach dem Start: Panels neu zeichnen, falls der Bot mitten in einer Drehung beendet wurde
async function refreshAllPanels(client) {
    for (const { guild_id } of db.prepare('SELECT guild_id FROM wheel_config').all()) {
        const guild = client.guilds.cache.get(guild_id);
        if (!guild) continue;
        await refreshPanel(guild).catch(error => console.error(`Glücksrad-Panel konnte nicht aktualisiert werden (Guild ${guild_id}): ${error}`));
    }
}

// Richtet das Panel in einem Kanal ein. Beim ersten Mal gibt es ein Beispielrad
async function setupPanel(guild, channel, ownerId) {
    const { channel: oldChannel, message: oldMessage } = await fetchPanel(guild);
    if (oldMessage && oldChannel.id !== channel.id) {
        await oldMessage.delete().catch(() => null);
        db.prepare('UPDATE wheel_config SET message_id = NULL WHERE guild_id = ?').run(guild.id);
    }

    db.prepare(`INSERT INTO wheel_config (guild_id, channel_id) VALUES (?, ?)
                ON CONFLICT(guild_id) DO UPDATE SET channel_id = excluded.channel_id`).run(guild.id, channel.id);
    if (!getWheels(guild.id).length) {
        createWheel(guild.id, ownerId, { name: 'Was essen wir heute?', items: DEMO_ITEMS.map(label => createItem(label)) });
    }
    await withLock(guild.id, () => updatePanel(guild, { repost: true }));
}

async function removePanel(guild) {
    const { message } = await fetchPanel(guild);
    const removed = db.prepare('DELETE FROM wheel_config WHERE guild_id = ?').run(guild.id).changes > 0;
    await message?.delete().catch(() => null);
    return removed;
}

// ---------- Drehen ----------

function setPaused(wheelId, itemId) {
    const wheel = parseWheel(db.prepare('SELECT * FROM wheels WHERE id = ?').get(wheelId));
    const item = wheel?.items.find(entry => entry.id === itemId);
    if (!item) return;
    item.enabled = false;
    saveItems(wheelId, wheel.items);
}

async function runSpin(guild, wheel, spinnerId) {
    const { message } = await fetchPanel(guild);
    if (!message) throw new Error('Panel-Nachricht nicht gefunden');

    // Knöpfe sofort sperren, das Zeichnen dauert ein paar Sekunden
    const still = lastImages.get(guild.id);
    if (still) {
        await message.edit({ ...buildPanel(guild, wheel, { image: still, fileName: 'gluecksrad.png', spinnerId }), attachments: [] });
    }

    const job = await buildJob(guild, wheel);
    const plan = planSpin({ ...job, easing: wheel.settings.easing, duration: wheel.settings.duration });
    const { gif, png, duration } = await renderInWorker({ type: 'spin', ...job, plan });

    await message.edit({ ...buildPanel(guild, wheel, { image: gif, fileName: 'drehung.gif', spinnerId }), attachments: [] });

    // Kleiner Puffer, damit auch langsamere Verbindungen die Drehung bis zum Ende sehen
    await sleep(duration + 2000);

    const winner = wheel.items.find(item => item.id === job.items[plan.winner].id);
    db.prepare('UPDATE wheels SET rotation = ? WHERE id = ?').run(plan.end, wheel.id);
    db.prepare('INSERT INTO wheel_history (guild_id, wheel_id, label, spun_by, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(guild.id, wheel.id, winner.label, spinnerId, Date.now());
    if (wheel.settings.removeWinner) setPaused(wheel.id, winner.id);

    const result = { ...winner, itemId: winner.id, spinnerId, wheelId: wheel.id };
    lastImages.set(guild.id, png);
    lastResults.set(guild.id, result);
    const latest = getWheel(guild.id, wheel.id) ?? wheel;
    await message.edit({ ...buildPanel(guild, latest, { image: png, fileName: 'gewinner.png', result }), attachments: [] });
}

async function handleSpin(interaction) {
    const guild = interaction.guild;
    const wheel = getCurrentWheel(guild.id);
    if (!wheel) throw new WheelError('Es gibt noch kein Rad. Erstelle eins mit **➕ Neues Rad**.');
    if (activeItems(wheel).length < 2) {
        throw new WheelError('Zum Drehen braucht es mindestens **2 aktive Einträge**. Hol pausierte mit **♻️ Alle zurückholen** wieder dazu.');
    }

    spinning.add(guild.id);
    try {
        await interaction.deferUpdate();
        await withLock(guild.id, () => runSpin(guild, wheel, interaction.user.id));
    } catch (error) {
        // Panel wieder benutzbar machen, die Fehlermeldung schickt interactionCreate.js
        await withLock(guild.id, () => updatePanel(guild)).catch(() => null);
        throw error;
    } finally {
        spinning.delete(guild.id);
    }
}

// ---------- Schnelle Räder aus dem Server ----------

// Voice- und Spiele-Rad gibt es je einmal pro Server, sie werden bei jedem Klick neu befüllt
function saveQuickWheel(interaction, kind, name, items) {
    const guildId = interaction.guild.id;
    const existing = db.prepare('SELECT id FROM wheels WHERE guild_id = ? AND kind = ?').get(guildId, kind);
    if (existing) {
        db.prepare('UPDATE wheels SET name = ?, items = ?, owner_id = ? WHERE id = ?')
            .run(name, JSON.stringify(items), interaction.user.id, existing.id);
    }
    setCurrentWheel(guildId, existing?.id ?? createWheel(guildId, interaction.user.id, { kind, name, items }));
}

function fillVoiceWheel(interaction) {
    const channel = interaction.member.voice.channel;
    if (!channel) throw new WheelError('Geh erst in einen Sprachkanal, dann kommen alle von dort aufs Rad.');

    const members = [...channel.members.filter(member => !member.user.bot).values()].slice(0, MAX_ITEMS);
    if (members.length < 2) throw new WheelError('Du bist allein im Sprachkanal. Zum Drehen braucht es mindestens 2 Personen.');

    saveQuickWheel(interaction, 'voice', safeLabel(`Voice: ${channel.name}`, 'Voice-Rad'),
        members.map(member => createItem(safeLabel(member.displayName, member.user.username), { user_id: member.id })));
}

function fillGamesWheel(interaction) {
    const games = getGames(interaction.guild.id);
    if (games.length < 2) throw new WheelError('Es gibt noch keine 2 Spiele. Admins fügen sie mit `/game-add` hinzu.');
    saveQuickWheel(interaction, 'games', 'Was zocken wir?', games.map(game => createItem(safeLabel(game.name, 'Spiel'))));
}

// ---------- Formulare ----------

function buildWheelModal(wheel = null) {
    const name = new TextInputBuilder()
        .setCustomId('wheel_name')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('z. B. Wer holt die Pizza?')
        .setMaxLength(50)
        .setRequired(true);
    const list = new TextInputBuilder()
        .setCustomId('wheel_items')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Pizza\nSushi x2\nBurger #ff8800 | mit extra Käse')
        .setMaxLength(MAX_LIST_LENGTH)
        .setRequired(false);
    if (wheel) {
        name.setValue(wheel.name);
        list.setValue(formatItems(wheel.items));
    }

    return new ModalBuilder()
        .setCustomId(`wheel_save_${wheel?.id ?? 'new'}`)
        .setTitle(wheel ? '📝 Rad bearbeiten' : '🎡 Neues Glücksrad')
        .addLabelComponents(
            new LabelBuilder().setLabel('Name des Rads').setTextInputComponent(name),
            new LabelBuilder()
                .setLabel('Einträge, einer pro Zeile')
                .setDescription('x2 = doppelte Chance, #ff8800 = Farbe, | Text = Beschreibung, 🚫 davor = pausiert')
                .setTextInputComponent(list),
            new LabelBuilder()
                .setLabel(wheel ? 'Personen dazunehmen (optional)' : 'Personen (optional)')
                .setDescription('Kommen mit ihrem Profilbild aufs Rad')
                .setUserSelectMenuComponent(
                    new UserSelectMenuBuilder().setCustomId('wheel_members').setMinValues(0).setMaxValues(25).setRequired(false),
                ),
            new LabelBuilder()
                .setLabel(wheel ? 'Bilder dazunehmen (optional)' : 'Bilder (optional)')
                .setDescription('Jedes Bild wird ein Eintrag, der Dateiname wird sein Name')
                .setFileUploadComponent(
                    new FileUploadBuilder().setCustomId('wheel_images').setMinValues(0).setMaxValues(10).setRequired(false),
                ),
        );
}

function buildDesignModal(wheel) {
    const { settings } = wheel;
    const select = (id, options) => new StringSelectMenuBuilder().setCustomId(id).addOptions(options);
    const centerText = new TextInputBuilder()
        .setCustomId('wheel_center')
        .setStyle(TextInputStyle.Short)
        .setMaxLength(10)
        .setRequired(false);
    if (settings.centerText) centerText.setValue(settings.centerText);

    return new ModalBuilder()
        .setCustomId(`wheel_look_${wheel.id}`)
        .setTitle('🎨 Design')
        .addLabelComponents(
            new LabelBuilder().setLabel('Farben').setStringSelectMenuComponent(select('wheel_palette',
                Object.entries(PALETTES).map(([value, { name }]) => ({ label: name, value, default: value === settings.palette })))),
            new LabelBuilder().setLabel('Auslaufen').setStringSelectMenuComponent(select('wheel_easing',
                Object.entries(EASINGS).map(([value, easing]) => ({ ...easing, value, default: value === settings.easing })))),
            new LabelBuilder().setLabel('Dauer der Drehung').setStringSelectMenuComponent(select('wheel_duration',
                [4, 6, 8].map(value => ({ label: `${value} Sekunden`, value: String(value), default: value === settings.duration })))),
            new LabelBuilder().setLabel('Text in der Mitte').setTextInputComponent(centerText),
            new LabelBuilder().setLabel('Extras').setStringSelectMenuComponent(select('wheel_extras', [
                { label: 'Gewinner danach pausieren', description: 'Für Auslosungen ohne Wiederholung', value: 'removeWinner', default: settings.removeWinner },
                { label: 'Bilder füllen das ganze Segment', description: 'Statt als rundes Medaillon', value: 'fillImages', default: settings.fillImages },
                { label: 'Konfetti', value: 'confetti', default: settings.confetti },
            ]).setMinValues(0).setMaxValues(3).setRequired(false)),
        );
}

async function saveWheelForm(interaction, wheelId) {
    const guild = interaction.guild;
    const { fields, user } = interaction;
    await interaction.deferReply({ ephemeral: true });

    const existing = wheelId && getWheel(guild.id, wheelId);
    if (wheelId && !existing) throw new WheelError('Dieses Rad gibt es nicht mehr.');
    if (existing && !canEdit(interaction.member, existing)) throw new WheelError('Dieses Rad können nur der Ersteller und das Team bearbeiten.');

    const name = safeLabel(fields.getTextInputValue('wheel_name'), 'Mein Glücksrad');
    const items = parseItems(fields.getTextInputValue('wheel_items'), existing?.items);

    const members = fields.getSelectedMembers('wheel_members');
    for (const selected of fields.getSelectedUsers('wheel_members')?.values() ?? []) {
        if (items.some(item => item.user_id === selected.id)) continue;
        items.push(createItem(safeLabel(members?.get(selected.id)?.displayName ?? selected.displayName, selected.username), { user_id: selected.id }));
    }

    // Erst prüfen, dann Bilder laden, damit bei Fehlern keine Dateien übrig bleiben
    const uploads = [...fields.getUploadedFiles('wheel_images')?.values() ?? []];
    validateItems([...items, ...uploads.map(() => createItem('Bild'))]);
    const stored = await Promise.allSettled(uploads.map(storeImage));
    const images = stored.filter(entry => entry.status === 'fulfilled').map(entry => entry.value);

    let id = existing?.id;
    try {
        const failed = stored.find(entry => entry.status === 'rejected');
        if (failed) throw failed.reason;
        items.push(...images);
        validateItems(items);

        if (existing) {
            db.prepare('UPDATE wheels SET name = ?, items = ? WHERE id = ?').run(name, JSON.stringify(items), existing.id);
        } else {
            id = createWheel(guild.id, user.id, { name, items });
        }
    } catch (error) {
        deleteImages(images);
        throw error;
    }
    if (existing) deleteImages(existing.items, items);

    const busy = spinning.has(guild.id);
    if (!busy) setCurrentWheel(guild.id, id);
    await refreshPanel(guild);
    await interaction.editReply({
        content: `✅ **${escapeMarkdown(name)}** ist gespeichert (${plural(items.length)}).` +
            (busy ? ' Gerade dreht sich noch ein Rad, danach kannst du deins im Dropdown auswählen.' : ''),
    });
}

async function saveDesignForm(interaction, wheel) {
    const { fields, guild } = interaction;
    const extras = fields.getStringSelectValues('wheel_extras') ?? [];
    const settings = {
        palette: fields.getStringSelectValues('wheel_palette')[0],
        easing: fields.getStringSelectValues('wheel_easing')[0],
        duration: Number(fields.getStringSelectValues('wheel_duration')[0]),
        centerText: fields.getTextInputValue('wheel_center').trim(),
        removeWinner: extras.includes('removeWinner'),
        fillImages: extras.includes('fillImages'),
        confetti: extras.includes('confetti'),
    };

    await interaction.deferReply({ ephemeral: true });
    db.prepare('UPDATE wheels SET settings = ? WHERE id = ?').run(JSON.stringify(settings), wheel.id);
    await refreshPanel(guild);
    await interaction.editReply({ content: `✅ Design von **${escapeMarkdown(wheel.name)}** gespeichert.` });
}

// ---------- Verlauf ----------

function buildHistory(wheel) {
    const total = db.prepare('SELECT COUNT(*) AS n FROM wheel_history WHERE wheel_id = ?').get(wheel.id).n;
    const embed = new EmbedBuilder().setColor(COLOR).setTitle(`📜 Verlauf: ${wheel.name}`);
    if (!total) return embed.setDescription('Dieses Rad wurde noch nicht gedreht.');

    const top = db.prepare('SELECT label, COUNT(*) AS n FROM wheel_history WHERE wheel_id = ? GROUP BY label ORDER BY n DESC, label LIMIT 8').all(wheel.id);
    const recent = db.prepare('SELECT * FROM wheel_history WHERE wheel_id = ? ORDER BY id DESC LIMIT 10').all(wheel.id);

    return embed
        .setDescription(top.map(row => {
            const bar = '█'.repeat(Math.max(1, Math.round(row.n / top[0].n * 12)));
            return `\`${bar.padEnd(12, '░')}\` **${escapeMarkdown(row.label)}** · ${row.n}× (${Math.round(row.n / total * 100)} %)`;
        }).join('\n'))
        .addFields({
            name: 'Letzte Drehungen',
            value: recent.map(row => `<t:${Math.floor(row.created_at / 1000)}:R> ${escapeMarkdown(row.label)}`).join('\n').slice(0, 1024),
        })
        .setFooter({ text: `${total} ${total === 1 ? 'Drehung' : 'Drehungen'} insgesamt` });
}

// ---------- Buttons, Auswahl & Formulare ----------

async function route(interaction) {
    const guild = interaction.guild;
    const [, action, id, itemId] = interaction.customId.split('_');

    if (interaction.isModalSubmit() && action === 'save') return saveWheelForm(interaction, id === 'new' ? null : Number(id));

    if (!getConfig(guild.id)) throw new WheelError('Das Glücksrad ist auf diesem Server abgeschaltet.');

    // Funktioniert auch, während sich das Rad dreht
    if (action === 'new') return interaction.showModal(buildWheelModal());
    if (action === 'history') {
        const current = getCurrentWheel(guild.id);
        if (!current) throw new WheelError('Es gibt noch kein Rad.');
        return interaction.reply({ embeds: [buildHistory(current)], ephemeral: true });
    }

    const wheel = id ? getWheel(guild.id, Number(id)) : null;
    if (id && !wheel) throw new WheelError('Dieses Rad gibt es nicht mehr.');
    if (interaction.isModalSubmit() && action === 'look') {
        if (!canEdit(interaction.member, wheel)) throw new WheelError('Dieses Rad können nur der Ersteller und das Team bearbeiten.');
        return saveDesignForm(interaction, wheel);
    }

    if (spinning.has(guild.id)) throw new WheelError('Das Rad dreht sich gerade. Einen Moment noch!');

    if (action === 'spin') return handleSpin(interaction);

    if (action === 'select') {
        const selected = getWheel(guild.id, Number(interaction.values[0]));
        if (!selected) throw new WheelError('Dieses Rad gibt es nicht mehr.');
        setCurrentWheel(guild.id, selected.id);
        await interaction.deferUpdate();
        return refreshPanel(guild);
    }

    if (action === 'voice' || action === 'games') {
        if (action === 'voice') fillVoiceWheel(interaction);
        else fillGamesWheel(interaction);
        await interaction.deferUpdate();
        return refreshPanel(guild);
    }

    if (action === 'reset') {
        saveItems(wheel.id, wheel.items.map(item => ({ ...item, enabled: true })));
        await interaction.deferUpdate();
        return refreshPanel(guild);
    }

    // Gewinner entfernen darf auch, wer gerade gedreht hat
    if (action === 'pause') {
        const result = lastResults.get(guild.id);
        const spunIt = result?.wheelId === wheel.id && result.itemId === itemId && result.spinnerId === interaction.user.id;
        if (!spunIt && !canEdit(interaction.member, wheel)) {
            throw new WheelError('Das können nur die Person, die gedreht hat, der Ersteller des Rads und das Team.');
        }
        setPaused(wheel.id, itemId);
        await interaction.deferUpdate();
        return refreshPanel(guild);
    }

    if (!canEdit(interaction.member, wheel)) {
        throw new WheelError('Dieses Rad können nur der Ersteller und das Team ändern. Mit **➕ Neues Rad** baust du dir dein eigenes.');
    }
    if (action === 'edit') return interaction.showModal(buildWheelModal(wheel));
    if (action === 'design') return interaction.showModal(buildDesignModal(wheel));

    if (action === 'delete') {
        if (getWheels(guild.id).length < 2) throw new WheelError('Das ist das letzte Rad. Erstelle erst ein neues, bevor du es löschst.');
        return interaction.reply({
            content: `**${escapeMarkdown(wheel.name)}** samt Verlauf wirklich löschen?`,
            components: [new ActionRowBuilder().addComponents(button(`wheel_confirm_${wheel.id}`, 'Ja, löschen', '🗑️', ButtonStyle.Danger))],
            ephemeral: true,
        });
    }

    if (action === 'confirm') {
        if (getWheels(guild.id).length < 2) throw new WheelError('Das ist das letzte Rad, es kann nicht gelöscht werden.');
        db.prepare('DELETE FROM wheel_history WHERE wheel_id = ?').run(wheel.id);
        db.prepare('DELETE FROM wheels WHERE id = ?').run(wheel.id);
        deleteImages(wheel.items);
        await interaction.update({ content: `🗑️ **${escapeMarkdown(wheel.name)}** wurde gelöscht.`, components: [] });
        return refreshPanel(guild);
    }
}

async function handleWheelInteraction(interaction) {
    try {
        await route(interaction);
    } catch (error) {
        if (!(error instanceof WheelError)) throw error;
        const content = `❌ ${error.message}`;
        if (interaction.deferred || interaction.replied) await interaction.followUp({ content, ephemeral: true });
        else await interaction.reply({ content, ephemeral: true });
    }
}

module.exports = { formatItems, handleWheelInteraction, parseItems, refreshAllPanels, removePanel, setupPanel };
