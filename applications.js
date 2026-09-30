const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    PermissionFlagsBits,
} = require('discord.js');
const db = require('./database.js');
const { sendWelcomeMessage } = require('./welcomeEmbed.js');

// Discord erlaubt max. 5 Felder pro Formular und 45 Zeichen pro Feld-Überschrift
const DEFAULT_QUESTIONS = [
    'Wie alt bist du?',
    'Wie bist du auf uns aufmerksam geworden?',
    'Wie lange spielst du schon The Isle?',
    'Welche Dinos spielst du am liebsten?',
    'Warum möchtest du Teil der Community werden?',
];

const STATUS_COLORS = { open: '#E67E22', accepted: '#43B581', rejected: '#ED4245', left: '#747F8D' };

function getConfig(guildId) {
    return db.prepare('SELECT * FROM application_config WHERE guild_id = ?').get(guildId);
}

// Eine Zeile kann auch nur eigene Fragen enthalten, aktiv ist das System erst mit Abstimmungskanal
function isActive(config) {
    return Boolean(config?.review_channel_id);
}

function getQuestions(config) {
    try {
        const questions = JSON.parse(config?.questions);
        if (Array.isArray(questions) && questions.length > 0) return questions;
    } catch (error) {
        // Keine eigenen Fragen hinterlegt
    }
    return DEFAULT_QUESTIONS;
}

function getApplication(id) {
    return db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
}

function countVotes(applicationId) {
    const rows = db.prepare('SELECT vote, COUNT(*) AS n FROM application_votes WHERE application_id = ? GROUP BY vote').all(applicationId);
    return {
        up: rows.find(r => r.vote === 1)?.n ?? 0,
        down: rows.find(r => r.vote === -1)?.n ?? 0,
    };
}

function isAdmin(interaction) {
    return interaction.memberPermissions.has(PermissionFlagsBits.Administrator);
}

// Abstimmen darf, wer den niedrigsten Clan-Rang oder einen höheren Rang hat
function canVote(interaction, config) {
    if (isAdmin(interaction)) return true;
    const minRole = interaction.guild.roles.cache.get(config?.voter_role_id);
    if (!minRole) return false;
    return interaction.member.roles.highest.position >= minRole.position;
}

function buildPanel(guild) {
    const embed = new EmbedBuilder()
        .setColor('#8B0000')
        .setAuthor({ name: guild.name, iconURL: guild.iconURL() ?? undefined })
        .setTitle('📝 Bewerbung')
        .setDescription(
            'Schön, dass du hier bist! Bei uns entscheidet die **Community gemeinsam**, wer neu dazukommt. ' +
            'Bewirb dich mit wenigen Klicks und stell dich kurz vor.'
        )
        .addFields(
            {
                name: '📋 So läuft es ab',
                value:
                    '**1.** Klicke auf **Jetzt bewerben** und beantworte die Fragen.\n' +
                    '**2.** Unsere Mitglieder sehen sich deine Bewerbung an und stimmen ab.\n' +
                    '**3.** Du erhältst die Entscheidung per Direktnachricht.',
            },
            {
                name: '💡 Tipp',
                value:
                    'Nimm dir kurz Zeit für deine Antworten. Je mehr wir über dich erfahren, desto besser.\n' +
                    'Erlaube Direktnachrichten von Servermitgliedern, damit dich unsere Antwort erreicht.',
            },
        );

    if (guild.iconURL()) embed.setThumbnail(guild.iconURL({ size: 256 }));

    const button = new ButtonBuilder()
        .setCustomId('apply_start')
        .setLabel('Jetzt bewerben')
        .setEmoji('📝')
        .setStyle(ButtonStyle.Primary);

    return { embeds: [embed], components: [new ActionRowBuilder().addComponents(button)] };
}

