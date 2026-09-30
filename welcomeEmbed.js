const { EmbedBuilder } = require('discord.js');
const db = require('./database.js');

// Baut die Willkommensnachricht (genutzt von guildMemberAdd.js und /test-welcome)
function buildWelcomeEmbed(config, user, guild) {
    const finalMessage = config.welcome_message.replace('{user}', `<@${user.id}>`);

    let description = finalMessage;
    if (config.rules_channel_id) {
        description += `\n\nBitte lies dir die Regeln in <#${config.rules_channel_id}> durch.`;
    }

    const embed = new EmbedBuilder()
        .setColor('#8B0000')
        .setTitle('Willkommen auf dem Server! ✈️')
        .setDescription(description)
        .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 512 }))
        .setImage(config.welcome_gif_url)
        .setFooter({ text: `Wir sind jetzt ${guild.memberCount} Mitglieder!` })
        .setTimestamp();

    if (config.welcome_channels_text) {
        embed.addFields({ name: '📌 Wichtige Kanäle', value: config.welcome_channels_text });
    }

    return embed;
}

// Schickt die Willkommensnachricht (beim Beitritt oder nach angenommener Bewerbung)
async function sendWelcomeMessage(member) {
    const config = db.prepare('SELECT * FROM server_config WHERE guild_id = ?').get(member.guild.id);
    if (!config || !config.welcome_channel_id) return;

    const channel = member.guild.channels.cache.get(config.welcome_channel_id);
    if (!channel) return;

    try {
        // Ping außerhalb des Embeds, damit die Benachrichtigung ankommt
        await channel.send({
            content: `<@${member.id}>`,
            embeds: [buildWelcomeEmbed(config, member.user, member.guild)],
        });
    } catch (error) {
        console.error(`Fehler beim Senden der Willkommensnachricht: ${error}`);
    }
}

// "#kanalname" -> "<#id>", damit man im Formular einfach Kanalnamen schreiben kann
function channelNamesToMentions(text, guild) {
    return text.replace(/#([^\s#<>]+)/g, (match, name) => {
        const channel = guild.channels.cache.find(c => c.name.toLowerCase() === name.toLowerCase());
        return channel ? `<#${channel.id}>` : match;
    });
}

// "<#id>" -> "#kanalname", zum Vorausfüllen des Formulars
function mentionsToChannelNames(text, guild) {
    return text.replace(/<#(\d+)>/g, (match, id) => {
        const channel = guild.channels.cache.get(id);
        return channel ? `#${channel.name}` : match;
    });
}

module.exports = { buildWelcomeEmbed, sendWelcomeMessage, channelNamesToMentions, mentionsToChannelNames };
