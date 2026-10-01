const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    LabelBuilder,
    TextInputBuilder,
    TextInputStyle,
    UserSelectMenuBuilder,
} = require('discord.js');
const db = require('./database.js');

const COLOR = '#8B0000';

function getConfig(guildId) {
    return db.prepare('SELECT * FROM partner_config WHERE guild_id = ?').get(guildId);
}

function getPartners(guildId) {
    return db.prepare('SELECT * FROM partners WHERE guild_id = ? ORDER BY id').all(guildId);
}

// Holt die aktuellen Infos zur Einladung. null, wenn sie ungültig oder abgelaufen ist.
async function fetchInvite(client, url) {
    const invite = await client.fetchInvite(url).catch(() => null);
    return invite?.guild ? invite : null;
}

function buildPartnerCard(partner, invite) {
    const embed = new EmbedBuilder()
        .setColor(COLOR)
        .setTitle(`🤝 ${invite?.guild.name ?? partner.name}`)
        .setDescription(partner.description)
        .addFields({ name: '👑 Owner', value: `<@${partner.owner_id}>`, inline: true });

    const icon = invite?.guild.iconURL({ size: 256 }) ?? partner.icon_url;
    if (icon) embed.setThumbnail(icon);

    if (invite) {
        embed.setURL(invite.url);
        if (invite.memberCount) {
            embed.addFields({ name: '👥 Mitglieder', value: invite.memberCount.toLocaleString('de-DE'), inline: true });
        }
        const banner = invite.guild.bannerURL({ size: 1024 });
        if (banner) embed.setImage(banner);
    } else {
        embed.addFields({ name: '⚠️ Einladung', value: 'Der Einladungslink funktioniert nicht mehr.', inline: true });
    }

    const components = invite
        ? [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setLabel('Server beitreten').setStyle(ButtonStyle.Link).setURL(invite.url),
        )]
        : [];

    return { embeds: [embed], components, allowedMentions: { parse: [] } };
}

async function getPartnerChannel(guild) {
    const config = getConfig(guild.id);
    return config && await guild.channels.fetch(config.channel_id).catch(() => null);
}

// Infokarte posten oder, falls es sie schon gibt, aktualisieren
async function postPartnerCard(guild, partner) {
    const channel = await getPartnerChannel(guild);
    if (!channel) return null;

    const invite = await fetchInvite(guild.client, partner.invite_url);
    const card = buildPartnerCard(partner, invite);

    const existing = partner.message_id && await channel.messages.fetch(partner.message_id).catch(() => null);
    if (existing) return existing.edit(card);

    const message = await channel.send(card);
    db.prepare('UPDATE partners SET message_id = ? WHERE id = ?').run(message.id, partner.id);
    return message;
}

// Gibt dem Owner die Partner-Rolle. false, wenn er nicht auf dem Server ist.
async function giveOwnerRole(guild, ownerId) {
    const config = getConfig(guild.id);
    const member = await guild.members.fetch(ownerId).catch(() => null);
    if (!config || !member) return false;
    await member.roles.add(config.role_id);
    return true;
}

// Partner-Rolle nur entfernen, wenn die Person keinen weiteren Partner-Discord besitzt
async function removeOwnerRole(guild, ownerId) {
    const config = getConfig(guild.id);
    const stillPartner = db.prepare('SELECT 1 FROM partners WHERE guild_id = ? AND owner_id = ?').get(guild.id, ownerId);
    if (!config || stillPartner) return;

    const member = await guild.members.fetch(ownerId).catch(() => null);
    await member?.roles.remove(config.role_id).catch(() => null);
}

// Alle Karten aktualisieren und fehlende Rollen nachtragen (z. B. für Owner, die erst später beigetreten sind)
async function syncPartners(guild) {
    for (const partner of getPartners(guild.id)) {
        await postPartnerCard(guild, partner);
        await giveOwnerRole(guild, partner.owner_id);
    }
}

