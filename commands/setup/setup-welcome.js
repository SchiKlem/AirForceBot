const { SlashCommandBuilder, ChannelType, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-welcome')
        .setDescription('Richtet den Willkommens-Kanal inkl. GIF und Regeln ein')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option => 
            option.setName('kanal')
                .setDescription('Wo soll die Nachricht gesendet werden?')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(true))
        .addChannelOption(option => 
            option.setName('regel_kanal')
                .setDescription('Welcher ist der Regel-Kanal?')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(true))
        .addStringOption(option =>
            option.setName('gif_link')
                .setDescription('Füge hier den Link zu deinem .gif ein (z.B. von Imgur oder Tenor)')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('nachricht')
                .setDescription('Nachricht. Nutze {user} für den Ping.')
                .setRequired(true)),

    async execute(interaction) {
        const channel = interaction.options.getChannel('kanal');
        const rulesChannel = interaction.options.getChannel('regel_kanal');
        const gifLink = interaction.options.getString('gif_link');
        const message = interaction.options.getString('nachricht');
        const guildId = interaction.guild.id;

        // Upsert statt INSERT OR REPLACE, damit AutoRole und Kanal-Liste erhalten bleiben
        const insert = db.prepare(`
            INSERT INTO server_config (guild_id, welcome_channel_id, rules_channel_id, welcome_gif_url, welcome_message)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(guild_id) DO UPDATE SET
                welcome_channel_id = excluded.welcome_channel_id,
                rules_channel_id = excluded.rules_channel_id,
                welcome_gif_url = excluded.welcome_gif_url,
                welcome_message = excluded.welcome_message
        `);
        
        try {
            insert.run(guildId, channel.id, rulesChannel.id, gifLink, message);
            await interaction.reply({ 
                content: `✅ Setup gespeichert! Der Bot wird neue Mitglieder in ${channel} mit dem GIF begrüßen und auf ${rulesChannel} verweisen.`, 
                ephemeral: true 
            });
        } catch (error) {
            console.error(error);
            await interaction.reply({ content: '❌ Fehler beim Speichern.', ephemeral: true });
        }
    },
};