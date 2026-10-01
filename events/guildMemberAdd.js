const { Events } = require('discord.js');
const db = require('../database.js');
const { sendWelcomeMessage } = require('../welcomeEmbed.js');
const { getConfig: getApplicationConfig, isActive } = require('../applications.js');
const { giveOwnerRole } = require('../partners.js');

module.exports = {
    name: Events.GuildMemberAdd,
    async execute(member) {
        // Owner eines Partner-Discords bekommen ihre Partner-Rolle, auch während einer Bewerbung
        if (db.prepare('SELECT 1 FROM partners WHERE guild_id = ? AND owner_id = ?').get(member.guild.id, member.id)) {
            await giveOwnerRole(member.guild, member.id).catch(error =>
                console.error(`Fehler beim Vergeben der Partner-Rolle: ${error}`));
        }

        // Mit aktivem Bewerbungssystem gibt es AutoRole und Willkommen erst nach Annahme
        if (isActive(getApplicationConfig(member.guild.id))) return;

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

        await sendWelcomeMessage(member);
    },
};