async function buildReviewMessage(client, application) {
    const user = await client.users.fetch(application.user_id).catch(() => null);
    const answers = JSON.parse(application.answers);
    const votes = countVotes(application.id);

    const embed = new EmbedBuilder()
        .setColor(STATUS_COLORS[application.status])
        .setAuthor({ name: user?.username ?? 'Unbekannt', iconURL: user?.displayAvatarURL() ?? undefined })
        .setTitle(`📝 Bewerbung #${application.id}`)
        .setDescription(
            `**Bewerber:** <@${application.user_id}>\n` +
            (user ? `**Discord-Account erstellt:** <t:${Math.floor(user.createdTimestamp / 1000)}:R>\n` : '') +
            `**Server beigetreten:** <t:${Math.floor(application.joined_at / 1000)}:R>`
        )
        .addFields(answers.map(a => ({ name: a.question, value: a.answer || '*Keine Angabe*' })))
        .addFields({ name: '📊 Abstimmung', value: `👍 **${votes.up}** dafür  •  👎 **${votes.down}** dagegen` })
        .setFooter({ text: 'Eingereicht' })
        .setTimestamp(application.created_at);

    if (user) embed.setThumbnail(user.displayAvatarURL({ size: 256 }));

    if (application.status === 'accepted') {
        embed.addFields({ name: '✅ Angenommen', value: `von <@${application.decided_by}> <t:${Math.floor(application.decided_at / 1000)}:R>` });
    } else if (application.status === 'rejected') {
        embed.addFields({
            name: '❌ Abgelehnt',
            value: `von <@${application.decided_by}> <t:${Math.floor(application.decided_at / 1000)}:R>` +
                (application.reason ? `\n**Grund:** ${application.reason}` : ''),
        });
    } else if (application.status === 'left') {
        embed.addFields({ name: '🚪 Erledigt', value: 'Der Bewerber hat den Server verlassen.' });
    }

    if (application.status !== 'open') return { embeds: [embed], components: [] };

    const voteRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`apply_up_${application.id}`).setLabel('Dafür').setEmoji('👍').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`apply_down_${application.id}`).setLabel('Dagegen').setEmoji('👎').setStyle(ButtonStyle.Secondary),
    );
    const adminRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`apply_accept_${application.id}`).setLabel('Annehmen').setEmoji('✅').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`apply_reject_${application.id}`).setLabel('Ablehnen').setEmoji('❌').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`apply_votes_${application.id}`).setLabel('Stimmen ansehen').setEmoji('👁️').setStyle(ButtonStyle.Secondary),
    );

    return { embeds: [embed], components: [voteRow, adminRow] };
}

async function sendDm(user, embed) {
    try {
        await user.send({ embeds: [embed] });
        return true;
    } catch (error) {
        // DMs deaktiviert
        return false;
    }
}

// "Jetzt bewerben" geklickt
async function handleStart(interaction) {
    const config = getConfig(interaction.guild.id);
    if (!isActive(config)) {
        return interaction.reply({ content: '❌ Bewerbungen sind auf diesem Server aktuell geschlossen.', ephemeral: true });
    }

    const serverConfig = db.prepare('SELECT auto_role_id FROM server_config WHERE guild_id = ?').get(interaction.guild.id);
    if (serverConfig?.auto_role_id && interaction.member.roles.cache.has(serverConfig.auto_role_id)) {
        return interaction.reply({ content: '✅ Du bist bereits freigeschaltet und musst dich nicht bewerben.', ephemeral: true });
    }

    const open = db.prepare("SELECT id FROM applications WHERE guild_id = ? AND user_id = ? AND status = 'open'").get(interaction.guild.id, interaction.user.id);
    if (open) {
        return interaction.reply({ content: '⏳ Deine Bewerbung wird bereits geprüft. Du erhältst die Entscheidung per Direktnachricht.', ephemeral: true });
    }

    const modal = new ModalBuilder().setCustomId('apply_submit').setTitle('Bewerbung');
    getQuestions(config).forEach((question, i) => {
        modal.addComponents(new ActionRowBuilder().addComponents(
            new TextInputBuilder()
                .setCustomId(`q${i}`)
                .setLabel(question)
                .setStyle(TextInputStyle.Paragraph)
                .setMaxLength(700) // 5 x 700 + Rest bleibt unter Discords 6000-Zeichen-Limit pro Nachricht
                .setRequired(true),
        ));
    });

    return interaction.showModal(modal);
}