function buildAddModal() {
    return new ModalBuilder()
        .setCustomId('partner_add_modal')
        .setTitle('Partner hinzufügen')
        .addLabelComponents(
            new LabelBuilder()
                .setLabel('Einladungslink')
                .setDescription('Bitte einen Link, der nie abläuft.')
                .setTextInputComponent(
                    new TextInputBuilder()
                        .setCustomId('partner_invite')
                        .setStyle(TextInputStyle.Short)
                        .setPlaceholder('https://discord.gg/...')
                        .setMaxLength(100)
                        .setRequired(true),
                ),
            new LabelBuilder()
                .setLabel('Owner des Partner-Discords')
                .setDescription('Bekommt die Partner-Rolle.')
                .setUserSelectMenuComponent(
                    new UserSelectMenuBuilder()
                        .setCustomId('partner_owner')
                        .setMinValues(1)
                        .setMaxValues(1),
                ),
            new LabelBuilder()
                .setLabel('Beschreibung')
                .setDescription('Worum geht es auf dem Server?')
                .setTextInputComponent(
                    new TextInputBuilder()
                        .setCustomId('partner_description')
                        .setStyle(TextInputStyle.Paragraph)
                        .setMaxLength(1000)
                        .setRequired(true),
                ),
        );
}

async function handlePartnerSubmit(interaction) {
    const guild = interaction.guild;
    const inviteUrl = interaction.fields.getTextInputValue('partner_invite').trim();
    const owner = interaction.fields.getSelectedUsers('partner_owner', true).first();
    const description = interaction.fields.getTextInputValue('partner_description').trim();

    await interaction.deferReply({ ephemeral: true });

    const invite = await fetchInvite(interaction.client, inviteUrl);
    if (!invite) {
        return interaction.editReply({ content: '❌ Dieser Einladungslink funktioniert nicht. Ist er richtig kopiert?' });
    }
    if (invite.expiresTimestamp) {
        return interaction.editReply({
            content: '❌ Dieser Link läuft ab. Erstelle im Partner-Discord eine Einladung mit **Läuft ab nach: Nie** und versuch es nochmal.',
        });
    }
    if (invite.guild.id === guild.id) {
        return interaction.editReply({ content: '❌ Das ist ein Link zu diesem Server.' });
    }
    if (db.prepare('SELECT 1 FROM partners WHERE guild_id = ? AND partner_guild_id = ?').get(guild.id, invite.guild.id)) {
        return interaction.editReply({ content: `❌ **${invite.guild.name}** ist schon Partner.` });
    }

    const result = db.prepare(`
        INSERT INTO partners (guild_id, partner_guild_id, name, description, invite_url, owner_id, icon_url, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(guild.id, invite.guild.id, invite.guild.name, description, invite.url, owner.id, invite.guild.iconURL({ size: 256 }), Date.now());
    const partner = db.prepare('SELECT * FROM partners WHERE id = ?').get(result.lastInsertRowid);

    const card = await postPartnerCard(guild, partner);
    const gotRole = await giveOwnerRole(guild, owner.id);

    const lines = [`✅ **${invite.guild.name}** ist jetzt Partner.`];
    if (card) lines.push(`• Infokarte: ${card.url}`);
    lines.push(gotRole
        ? `• ${owner} hat die Partner-Rolle bekommen`
        : `• ${owner} ist noch nicht auf diesem Server und bekommt die Partner-Rolle automatisch beim Beitreten.`);
    return interaction.editReply({ content: lines.join('\n') });
}

async function handlePartnerInteraction(interaction) {
    if (interaction.isModalSubmit() && interaction.customId === 'partner_add_modal') {
        return handlePartnerSubmit(interaction);
    }
}

module.exports = {
    buildAddModal,
    getConfig,
    getPartners,
    giveOwnerRole,
    handlePartnerInteraction,
    removeOwnerRole,
    syncPartners,
};
