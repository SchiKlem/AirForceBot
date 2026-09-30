const { SlashCommandBuilder } = require('discord.js');
const db = require('../../database.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('skin-add')
        .setDescription('Fügt einen neuen Skin-Code zur Liste hinzu')
        .addStringOption(option =>
            option.setName('name')
                .setDescription('Name des Skins')
                .setRequired(true)
                .setMaxLength(80))
        .addStringOption(option =>
            option.setName('code')
                .setDescription('Der Skin-Code')
                .setRequired(true)
                .setMaxLength(4000)),

    async execute(interaction) {
        const name = interaction.options.getString('name').trim();
        const code = interaction.options.getString('code').trim();

        const existing = db.prepare('SELECT * FROM skins WHERE guild_id = ? AND skin_name = ? COLLATE NOCASE')
            .get(interaction.guild.id, name);

        if (existing) {
            return interaction.reply({
                content: `❌ Für **${name}** gibt es schon einen Code. Melde dich bei einem Admin, falls er falsch ist.`,
                ephemeral: true
            });
        }

        db.prepare('INSERT INTO skins (guild_id, user_id, skin_name, skin_code) VALUES (?, ?, ?, ?)')
            .run(interaction.guild.id, interaction.user.id, name, code);

        await interaction.reply({
            content: `✅ **${name}** wurde hinzugefügt! Zu finden über \`/skins\`.`,
            ephemeral: true
        });
    },
};