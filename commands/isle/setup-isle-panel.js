const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const db = require('../../database.js');
const { buildStatusEmbeds } = require('../../isleStatus.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-isle-panel')
        .setDescription('Postet ein sich automatisch aktualisierendes Server-Status-Panel')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('In welchen Kanal soll das Panel gepostet werden?')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(true)),

    async execute(interaction) {
        const channel = interaction.options.getChannel('kanal');
        const embeds = await buildStatusEmbeds(interaction.guild.id);

        try {
            const message = await channel.send({ embeds });

            db.prepare(`
                INSERT OR REPLACE INTO isle_panels (guild_id, channel_id, message_id)
                VALUES (?, ?, ?)
            `).run(interaction.guild.id, channel.id, message.id);

            await interaction.reply({ content: `✅ Panel in ${channel} gepostet, es aktualisiert sich automatisch.`, ephemeral: true });
        } catch (error) {
            console.error(error);
            await interaction.reply({ content: '❌ Fehler beim Posten des Panels.', ephemeral: true });
        }
    },
};