// Formular abgeschickt
async function handleSubmit(interaction) {
    const config = getConfig(interaction.guild.id);
    if (!isActive(config)) {
        return interaction.reply({ content: '❌ Bewerbungen sind auf diesem Server aktuell geschlossen.', ephemeral: true });
    }

    // Doppeltes Abschicken abfangen
    const open = db.prepare("SELECT id FROM applications WHERE guild_id = ? AND user_id = ? AND status = 'open'").get(interaction.guild.id, interaction.user.id);
    if (open) {
        return interaction.reply({ content: '⏳ Deine Bewerbung wird bereits geprüft.', ephemeral: true });
    }

    const answers = getQuestions(config).map((question, i) => ({
        question,
        answer: interaction.fields.getTextInputValue(`q${i}`).trim(),
    }));

    const result = db.prepare(`
        INSERT INTO applications (guild_id, user_id, answers, status, created_at, joined_at)
        VALUES (?, ?, ?, 'open', ?, ?)
    `).run(interaction.guild.id, interaction.user.id, JSON.stringify(answers), Date.now(), interaction.member.joinedTimestamp);

    const application = getApplication(result.lastInsertRowid);
    const reviewChannel = await interaction.guild.channels.fetch(config.review_channel_id).catch(() => null);

    if (!reviewChannel) {
        db.prepare('DELETE FROM applications WHERE id = ?').run(application.id);
        return interaction.reply({ content: '❌ Deine Bewerbung konnte nicht zugestellt werden. Bitte melde dich beim Team.', ephemeral: true });
    }

    const ping = config.ping_role_id ? `<@&${config.ping_role_id}> ` : '';
    const message = await reviewChannel.send({
        content: `${ping}Neue Bewerbung von <@${interaction.user.id}>, stimmt ab! 🗳️`,
        allowedMentions: { roles: config.ping_role_id ? [config.ping_role_id] : [] },
        ...(await buildReviewMessage(interaction.client, application)),
    });

    db.prepare('UPDATE applications SET review_channel_id = ?, review_message_id = ? WHERE id = ?')
        .run(reviewChannel.id, message.id, application.id);

    await interaction.reply({
        content: '✅ Deine Bewerbung ist eingegangen! Unsere Mitglieder stimmen jetzt ab. Du erhältst die Entscheidung per Direktnachricht.',
        ephemeral: true,
    });

    await sendDm(interaction.user, new EmbedBuilder()
        .setColor('#8B0000')
        .setTitle(`📝 Bewerbung bei ${interaction.guild.name} eingegangen`)
        .setDescription('Danke für deine Bewerbung! Unsere Community sieht sie sich jetzt an. Sobald eine Entscheidung gefallen ist, melden wir uns hier bei dir.'));
}

// 👍 / 👎 geklickt
async function handleVote(interaction, application, vote) {
    const config = getConfig(interaction.guild.id);

    if (!canVote(interaction, config)) {
        return interaction.reply({ content: '❌ Nur Clan-Mitglieder dürfen abstimmen.', ephemeral: true });
    }
    if (application.user_id === interaction.user.id) {
        return interaction.reply({ content: '❌ Du kannst nicht über deine eigene Bewerbung abstimmen.', ephemeral: true });
    }

    const existing = db.prepare('SELECT vote FROM application_votes WHERE application_id = ? AND user_id = ?').get(application.id, interaction.user.id);
    let feedback;

    // Gleiche Stimme nochmal = zurückziehen, andere Stimme = ändern
    if (existing?.vote === vote) {
        db.prepare('DELETE FROM application_votes WHERE application_id = ? AND user_id = ?').run(application.id, interaction.user.id);
        feedback = '↩️ Deine Stimme wurde zurückgezogen.';
    } else {
        db.prepare('INSERT OR REPLACE INTO application_votes (application_id, user_id, vote) VALUES (?, ?, ?)')
            .run(application.id, interaction.user.id, vote);
        feedback = vote === 1 ? '👍 Du hast **dafür** gestimmt.' : '👎 Du hast **dagegen** gestimmt.';
    }

    await interaction.update(await buildReviewMessage(interaction.client, application));
    return interaction.followUp({ content: `${feedback} Klicke nochmal, um sie zurückzuziehen.`, ephemeral: true });
}

