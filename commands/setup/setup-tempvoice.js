const { SlashCommandBuilder, ChannelType, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-tempvoice')
        .setDescription('Richtet einen "Kanal erstellen"-Sprachkanal für temporäre Kanäle ein')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('Wer diesen Sprachkanal betritt, bekommt einen eigenen Kanal')
                .addChannelTypes(ChannelType.GuildVoice)
                .setRequired(true))
        .addChannelOption(option =>
            option.setName('kategorie')
                .setDescription('Optional: In welcher Kategorie sollen die Kanäle erstellt werden?')
                .addChannelTypes(ChannelType.GuildCategory)
                .setRequired(false)),

    async execute(interaction) {
        const channel = interaction.options.getChannel('kanal');
        const category = interaction.options.getChannel('kategorie');

        db.prepare(`
            INSERT OR REPLACE INTO tempvoice_config (guild_id, creator_channel_id, category_id)
            VALUES (?, ?, ?)
        `).run(interaction.guild.id, channel.id, category?.id ?? null);

        const where = category ? `in der Kategorie **${category.name}**` : 'in derselben Kategorie';
        await interaction.reply({
            content: `✅ Wer ${channel} betritt, bekommt ab jetzt einen eigenen Sprachkanal ${where}.`,
            ephemeral: true,
        });
    },
};
