const { EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const db = require('./database.js');

const PAGE_SIZE = 25;

function buildSkinsPage(guildId, page = 0) {
    const all = db.prepare('SELECT * FROM skins WHERE guild_id = ? ORDER BY skin_name COLLATE NOCASE').all(guildId);
    const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
    const safePage = Math.min(Math.max(page, 0), totalPages - 1);
    const pageItems = all.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

    const embed = new EmbedBuilder()
        .setColor('#8B0000')
        .setTitle('🦖 Skin-Code Übersicht')
        .setFooter({ text: `Seite ${safePage + 1}/${totalPages} • ${all.length} Skins insgesamt • /skin-add zum Hinzufügen` });

    embed.setDescription(
        all.length === 0
            ? 'Noch keine Skins hinterlegt. Sei der Erste mit `/skin-add`!'
            : 'Wähle unten einen Skin aus, um den Code angezeigt zu bekommen.'
    );

    const components = [];

    if (pageItems.length > 0) {
        const select = new StringSelectMenuBuilder()
            .setCustomId(`skin_select_${safePage}`)
            .setPlaceholder('Skin auswählen...')
            .addOptions(pageItems.map(item => ({
                label: item.skin_name.slice(0, 100),
                description: item.dino_type ? `Dino: ${item.dino_type}` : undefined,
                value: item.id.toString(),
                emoji: '🦕',
            })));

        components.push(new ActionRowBuilder().addComponents(select));
    }

    if (totalPages > 1) {
        const prev = new ButtonBuilder()
            .setCustomId(`skins_page_${safePage - 1}`)
            .setLabel('◀ Zurück')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(safePage === 0);

        const next = new ButtonBuilder()
            .setCustomId(`skins_page_${safePage + 1}`)
            .setLabel('Weiter ▶')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(safePage >= totalPages - 1);

        components.push(new ActionRowBuilder().addComponents(prev, next));
    }

    return { embeds: [embed], components };
}

module.exports = { buildSkinsPage };