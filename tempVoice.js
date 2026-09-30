const {
    ChannelType,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    StringSelectMenuBuilder,
} = require('discord.js');
const db = require('./database.js');

// Discord erlaubt nur 2 Umbenennungen pro Kanal alle 10 Minuten.
// discord.js würde sonst still bis zu 10 Minuten warten, deshalb zählen wir selbst mit.
const RENAME_LIMIT = 2;
const RENAME_WINDOW = 10 * 60 * 1000;
const renameHistory = new Map();

function getTempChannel(channelId) {
    return db.prepare('SELECT * FROM temp_channels WHERE channel_id = ?').get(channelId);
}

function buildControlPanel(ownerId) {
    const embed = new EmbedBuilder()
        .setColor('#8B0000')
        .setTitle('🔊 Dein eigener Sprachkanal')
        .setDescription(
            `Besitzer: <@${ownerId}>\n\n` +
            'Mit den Buttons unten kannst du deinen Kanal steuern. ' +
            'Sobald alle den Kanal verlassen haben, wird er automatisch gelöscht.'
        );

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('tempvoice_rename').setLabel('Umbenennen').setEmoji('✏️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('tempvoice_limit').setLabel('Limit').setEmoji('👥').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('tempvoice_kick').setLabel('Entfernen').setEmoji('👢').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('tempvoice_claim').setLabel('Übernehmen').setEmoji('👑').setStyle(ButtonStyle.Primary),
    );

    return { embeds: [embed], components: [row] };
}

// Jemand ist dem "Kanal erstellen"-Kanal beigetreten
async function createTempChannel(member, config) {
    // Hat die Person schon einen eigenen Kanal? Dann einfach dorthin verschieben
    const existing = db.prepare('SELECT * FROM temp_channels WHERE guild_id = ? AND owner_id = ?').get(member.guild.id, member.id);
    if (existing) {
        const existingChannel = member.guild.channels.cache.get(existing.channel_id);
        if (existingChannel) {
            await member.voice.setChannel(existingChannel);
            return;
        }
        db.prepare('DELETE FROM temp_channels WHERE channel_id = ?').run(existing.channel_id);
    }

    const creatorChannel = member.guild.channels.cache.get(config.creator_channel_id);

    const channel = await member.guild.channels.create({
        name: `🔊 ${member.displayName}`.slice(0, 100),
        type: ChannelType.GuildVoice,
        parent: config.category_id || creatorChannel?.parentId || null,
    });

    db.prepare('INSERT INTO temp_channels (channel_id, guild_id, owner_id) VALUES (?, ?, ?)')
        .run(channel.id, member.guild.id, member.id);

    try {
        await member.voice.setChannel(channel);
    } catch (error) {
        // Person hat den Voice schon wieder verlassen, bevor wir sie verschieben konnten
        await deleteTempChannel(channel);
        return;
    }

    try {
        await channel.send(buildControlPanel(member.id));
    } catch (error) {
        console.error(`Konnte Steuerpanel nicht in ${channel.id} posten: ${error}`);
    }
}

async function deleteTempChannel(channel) {
    db.prepare('DELETE FROM temp_channels WHERE channel_id = ?').run(channel.id);
    renameHistory.delete(channel.id);
    try {
        await channel.delete('Temporärer Sprachkanal ist leer');
    } catch (error) {
        // Wurde schon gelöscht, egal
    }
}

// Beim Start: Kanäle aufräumen, die leer geworden sind, während der Bot offline war
async function cleanupTempChannels(client) {
    const rows = db.prepare('SELECT * FROM temp_channels').all();

    for (const row of rows) {
        try {
            const channel = await client.channels.fetch(row.channel_id);
            if (channel.members.size === 0) await deleteTempChannel(channel);
        } catch (error) {
            // Kanal existiert nicht mehr
            db.prepare('DELETE FROM temp_channels WHERE channel_id = ?').run(row.channel_id);
        }
    }
}