async function handleShowVotes(interaction, application) {
    const rows = db.prepare('SELECT user_id, vote FROM application_votes WHERE application_id = ?').all(application.id);
    const up = rows.filter(r => r.vote === 1).map(r => `<@${r.user_id}>`);
    const down = rows.filter(r => r.vote === -1).map(r => `<@${r.user_id}>`);

    return interaction.reply({
        content:
            `**Stimmen zu Bewerbung #${application.id}**\n\n` +
            `👍 **Dafür (${up.length}):** ${up.join(', ') || '–'}\n` +
            `👎 **Dagegen (${down.length}):** ${down.join(', ') || '–'}`,
        allowedMentions: { parse: [] },
        ephemeral: true,
    });
}

// Bewerber nicht mehr auf dem Server: Bewerbung schließen
async function markLeft(interaction, application) {
    db.prepare("UPDATE applications SET status = 'left' WHERE id = ?").run(application.id);
    await interaction.update(await buildReviewMessage(interaction.client, getApplication(application.id)));
    return interaction.followUp({ content: '🚪 Der Bewerber ist nicht mehr auf dem Server, die Bewerbung wurde geschlossen.', ephemeral: true });
}

async function handleAccept(interaction, application) {
    const serverConfig = db.prepare('SELECT auto_role_id FROM server_config WHERE guild_id = ?').get(interaction.guild.id);
    if (!serverConfig?.auto_role_id) {
        return interaction.reply({ content: '❌ Es ist keine Rolle für neue Mitglieder eingerichtet. Nutze zuerst `/setup-autorole`.', ephemeral: true });
    }

    const member = await interaction.guild.members.fetch(application.user_id).catch(() => null);
    if (!member) return markLeft(interaction, application);

    await member.roles.add(serverConfig.auto_role_id);

    db.prepare("UPDATE applications SET status = 'accepted', decided_by = ?, decided_at = ? WHERE id = ?")
        .run(interaction.user.id, Date.now(), application.id);

    await interaction.update(await buildReviewMessage(interaction.client, getApplication(application.id)));

    const rules = db.prepare('SELECT rules_channel_id FROM server_config WHERE guild_id = ?').get(interaction.guild.id);
    await sendDm(member.user, new EmbedBuilder()
        .setColor('#43B581')
        .setTitle(`🎉 Willkommen bei ${interaction.guild.name}!`)
        .setDescription(
            'Deine Bewerbung wurde **angenommen**. Schön, dass du dabei bist!\n\n' +
            (rules?.rules_channel_id
                ? `Lies dir jetzt die Regeln in <#${rules.rules_channel_id}> durch und bestätige sie, um alle Bereiche freizuschalten.`
                : 'Lies dir jetzt die Regeln durch und bestätige sie, um alle Bereiche freizuschalten.')
        ));

    await sendWelcomeMessage(member);
}

// "Ablehnen" geklickt: erst nach einer Begründung fragen
async function handleRejectButton(interaction, application) {
    const modal = new ModalBuilder()
        .setCustomId(`apply_rejectreason_${application.id}`)
        .setTitle(`Bewerbung #${application.id} ablehnen`)
        .addComponents(new ActionRowBuilder().addComponents(
            new TextInputBuilder()
                .setCustomId('reason')
                .setLabel('Begründung (bekommt der Bewerber per DM)')
                .setStyle(TextInputStyle.Paragraph)
                .setMaxLength(500)
                .setRequired(false),
        ));

    return interaction.showModal(modal);
}

