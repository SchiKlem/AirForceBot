const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('test-welcome')
        .setDescription('Testet das aktuelle Willkommens-Setup')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        // Konfiguration laden
        const getConfig = db.prepare('SELECT * FROM server_config WHERE guild_id = ?');
        const config = getConfig.get(interaction.guild.id);

        if (!config || !config.welcome_channel_id) {
            return interaction.reply({ content: '❌ Es ist noch kein Willkommens-System eingerichtet. Nutze /setup-welcome', ephemeral: true });
        }

        // Nachricht vorbereiten (ersetzt {user} mit dir als Test-Person)
        const finalMessage = config.welcome_message.replace('{user}', `<@${interaction.user.id}>`);

        // Den Custom-Embed bauen (identisch zu guildMemberAdd.js)
        const welcomeEmbed = new EmbedBuilder()
            .setColor('#8B0000')
            .setTitle('Willkommen auf dem Server! ✈️')
            .setDescription(`${finalMessage}\n\nBitte lies dir die Regeln in <#${config.rules_channel_id}> durch.`)
            .addFields({
                name: '📌 Wichtige Kanäle',
                value: '🎨 Skins: <#1552656740951261344>\n🤡 Memes: <#1551962263999615028>\n💬 Chat: <#1551962258119204866>\n🔗 Links: <#1551962252687442071>',
            })
            .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true, size: 512 }))
            .setImage(config.welcome_gif_url)
            .setFooter({ text: `Wir sind jetzt ${interaction.guild.memberCount} Mitglieder!` })
            .setTimestamp();

        await interaction.reply({
            content: `Vorschau (Ping wie in echt): <@${interaction.user.id}>\n\nSo sieht deine Willkommensnachricht aktuell aus:`,
            embeds: [welcomeEmbed]
        });
    },
};