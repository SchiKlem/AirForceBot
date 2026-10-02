const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    LabelBuilder,
    TextInputBuilder,
    TextInputStyle,
    PermissionFlagsBits,
} = require('discord.js');

const COLORS = {
    rot: '#8B0000',
    orange: '#E67E22',
    gold: '#F1C40F',
    gruen: '#2ECC71',
    blau: '#3498DB',
    lila: '#9B59B6',
};

// Entwürfe leben nur im Speicher, bis gesendet oder abgebrochen wird (bei Neustart sind sie weg)
const drafts = new Map();
const DRAFT_TTL = 60 * 60 * 1000;

function createDraft(id, fields) {
    for (const [key, draft] of drafts) {
        if (Date.now() - draft.createdAt > DRAFT_TTL) drafts.delete(key);
    }
    drafts.set(id, { ...fields, createdAt: Date.now() });
}

// Sucht den Ankündigungskanal am Namen, z. B. "📢・ankündigungen"
function findAnnouncementChannel(guild) {
    return guild.channels.cache.find(channel =>
        channel.isTextBased() && /ankündigung|ankuendigung|announcement/i.test(channel.name));
}

function pingLabel(draft) {
    if (draft.roleId) return `<@&${draft.roleId}> (unsichtbar)`;
    if (draft.ping === 'none') return 'keiner';
    return `@${draft.ping} (unsichtbar)`;
}

function buildPing(draft) {
    if (draft.roleId) {
        return { content: `<@&${draft.roleId}>`, allowedMentions: { roles: [draft.roleId] } };
    }
    if (draft.ping === 'none') return { allowedMentions: { parse: [] } };
    return { content: `@${draft.ping}`, allowedMentions: { parse: ['everyone'] } };
}

function buildEmbed(guild, member, draft, imageUrl) {
    const embed = new EmbedBuilder()
        .setColor(COLORS[draft.color] ?? COLORS.rot)
        .setAuthor({ name: `📢 ${guild.name} • Ankündigung`, iconURL: guild.iconURL() ?? undefined })
        .setTitle(draft.title)
        .setDescription(draft.text)
        .setFooter({ text: draft.footer || `Gepostet von ${member.displayName}`, iconURL: member.displayAvatarURL() })
        .setTimestamp();

    if (imageUrl) embed.setImage(imageUrl);
    return embed;
}

function buildPreview(interaction, id) {
    const draft = drafts.get(id);
    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`announce_send_${id}`)
            .setLabel('Senden')
            .setEmoji('📢')
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(`announce_edit_${id}`)
            .setLabel('Bearbeiten')
            .setEmoji('✏️')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`announce_cancel_${id}`)
            .setLabel('Abbrechen')
            .setStyle(ButtonStyle.Danger),
    );

    return {
        content: `👀 **Vorschau** für <#${draft.channelId}> • Ping: ${pingLabel(draft)}`,
        embeds: [buildEmbed(interaction.guild, interaction.member, draft, draft.image?.url)],
        components: [row],
        allowedMentions: { parse: [] },
    };
}

function buildModal(id, draft = {}) {
    const title = new TextInputBuilder()
        .setCustomId('announce_title')
        .setStyle(TextInputStyle.Short)
        .setMaxLength(256)
        .setRequired(true);
    const text = new TextInputBuilder()
        .setCustomId('announce_text')
        .setStyle(TextInputStyle.Paragraph)
        .setMaxLength(4000)
        .setRequired(true);
    const footer = new TextInputBuilder()
        .setCustomId('announce_footer')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Standard: Gepostet von <dein Name>')
        .setMaxLength(200)
        .setRequired(false);

    if (draft.title) title.setValue(draft.title);
    if (draft.text) text.setValue(draft.text);
    if (draft.footer) footer.setValue(draft.footer);

    return new ModalBuilder()
        .setCustomId(`announce_modal_${id}`)
        .setTitle('Ankündigung schreiben')
        .addLabelComponents(
            new LabelBuilder().setLabel('Titel').setTextInputComponent(title),
            new LabelBuilder()
                .setLabel('Text')
                .setDescription('Discord-Formatierung geht: **fett**, *kursiv*, # Überschrift, - Liste, Links')
                .setTextInputComponent(text),
            new LabelBuilder().setLabel('Fußzeile (optional)').setTextInputComponent(footer),
        );
}

