const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType } = require('discord.js');
const db = require('./database.js');

const COLOR = '#8B0000';
// Discord erlaubt 5 Reihen mit je 5 Buttons
const MAX_GAMES = 25;

// Ein Standard-Emoji (auch mit Hautfarbe/zusammengesetzt) oder ein Server-Emoji wie <:ark:123>
const EMOJI_REGEX = /^(<a?:\w+:\d+>|\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*)$/u;

function getGames(guildId) {
    return db.prepare('SELECT * FROM games WHERE guild_id = ? ORDER BY name COLLATE NOCASE').all(guildId);
}

function findGame(guildId, name) {
    return db.prepare('SELECT * FROM games WHERE guild_id = ? AND name = ? COLLATE NOCASE').get(guildId, name);
}

function buildGamePanel(guildId) {
    const games = getGames(guildId);

    const embed = new EmbedBuilder()
        .setColor(COLOR)
        .setTitle('🎮 Spiele-Rollen')
        .setDescription(games.length
            ? 'Klick auf ein Spiel, um die Rolle zu bekommen und den Bereich dazu freizuschalten. ' +
              'Nochmal klicken nimmt sie wieder weg.\n\n' +
              games.map(game => `${game.emoji ?? '🎮'} **${game.name}**`).join('\n')
            : 'Hier gibt es noch keine Spiele.');

    const rows = [];
    games.forEach((game, i) => {
        if (i % 5 === 0) rows.push(new ActionRowBuilder());
        const button = new ButtonBuilder()
            .setCustomId(`game_toggle_${game.id}`)
            .setLabel(game.name)
            .setStyle(ButtonStyle.Secondary);
        if (game.emoji) button.setEmoji(game.emoji);
        rows[rows.length - 1].addComponents(button);
    });

    return { embeds: [embed], components: rows };
}

// Panel nach Änderungen neu zeichnen (falls es eins gibt)
async function updateGamePanel(guild) {
    const config = db.prepare('SELECT * FROM game_panel WHERE guild_id = ?').get(guild.id);
    if (!config) return;

    const channel = await guild.channels.fetch(config.channel_id).catch(() => null);
    const message = await channel?.messages.fetch(config.message_id).catch(() => null);
    await message?.edit(buildGamePanel(guild.id)).catch(error =>
        console.error(`Spiele-Panel konnte nicht aktualisiert werden (Guild ${guild.id}): ${error}`));
}

// Nur Leute mit der Spiel-Rolle sehen den Kanal. Der Bot bekommt eigene Rechte, damit er den Bereich weiter verwalten kann.
async function restrictToRole(channel, role) {
    const guild = channel.guild;
    await channel.permissionOverwrites.edit(guild.roles.everyone, { ViewChannel: false });
    await channel.permissionOverwrites.edit(role, { ViewChannel: true });
    await channel.permissionOverwrites.edit(guild.client.user.id, { ViewChannel: true, ManageChannels: true });
}

// Legt Rolle und Kategorie an, oder verknüpft vorhandene. Gibt zurück, was erstellt wurde.
async function createGameArea(guild, { name, emoji, role, category }) {
    const label = emoji ? `${emoji} ${name}` : name;
    const createdRole = !role;
    const createdCategory = !category;

    role ??= await guild.roles.create({ name, reason: `Spiele-Rolle für ${name}` });

    if (category) {
        // Vorhandene Kategorie: Kanäle darin ebenfalls abschirmen, bestehende Rechte bleiben erhalten
        await restrictToRole(category, role);
        for (const child of category.children.cache.values()) {
            await restrictToRole(child, role);
        }
    } else {
        category = await guild.channels.create({ name: label, type: ChannelType.GuildCategory });
        await restrictToRole(category, role);
        for (const [channelName, type] of [['💬・chat', ChannelType.GuildText], ['🔊 Voice', ChannelType.GuildVoice]]) {
            const channel = await guild.channels.create({ name: channelName, type, parent: category.id });
            await channel.lockPermissions();
        }
    }

    const result = db.prepare(`
        INSERT INTO games (guild_id, name, emoji, role_id, category_id, created_role, created_category)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(guild.id, name, emoji, role.id, category.id, createdRole ? 1 : 0, createdCategory ? 1 : 0);

    return { id: result.lastInsertRowid, role, category, createdRole, createdCategory };
}

// Entfernt das Spiel. Mit deleteCreated werden auch Rolle und Kategorie gelöscht, aber nur, wenn der Bot sie erstellt hat.
async function removeGame(guild, game, deleteCreated) {
    const deleted = [];

    if (deleteCreated && game.created_category) {
        const category = await guild.channels.fetch(game.category_id).catch(() => null);
        if (category) {
            for (const child of category.children.cache.values()) await child.delete();
            await category.delete();
            deleted.push('Kategorie');
        }
    }
    if (deleteCreated && game.created_role) {
        const role = await guild.roles.fetch(game.role_id).catch(() => null);
        if (role) {
            await role.delete();
            deleted.push('Rolle');
        }
    }

    db.prepare('DELETE FROM games WHERE id = ?').run(game.id);
    await updateGamePanel(guild);
    return deleted;
}

async function handleGameInteraction(interaction) {
    if (!interaction.isButton() || !interaction.customId.startsWith('game_toggle_')) return;

    const id = Number(interaction.customId.replace('game_toggle_', ''));
    const game = db.prepare('SELECT * FROM games WHERE id = ? AND guild_id = ?').get(id, interaction.guild.id);
    if (!game) {
        return interaction.reply({ content: '❌ Dieses Spiel gibt es nicht mehr.', ephemeral: true });
    }

    const member = interaction.member;
    const label = `${game.emoji ?? '🎮'} **${game.name}**`;

    if (member.roles.cache.has(game.role_id)) {
        await member.roles.remove(game.role_id);
        return interaction.reply({ content: `➖ ${label} entfernt. Der Bereich ist für dich wieder ausgeblendet.`, ephemeral: true });
    }

    await member.roles.add(game.role_id);
    return interaction.reply({ content: `✅ Du hast jetzt ${label}. Der Bereich dazu ist links in der Kanalliste freigeschaltet.`, ephemeral: true });
}

module.exports = {
    EMOJI_REGEX,
    MAX_GAMES,
    buildGamePanel,
    createGameArea,
    findGame,
    getGames,
    handleGameInteraction,
    removeGame,
    updateGamePanel,
};
