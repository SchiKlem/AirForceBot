const { EmbedBuilder } = require('discord.js');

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

module.exports = { buildWelcomeEmbed, channelNamesToMentions, mentionsToChannelNames };
