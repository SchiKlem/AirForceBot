const { Events } = require('discord.js');
const db = require('../database.js');
const { buildWelcomeEmbed } = require('../welcomeEmbed.js');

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

        const welcomeEmbed = buildWelcomeEmbed(config, member.user, member.guild);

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
