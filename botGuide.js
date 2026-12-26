const { EmbedBuilder } = require('discord.js');
const db = require('./database.js');

const COLOR = '#8B0000';

// Baut den Guide für einen Server. Abschnitte erscheinen nur, wenn die Funktion dort eingerichtet ist.
// Achtung: Alle Embeds einer Nachricht zusammen dürfen max. 6000 Zeichen haben.
function buildGuideEmbeds(guild, botName) {
    const tempVoice = db.prepare('SELECT * FROM tempvoice_config WHERE guild_id = ?').get(guild.id);
    const islePanel = db.prepare('SELECT * FROM isle_panels WHERE guild_id = ?').get(guild.id);
    const isleServerCount = db.prepare('SELECT COUNT(*) AS n FROM isle_servers WHERE guild_id = ?').get(guild.id).n;
    const verify = db.prepare('SELECT * FROM verify_config WHERE guild_id = ?').get(guild.id);
    const serverConfig = db.prepare('SELECT * FROM server_config WHERE guild_id = ?').get(guild.id);
    const quoteConfig = db.prepare('SELECT * FROM quote_config WHERE guild_id = ?').get(guild.id);
    const gamePanel = db.prepare('SELECT * FROM game_panel WHERE guild_id = ?').get(guild.id);
    const gameCount = db.prepare('SELECT COUNT(*) AS n FROM games WHERE guild_id = ?').get(guild.id).n;
    const partnerConfig = db.prepare('SELECT * FROM partner_config WHERE guild_id = ?').get(guild.id);
    const birthdayConfig = db.prepare('SELECT * FROM birthday_config WHERE guild_id = ?').get(guild.id);
    const wheelConfig = db.prepare('SELECT * FROM wheel_config WHERE guild_id = ?').get(guild.id);

    const sections = [];
    const toc = [];

    if (verify) {
        toc.push('✅ Regeln & Freischaltung');
        const rulesHint = serverConfig?.rules_channel_id
            ? `Lies dir die Regeln in <#${serverConfig.rules_channel_id}> aufmerksam durch und klicke anschließend auf **Ich habe die Regeln gelesen und akzeptiere diese**.`
            : 'Lies dir die Regeln aufmerksam durch und klicke anschließend auf **Ich habe die Regeln gelesen und akzeptiere diese**.';

        sections.push(new EmbedBuilder()
            .setColor(COLOR)
            .setTitle('✅ Regeln & Freischaltung')
            .setDescription(
                'Um alle Bereiche des Servers nutzen zu können, bestätigst du einmalig unsere Regeln.\n\n' +
                `${rulesHint} Du wirst sofort freigeschaltet.`
            ));
    }

    if (tempVoice) {
        const creator = `<#${tempVoice.creator_channel_id}>`;
        toc.push('🔊 Eigene Sprachkanäle');
        sections.push(new EmbedBuilder()
            .setColor(COLOR)
            .setTitle('🔊 Eigene Sprachkanäle')
            .setDescription(
                'Erstelle dir mit einem einzigen Klick deinen **eigenen Sprachkanal**, ob für deine Gruppe, ' +
                'die nächste Hunt oder eine entspannte Runde. Du entscheidest, wie er heißt, wie viele Plätze er hat und wer dabei ist.'
            )
            .addFields(
                {
                    name: '🚀 So startest du',
                    value:
                        `**1.** Tritt dem Kanal ${creator} bei.\n` +
                        '**2.** Du wirst automatisch in deinen eigenen Kanal verschoben.\n' +
                        '**3.** Öffne den Chat deines Kanals, dort findest du dein Steuerpanel.',
                },
                {
                    name: '🎛️ Dein Steuerpanel',
                    value:
                        '✏️ **Umbenennen:** Gib deinem Kanal einen eigenen Namen.\n' +
                        '👥 **Limit:** Lege fest, wie viele Personen beitreten können.\n' +
                        '👢 **Entfernen:** Entferne eine Person aus deinem Kanal. Sie kann danach nicht erneut beitreten.\n' +
                        '👑 **Übernehmen:** Verlässt der Besitzer den Kanal, kann ein anderes Mitglied die Leitung übernehmen.',
                },
                {
                    name: '📌 Gut zu wissen',
                    value:
                        '• Nur der Besitzer kann das Steuerpanel bedienen.\n' +
                        '• Sobald dein Kanal leer ist, wird er automatisch gelöscht.\n' +
                        '• Discord erlaubt maximal 2 Umbenennungen innerhalb von 10 Minuten.\n' +
                        `• Du hast immer nur einen Kanal. Trittst du ${creator} erneut bei, landest du wieder in deinem.`,
                },
            ));
    }

    toc.push('🦖 Skin-Codes');
    sections.push(new EmbedBuilder()
        .setColor(COLOR)
        .setTitle('🦖 Skin-Codes')
        .setDescription(
            'Unsere Community sammelt Skin-Codes für **The Isle**. Jeder kann eigene Codes teilen ' +
            'und die komplette Sammlung durchsuchen.'
        )
        .addFields(
            {
                name: '📋 Skins ansehen',
                value:
                    'Klicke im Skin-Panel auf **Skins anzeigen** oder nutze `/skins`. ' +
                    'Wähle einen Skin aus der Liste, der Code wird dir privat angezeigt und lässt sich direkt kopieren.',
            },
            {
                name: '➕ Skin teilen',
                value:
                    'Klicke im Skin-Panel auf **Skin hinzufügen** und trage Name, Dino und Code in das Formular ein. ' +
                    'Alternativ geht das auch mit `/skin-add`.',
            },
            {
                name: '📌 Gut zu wissen',
                value:
                    '• Jeder Skin-Name kann nur einmal vergeben werden.\n' +
                    '• Bitte teile nur geprüfte, funktionierende Codes.\n' +
                    '• Fehlerhafte Einträge meldest du einfach dem Team.',
            },
        ));

    if (gamePanel && gameCount > 0) {
        toc.push('🎮 Spiele-Rollen');
        sections.push(new EmbedBuilder()
            .setColor(COLOR)
            .setTitle('🎮 Spiele-Rollen')
            .setDescription(
                'Für viele Spiele gibt es eigene Bereiche, die du erst siehst, wenn du die passende Rolle hast.\n\n' +
                `Klicke in <#${gamePanel.channel_id}> auf ein Spiel, um die Rolle zu bekommen. ` +
                'Ein zweiter Klick nimmt sie wieder weg und blendet den Bereich aus.'
            ));
    }

    if (partnerConfig) {
        toc.push('🤝 Partner');
        sections.push(new EmbedBuilder()
            .setColor(COLOR)
            .setTitle('🤝 Partner')
            .setDescription(
                `In <#${partnerConfig.channel_id}> findest du unsere Partner-Server mit kurzer Vorstellung und Beitreten-Button. ` +
                `Owner eines Partner-Discords erkennst du an der Rolle <@&${partnerConfig.role_id}>.`
            ));
    }

    if (birthdayConfig) {
        toc.push('🎂 Geburtstage');
        sections.push(new EmbedBuilder()
            .setColor(COLOR)
            .setTitle('🎂 Geburtstage')
            .setDescription(
                `Klicke in <#${birthdayConfig.channel_id}> auf **Geburtstag eintragen**, wähle Tag und Monat, fertig. ` +
                'Das Geburtsjahr ist freiwillig.\n\n' +
                'An deinem Geburtstag gratuliert dir der Bot mit einer eigenen Karte, und alle können dir im Thread darunter schreiben. ' +
                'Die Übersicht im Kanal zeigt, wer als Nächstes feiert. Mit **Austragen** entfernst du deinen Eintrag wieder.'
            ));
    }

    if (wheelConfig) {
        toc.push('🎡 Glücksrad');
        const text =
            `In <#${wheelConfig.channel_id}> steht ein Glücksrad, das sich live für alle dreht. Drehen darf jeder.\n\n` +
            '**➕ Neues Rad** baut dein eigenes, auch mit Personen oder Bildern. ' +
            '**🎙️ Voice-Rad** nimmt alle aus deinem Sprachkanal. Ändern und löschen können ein Rad nur sein Ersteller und das Team.';

        // Discord erlaubt höchstens 10 Embeds pro Nachricht, deshalb teilt sich das Rad einen Abschnitt mit den Geburtstagen
        if (birthdayConfig) {
            sections[sections.length - 1].addFields({ name: '🎡 Glücksrad', value: text });
        } else {
            sections.push(new EmbedBuilder().setColor(COLOR).setTitle('🎡 Glücksrad').setDescription(text));
        }
    }

    toc.push('💬 Zitate');
    sections.push(new EmbedBuilder()
        .setColor(COLOR)
        .setTitle('💬 Zitate')
        .setDescription('Jemand hat etwas gesagt, das man nicht vergessen darf? Speicher es als Zitat.')
        .addFields(
            {
                name: '📌 Zitat speichern',
                value:
                    (quoteConfig
                        ? `In <#${quoteConfig.channel_id}> auf **Zitat hinzufügen** klicken, Person auswählen, Zitat eintragen, fertig.\n`
                        : '') +
                    'Chat-Nachrichten gehen auch per Rechtsklick (am Handy: lange drücken) → **Apps** → **Zitat speichern**.',
            },
            {
                name: '🎲 Zitate ansehen',
                value:
                    '`/zitat` zeigt ein zufälliges Zitat, mit **Noch eins** kommt das nächste. ' +
                    'Mit der Option `person` bekommst du nur Zitate von einer bestimmten Person.',
            },
            {
                name: '🗑️ Zitat löschen',
                value: 'Mit `/zitat-loeschen` und der Nummer aus dem Zitat. Das darf die zitierte Person, wer es gespeichert hat, und das Team.',
            },
        ));

    if (isleServerCount > 0) {
        toc.push('🟢 Isle-Serverstatus');
        const fields = [];
        if (islePanel) {
            fields.push({
                name: '📡 Live-Panel',
                value: `In <#${islePanel.channel_id}> findest du ein Status-Panel, das sich alle 2 Minuten automatisch aktualisiert.`,
            });
        }
        fields.push({
            name: '⌨️ Direkt abfragen',
            value: '`/isle-status` zeigt dir sofort, welche Server online sind, wie viele Spieler gerade unterwegs sind und welche Map läuft.',
        });

        sections.push(new EmbedBuilder()
            .setColor(COLOR)
            .setTitle('🟢 Isle-Serverstatus')
            .setDescription('Behalte jederzeit im Blick, ob unsere Server erreichbar sind und wie viel gerade los ist.')
            .addFields(fields));
    }

    const commands = [
        '`/skins` Alle Skin-Codes durchsuchen',
        '`/skin-add` Einen neuen Skin-Code teilen',
        '`/zitat` Ein zufälliges Zitat anzeigen',
        '`/zitat-loeschen` Ein Zitat löschen',
        '`/stats` Bestenlisten des Servers anzeigen',
    ];
    if (isleServerCount > 0) commands.push('`/isle-status` Aktuellen Serverstatus abrufen');
    commands.push('`/status` Prüfen, ob der Bot einsatzbereit ist');

    toc.push('⌨️ Befehlsübersicht');
    sections.push(new EmbedBuilder()
        .setColor(COLOR)
        .setTitle('⌨️ Befehlsübersicht')
        .setDescription(commands.join('\n'))
        .setFooter({ text: 'Fragen oder Probleme? Wende dich jederzeit an das Team. • Zuletzt aktualisiert' })
        .setTimestamp());

    const header = new EmbedBuilder()
        .setColor(COLOR)
        .setAuthor({ name: guild.name, iconURL: guild.iconURL() ?? undefined })
        .setTitle('📖 Bot-Guide')
        .setDescription(
            `Willkommen im offiziellen Guide zu **${botName}**.\n` +
            'Hier findest du alle Funktionen des Bots auf einen Blick, mit kurzen Anleitungen, damit du sofort loslegen kannst.\n\n' +
            `**Inhalt**\n${toc.join('\n')}`
        );

    if (guild.iconURL()) header.setThumbnail(guild.iconURL({ size: 256 }));

    return [header, ...sections];
}

module.exports = { buildGuideEmbeds };
