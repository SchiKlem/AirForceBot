const { EmbedBuilder } = require('discord.js');
const { GameDig } = require('gamedig');
const db = require('./database.js');

async function queryServer(server) {
    try {
        const state = await GameDig.query({
            type: 'tie',
            host: server.host,
            port: server.port,
            maxAttempts: 2,
            socketTimeout: 3000,
        });

        return {
            ...server,
            online: true,
            map: state.map,
            players: state.numplayers ?? 0,
            maxPlayers: state.maxplayers ?? '?',
        };
    } catch (error) {
        return { ...server, online: false };
    }
}

async function buildStatusEmbeds(guildId) {
    const servers = db.prepare('SELECT * FROM isle_servers WHERE guild_id = ?').all(guildId);

    if (servers.length === 0) {
        return [
            new EmbedBuilder()
                .setColor('#8B0000')
                .setTitle('🦖 Auf diesen Servern spielen wir aktuell')
                .setDescription('Noch keine Server hinterlegt. Nutze `/isle-server-add`.'),
        ];
    }

    const results = await Promise.all(servers.map(queryServer));

    const embeds = results.map(r => {
        const embed = new EmbedBuilder()
            .setColor(r.online ? '#43B581' : '#ED4245')
            .setTitle(`${r.online ? '🟢' : '🔴'} ${r.label}`)
            .setDescription(
                r.online
                    ? `**Spieler:** ${r.players}/${r.maxPlayers}\n**Map:** ${r.map || 'Unbekannt'}`
                    : 'Offline oder nicht erreichbar'
            );

        if (r.icon_url) embed.setThumbnail(r.icon_url);
        return embed;
    });

    embeds[embeds.length - 1].setFooter({ text: 'Aktualisiert sich automatisch alle paar Minuten' }).setTimestamp();

    return embeds;
}

async function updateAllPanels(client) {
    const panels = db.prepare('SELECT * FROM isle_panels').all();

    for (const panel of panels) {
        try {
            const channel = await client.channels.fetch(panel.channel_id);
            if (!channel) continue;

            const message = await channel.messages.fetch(panel.message_id);
            if (!message) continue;

            const embeds = await buildStatusEmbeds(panel.guild_id);
            await message.edit({ embeds });
        } catch (error) {
            // 10003 = Unknown Channel, 10008 = Unknown Message: Panel wurde gelöscht, Eintrag entfernen
            if (error.code === 10003 || error.code === 10008) {
                db.prepare('DELETE FROM isle_panels WHERE guild_id = ?').run(panel.guild_id);
                console.warn(`Isle-Panel (Guild ${panel.guild_id}) existiert nicht mehr, Eintrag wurde entfernt.`);
                continue;
            }
            console.error(`Fehler beim Aktualisieren des Isle-Panels (Guild ${panel.guild_id}): ${error}`);
        }
    }
}

module.exports = { buildStatusEmbeds, updateAllPanels };