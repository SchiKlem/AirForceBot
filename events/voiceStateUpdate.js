const { Events } = require('discord.js');
const db = require('../database.js');
const { createTempChannel, deleteTempChannel, getTempChannel } = require('../tempVoice.js');

module.exports = {
    name: Events.VoiceStateUpdate,
    async execute(oldState, newState) {
        // Jemand hat einen Kanal verlassen: leeren temporären Kanal löschen
        if (oldState.channelId && oldState.channelId !== newState.channelId) {
            if (getTempChannel(oldState.channelId) && oldState.channel && oldState.channel.members.size === 0) {
                await deleteTempChannel(oldState.channel);
            }
        }

        // Jemand ist dem "Kanal erstellen"-Kanal beigetreten
        if (newState.channelId && newState.channelId !== oldState.channelId) {
            const config = db.prepare('SELECT * FROM tempvoice_config WHERE guild_id = ?').get(newState.guild.id);

            if (config && newState.channelId === config.creator_channel_id) {
                try {
                    await createTempChannel(newState.member, config);
                } catch (error) {
                    console.error(`Fehler beim Erstellen eines temporären Kanals (Guild ${newState.guild.id}): ${error}`);
                }
            }
        }
    },
};
