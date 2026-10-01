const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');
const { buildGamePanel } = require('../../games.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-game-panel')
        .setDescription('Postet das Spiele-Panel, über das sich jeder Spiele-Rollen geben kann')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    async execute(interaction) {
        const guild = interaction.guild;

        // Altes Panel entfernen, es gibt immer nur eins pro Server
        const saved = db.prepare('SELECT * FROM game_panel WHERE guild_id = ?').get(guild.id);
        if (saved) {
            const channel = await guild.channels.fetch(saved.channel_id).catch(() => null);
            const message = await channel?.messages.fetch(saved.message_id).catch(() => null);
            await message?.delete().catch(() => null);
        }

        try {
            const message = await interaction.channel.send(buildGamePanel(guild.id));
            db.prepare('INSERT OR REPLACE INTO game_panel (guild_id, channel_id, message_id) VALUES (?, ?, ?)')
                .run(guild.id, interaction.channel.id, message.id);
            await interaction.reply({ content: '✅ Spiele-Panel gepostet. Neue Spiele mit `/game-add` erscheinen hier automatisch.', ephemeral: true });
        } catch (error) {
            console.error(`Fehler beim Posten des Spiele-Panels (Guild ${guild.id}): ${error}`);
            await interaction.reply({ content: '❌ Ich kann in diesem Kanal nicht schreiben.', ephemeral: true });
        }
    },
};
