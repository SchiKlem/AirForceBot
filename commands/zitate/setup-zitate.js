const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-zitate')
        .setDescription('Legt die Zitate-Wand fest, in der jedes neu gespeicherte Zitat gepostet wird')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('Kanal für die Zitate-Wand. Leer lassen, um sie abzuschalten.')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(false)),

    async execute(interaction) {
        const channel = interaction.options.getChannel('kanal');

        if (!channel) {
            db.prepare('DELETE FROM quote_config WHERE guild_id = ?').run(interaction.guild.id);
            return interaction.reply({
                content: '🗑️ Zitate-Wand abgeschaltet. Neue Zitate erscheinen jetzt direkt in dem Kanal, in dem sie gespeichert werden.',
                ephemeral: true,
            });
        }

        db.prepare('INSERT OR REPLACE INTO quote_config (guild_id, channel_id) VALUES (?, ?)').run(interaction.guild.id, channel.id);
        await interaction.reply({
            content: `✅ Neue Zitate landen ab jetzt in ${channel}. Achte darauf, dass der Bot dort schreiben darf.`,
            ephemeral: true,
        });
    },
};