// Alle Buttons, Formulare und Menüs mit "tempvoice_" im customId
async function handleTempVoiceInteraction(interaction) {
    const temp = getTempChannel(interaction.channelId);
    const channel = interaction.channel;

    if (!temp) {
        return interaction.reply({ content: '❌ Dieser Kanal ist kein temporärer Sprachkanal (mehr).', ephemeral: true });
    }

    // Übernehmen: nur erlaubt, wenn der Besitzer nicht mehr im Kanal ist
    if (interaction.customId === 'tempvoice_claim') {
        if (temp.owner_id === interaction.user.id) {
            return interaction.reply({ content: '✅ Das ist schon dein Kanal.', ephemeral: true });
        }
        if (!channel.members.has(interaction.user.id)) {
            return interaction.reply({ content: '❌ Du musst im Kanal sein, um ihn zu übernehmen.', ephemeral: true });
        }
        if (channel.members.has(temp.owner_id)) {
            return interaction.reply({ content: `❌ <@${temp.owner_id}> ist noch im Kanal und bleibt Besitzer.`, ephemeral: true });
        }

        db.prepare('UPDATE temp_channels SET owner_id = ? WHERE channel_id = ?').run(interaction.user.id, channel.id);
        return interaction.reply(buildControlPanel(interaction.user.id));
    }

    // Alles andere darf nur der Besitzer
    if (temp.owner_id !== interaction.user.id) {
        return interaction.reply({ content: `❌ Nur der Besitzer <@${temp.owner_id}> kann den Kanal steuern.`, ephemeral: true });
    }

    if (interaction.customId === 'tempvoice_rename') {
        const input = new TextInputBuilder()
            .setCustomId('name')
            .setLabel('Neuer Name')
            .setStyle(TextInputStyle.Short)
            .setValue(channel.name)
            .setMaxLength(100)
            .setRequired(true);

        const modal = new ModalBuilder()
            .setCustomId('tempvoice_rename_modal')
            .setTitle('Kanal umbenennen')
            .addComponents(new ActionRowBuilder().addComponents(input));

        return interaction.showModal(modal);
    }

    if (interaction.customId === 'tempvoice_rename_modal') {
        const now = Date.now();
        const history = (renameHistory.get(channel.id) || []).filter(t => now - t < RENAME_WINDOW);

        if (history.length >= RENAME_LIMIT) {
            const waitMinutes = Math.ceil((history[0] + RENAME_WINDOW - now) / 60000);
            return interaction.reply({
                content: `⏳ Discord erlaubt nur ${RENAME_LIMIT} Umbenennungen alle 10 Minuten. Versuch es in ${waitMinutes} Min. nochmal.`,
                ephemeral: true,
            });
        }

        const name = interaction.fields.getTextInputValue('name').trim();
        await interaction.deferReply({ ephemeral: true });

        await channel.setName(name);
        history.push(now);
        renameHistory.set(channel.id, history);

        return interaction.editReply({ content: `✅ Kanal heißt jetzt **${name}**.` });
    }

    if (interaction.customId === 'tempvoice_limit') {
        const input = new TextInputBuilder()
            .setCustomId('limit')
            .setLabel('Maximale Personenzahl (0 = unbegrenzt)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(channel.userLimit))
            .setMaxLength(2)
            .setRequired(true);

        const modal = new ModalBuilder()
            .setCustomId('tempvoice_limit_modal')
            .setTitle('Personenlimit festlegen')
            .addComponents(new ActionRowBuilder().addComponents(input));

        return interaction.showModal(modal);
    }

    if (interaction.customId === 'tempvoice_limit_modal') {
        const limit = parseInt(interaction.fields.getTextInputValue('limit'), 10);

        if (Number.isNaN(limit) || limit < 0 || limit > 99) {
            return interaction.reply({ content: '❌ Bitte eine Zahl zwischen 0 und 99 eingeben.', ephemeral: true });
        }

        await channel.setUserLimit(limit);
        return interaction.reply({
            content: limit === 0 ? '✅ Limit entfernt, jeder kann beitreten.' : `✅ Limit auf **${limit}** Personen gesetzt.`,
            ephemeral: true,
        });
    }

    if (interaction.customId === 'tempvoice_kick') {
        const others = channel.members.filter(m => m.id !== temp.owner_id && !m.user.bot);

        if (others.size === 0) {
            return interaction.reply({ content: '❌ Außer dir ist niemand im Kanal.', ephemeral: true });
        }

        const select = new StringSelectMenuBuilder()
            .setCustomId('tempvoice_kick_select')
            .setPlaceholder('Wen möchtest du entfernen?')
            .addOptions(others.first(25).map(m => ({ label: m.displayName.slice(0, 100), value: m.id })));

        return interaction.reply({ components: [new ActionRowBuilder().addComponents(select)], ephemeral: true });
    }

    if (interaction.customId === 'tempvoice_kick_select') {
        const target = channel.members.get(interaction.values[0]);

        // Beitritt sperren, damit die Person nicht direkt zurückkommt
        await channel.permissionOverwrites.edit(interaction.values[0], { Connect: false });
        if (target) await target.voice.disconnect('Vom Kanal-Besitzer entfernt');

        return interaction.update({
            content: `👢 <@${interaction.values[0]}> wurde entfernt und kann nicht wieder beitreten.`,
            components: [],
        });
    }
}

module.exports = { createTempChannel, deleteTempChannel, cleanupTempChannels, getTempChannel, handleTempVoiceInteraction };
