const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const db = require('../../database.js');
const { buildPanel } = require('../../applications.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-bewerbung')
        .setDescription('Richtet das Bewerbungssystem ein und postet das Bewerbungs-Panel')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('panel_kanal')
                .setDescription('Hier erscheint der "Jetzt bewerben"-Button (für neue Mitglieder sichtbar)')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(true))
        .addChannelOption(option =>
            option.setName('abstimmungs_kanal')
                .setDescription('Hier landen die Bewerbungen zur Abstimmung (nur für den Clan sichtbar)')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(true))
        .addRoleOption(option =>
            option.setName('niedrigster_rang')
                .setDescription('Niedrigster Rang, der abstimmen darf. Alle höheren Rollen dürfen automatisch auch.')
                .setRequired(true))
        .addRoleOption(option =>
            option.setName('ping_rolle')
                .setDescription('Optional: Rolle, die bei neuen Bewerbungen gepingt wird')
                .setRequired(false))
        .addBooleanOption(option =>
            option.setName('kick_bei_ablehnung')
                .setDescription('Abgelehnte Bewerber vom Server entfernen? (Standard: ja)')
                .setRequired(false)),

    async execute(interaction) {
        const panelChannel = interaction.options.getChannel('panel_kanal');
        const reviewChannel = interaction.options.getChannel('abstimmungs_kanal');
        const voterRole = interaction.options.getRole('niedrigster_rang');
        const pingRole = interaction.options.getRole('ping_rolle');
        const kickOnReject = interaction.options.getBoolean('kick_bei_ablehnung') ?? true;

        // Schutz vor vertauschten Kanälen: Abstimmungen dürfen nicht öffentlich landen
        const welcome = db.prepare('SELECT welcome_channel_id FROM server_config WHERE guild_id = ?').get(interaction.guild.id);
        if (reviewChannel.id === panelChannel.id || reviewChannel.id === welcome?.welcome_channel_id) {
            return interaction.reply({
                content: `❌ ${reviewChannel} ist schon der ${reviewChannel.id === panelChannel.id ? 'Panel' : 'Willkommens'}-Kanal. ` +
                    'Wähle für die Abstimmung einen eigenen Kanal, den nur der Clan sieht.',
                ephemeral: true,
            });
        }

        // Upsert, damit eigene Fragen erhalten bleiben
        db.prepare(`
            INSERT INTO application_config (guild_id, panel_channel_id, review_channel_id, voter_role_id, ping_role_id, kick_on_reject)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(guild_id) DO UPDATE SET
                panel_channel_id = excluded.panel_channel_id,
                review_channel_id = excluded.review_channel_id,
                voter_role_id = excluded.voter_role_id,
                ping_role_id = excluded.ping_role_id,
                kick_on_reject = excluded.kick_on_reject
        `).run(interaction.guild.id, panelChannel.id, reviewChannel.id, voterRole.id, pingRole?.id ?? null, kickOnReject ? 1 : 0);

        // Zur Kontrolle: alle Rollen ab dem niedrigsten Rang aufwärts (ohne Bot-Rollen)
        const voterRoles = interaction.guild.roles.cache
            .filter(r => r.position >= voterRole.position && !r.managed)
            .sort((a, b) => a.position - b.position)
            .map(r => r.name);

        try {
            await panelChannel.send(buildPanel(interaction.guild));
        } catch (error) {
            console.error(error);
            return interaction.reply({ content: `❌ Konnte das Panel nicht in ${panelChannel} posten. Darf der Bot dort schreiben?`, ephemeral: true });
        }

        const serverConfig = db.prepare('SELECT auto_role_id FROM server_config WHERE guild_id = ?').get(interaction.guild.id);
        const autoRoleHint = serverConfig?.auto_role_id
            ? `Angenommene Bewerber bekommen <@&${serverConfig.auto_role_id}>.`
            : '⚠️ Es ist noch keine Rolle für angenommene Bewerber eingerichtet. Nutze `/setup-autorole`.';

        // Können Bewerber (ohne Rolle) die Abstimmung über sich selbst mitlesen?
        const publicReview = reviewChannel.permissionsFor(interaction.guild.roles.everyone).has(PermissionFlagsBits.ViewChannel);
        const publicHint = publicReview
            ? `\n\n⚠️ **Achtung:** ${reviewChannel} ist für @everyone sichtbar, Bewerber können also die Abstimmung mitlesen. Beschränke den Kanal auf den Clan.`
            : '';

        await interaction.reply({
            content:
                `✅ Bewerbungssystem eingerichtet!\n\n` +
                `• Panel: ${panelChannel}\n` +
                `• Abstimmung in ${reviewChannel}\n` +
                `• Abstimmen dürfen (+ alle Admins): ${voterRoles.join(', ')}\n` +
                `• Ping bei neuen Bewerbungen: ${pingRole ?? 'keiner'}\n` +
                `• Bei Ablehnung: ${kickOnReject ? 'DM + Kick' : 'nur DM'}\n` +
                `• ${autoRoleHint}\n\n` +
                'Neue Mitglieder bekommen ab jetzt **keine** Rolle mehr beim Beitritt, sondern erst nach Annahme. ' +
                'Eigene Fragen legst du mit `/setup-bewerbung-fragen` fest.' +
                publicHint,
            allowedMentions: { parse: [] },
            ephemeral: true,
        });
    },
};