// Prüft, ob der Bot im Zielkanal alles darf. Gibt eine Fehlermeldung zurück oder null
function checkBotPermissions(channel, draft) {
    const perms = channel.permissionsFor(channel.guild.members.me);
    const needed = [
        [PermissionFlagsBits.ViewChannel, 'Kanal sehen'],
        [PermissionFlagsBits.SendMessages, 'Nachrichten senden'],
        [PermissionFlagsBits.EmbedLinks, 'Links einbetten'],
    ];
    if (draft.image) needed.push([PermissionFlagsBits.AttachFiles, 'Dateien anhängen']);

    const role = draft.roleId && channel.guild.roles.cache.get(draft.roleId);
    const needsMentionEveryone = draft.roleId ? !role?.mentionable : draft.ping !== 'none';
    if (needsMentionEveryone) needed.push([PermissionFlagsBits.MentionEveryone, '@everyone, @here und alle Rollen erwähnen']);

    const missing = needed.filter(([flag]) => !perms?.has(flag)).map(([, name]) => `"${name}"`);
    return missing.length ? `❌ Dem Bot fehlen in ${channel} diese Rechte: ${missing.join(', ')}` : null;
}

async function sendAnnouncement(interaction, draft) {
    const channel = await interaction.guild.channels.fetch(draft.channelId).catch(() => null);
    if (!channel) return { error: '❌ Der Ankündigungskanal existiert nicht mehr.' };

    const permissionError = checkBotPermissions(channel, draft);
    if (permissionError) return { error: permissionError };

    // Bild neu hochladen, weil der Link aus dem Befehl nach einiger Zeit abläuft
    const files = [];
    let imageUrl = null;
    if (draft.image) {
        const extension = draft.image.name.split('.').pop();
        const name = `ankuendigung.${extension}`;
        files.push({ attachment: draft.image.url, name });
        imageUrl = `attachment://${name}`;
    }

    const message = await channel.send({
        ...buildPing(draft),
        embeds: [buildEmbed(interaction.guild, interaction.member, draft, imageUrl)],
        files,
    });

    // Der Ping ist beim Senden schon rausgegangen, danach wird der Ping-Text entfernt und nur das Embed bleibt sichtbar
    if (message.content) await message.edit({ content: '' }).catch(() => null);
    return { message };
}

async function handleAnnouncementInteraction(interaction) {
    const [, action, id] = interaction.customId.split('_');
    const draft = drafts.get(id);

    if (!draft) {
        const content = '❌ Dieser Entwurf ist abgelaufen. Starte einfach neu mit `/ankuendigung`.';
        return interaction.isModalSubmit() && !interaction.isFromMessage()
            ? interaction.reply({ content, ephemeral: true })
            : interaction.update({ content, embeds: [], components: [] });
    }

    // Formular abgeschickt (neu oder nach "Bearbeiten")
    if (interaction.isModalSubmit() && action === 'modal') {
        draft.title = interaction.fields.getTextInputValue('announce_title').trim();
        draft.text = interaction.fields.getTextInputValue('announce_text').trim();
        draft.footer = interaction.fields.getTextInputValue('announce_footer').trim() || null;

        return interaction.isFromMessage()
            ? interaction.update(buildPreview(interaction, id))
            : interaction.reply({ ...buildPreview(interaction, id), ephemeral: true });
    }

    if (action === 'edit') {
        return interaction.showModal(buildModal(id, draft));
    }

    if (action === 'cancel') {
        drafts.delete(id);
        return interaction.update({ content: '🗑️ Ankündigung verworfen.', embeds: [], components: [] });
    }

    if (action === 'send') {
        await interaction.deferUpdate();
        const { message, error } = await sendAnnouncement(interaction, draft);
        if (error) return interaction.followUp({ content: error, ephemeral: true });

        drafts.delete(id);
        const link = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setLabel('Zur Ankündigung').setStyle(ButtonStyle.Link).setURL(message.url),
        );
        return interaction.editReply({ content: `✅ Ankündigung in ${message.channel} gesendet!`, embeds: [], components: [link] });
    }
}

module.exports = { COLORS, buildModal, createDraft, findAnnouncementChannel, handleAnnouncementInteraction };
