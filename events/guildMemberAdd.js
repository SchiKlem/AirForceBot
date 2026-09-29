const { Events, EmbedBuilder } = require('discord.js');
const db = require('../database.js');

module.exports = {
    name: Events.GuildMemberAdd,
    async execute(member) {
        const getConfig = db.prepare('SELECT * FROM server_config WHERE guild_id = ?');
        const config = getConfig.get(member.guild.id);

        if (!config) return;

        // AutoRole vergeben
        if (config.auto_role_id) {
            try {
                await member.roles.add(config.auto_role_id);
            } catch (error) {
                console.error(`Fehler beim Vergeben der AutoRole: ${error}`);
            }
        }

        // Willkommensnachricht
        if (!config.welcome_channel_id) return;

        const channel = member.guild.channels.cache.get(config.welcome_channel_id);
        if (!channel) return;

        const finalMessage = config.welcome_message.replace('{user}', `<@${member.id}>`);

        const welcomeEmbed = new EmbedBuilder()
            .setColor('#8B0000')
            .setTitle(`Willkommen auf dem Server! ✈️`)
            .setDescription(`${finalMessage}\n\nBitte lies dir die Regeln in <#${config.rules_channel_id}> durch.`)
            .addFields({
                name: '📌 Wichtige Kanäle',
                value: '🎨 Skins: <#1552656740951261344>\n🤡 Memes: <#1551962263999615028>\n💬 Chat: <#1551962258119204866>\n📍 Links: <#1551962252687442071>',
            })
            .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 512 }))
            .setImage(config.welcome_gif_url)
            .setFooter({ text: `Wir sind jetzt ${member.guild.memberCount} Mitglieder!` })
            .setTimestamp();

        try {
            // Ping außerhalb des Embeds, damit die Benachrichtigung ankommt
            await channel.send({
                content: `<@${member.id}>`,
                embeds: [welcomeEmbed]
            });
        } catch (error) {
            console.error(`Fehler beim Senden der Willkommensnachricht: ${error}`);
        }
    },
};