async function handleReject(interaction, application) {
    const config = getConfig(interaction.guild.id);
    const reason = interaction.fields.getTextInputValue('reason').trim() || null;
    const member = await interaction.guild.members.fetch(application.user_id).catch(() => null);
    if (!member) return markLeft(interaction, application);

    db.prepare("UPDATE applications SET status = 'rejected', decided_by = ?, decided_at = ?, reason = ? WHERE id = ?")
        .run(interaction.user.id, Date.now(), reason, application.id);

    await interaction.update(await buildReviewMessage(interaction.client, getApplication(application.id)));

    // DM vor dem Kick, danach teilen wir keinen Server mehr
    await sendDm(member.user, new EmbedBuilder()
        .setColor('#ED4245')
        .setTitle(`Deine Bewerbung bei ${interaction.guild.name}`)
        .setDescription(
            'Leider wurde deine Bewerbung **abgelehnt**.' +
            (reason ? `\n\n**Begründung:** ${reason}` : '') +
            '\n\nWir wünschen dir trotzdem viel Spaß beim Spielen!'
        ));

    if (config?.kick_on_reject) {
        try {
            await member.kick(`Bewerbung #${application.id} abgelehnt`);
        } catch (error) {
            await interaction.followUp({ content: '⚠️ Der Bewerber konnte nicht gekickt werden. Hat der Bot das Recht "Mitglieder kicken"?', ephemeral: true });
        }
    }
}

// Formular von /setup-bewerbung-fragen abgeschickt
async function handleQuestions(interaction) {
    const questions = [0, 1, 2, 3, 4]
        .map(i => interaction.fields.getTextInputValue(`q${i}`).trim())
        .filter(Boolean);

    if (questions.length === 0) {
        return interaction.reply({ content: '❌ Du brauchst mindestens eine Frage.', ephemeral: true });
    }

    db.prepare(`
        INSERT INTO application_config (guild_id, questions) VALUES (?, ?)
        ON CONFLICT(guild_id) DO UPDATE SET questions = excluded.questions
    `).run(interaction.guild.id, JSON.stringify(questions));

    return interaction.reply({
        content: `✅ ${questions.length} Fragen gespeichert:\n${questions.map((q, i) => `**${i + 1}.** ${q}`).join('\n')}`,
        ephemeral: true,
    });
}

// Alle Buttons und Formulare mit "apply_" im customId
async function handleApplicationInteraction(interaction) {
    const id = interaction.customId;

    if (id === 'apply_start') return handleStart(interaction);
    if (id === 'apply_submit') return handleSubmit(interaction);

    if (id === 'apply_questions') {
        if (!isAdmin(interaction)) return interaction.reply({ content: '❌ Nur Admins.', ephemeral: true });
        return handleQuestions(interaction);
    }

    // Ab hier geht es um eine bestimmte Bewerbung: apply_<aktion>_<id>
    const [, action, applicationId] = id.split('_');
    const application = getApplication(applicationId);

    if (!application || application.guild_id !== interaction.guild.id) {
        return interaction.reply({ content: '❌ Diese Bewerbung wurde nicht gefunden.', ephemeral: true });
    }

    if (action === 'votes') {
        if (!isAdmin(interaction)) return interaction.reply({ content: '❌ Nur Admins können sehen, wer wie abgestimmt hat.', ephemeral: true });
        return handleShowVotes(interaction, application);
    }

    if (application.status !== 'open') {
        return interaction.reply({ content: '❌ Über diese Bewerbung wurde bereits entschieden.', ephemeral: true });
    }

    if (action === 'up') return handleVote(interaction, application, 1);
    if (action === 'down') return handleVote(interaction, application, -1);

    // Annehmen und Ablehnen dürfen nur Admins
    if (!isAdmin(interaction)) {
        return interaction.reply({ content: '❌ Nur Admins können final entscheiden. Stimm gerne mit 👍 / 👎 ab!', ephemeral: true });
    }

    if (action === 'accept') return handleAccept(interaction, application);
    if (action === 'reject') return handleRejectButton(interaction, application);
    if (action === 'rejectreason') return handleReject(interaction, application);
}

module.exports = { DEFAULT_QUESTIONS, getConfig, isActive, getQuestions, buildPanel, handleApplicationInteraction };
