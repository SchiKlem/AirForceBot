const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const db = require('../../database.js');
const { getConfig, getPartners, removeOwnerRole } = require('../../partners.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('partner-remove')
        .setDescription('Entfernt einen Partner-Discord samt Infokarte')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName('partner')
                .setDescription('Welcher Partner?')
                .setAutocomplete(true)
                .setRequired(true)),

    async autocomplete(interaction) {
        const typed = interaction.options.getFocused().toLowerCase();
        const choices = getPartners(interaction.guild.id)
            .filter(partner => partner.name.toLowerCase().includes(typed))
            .slice(0, 25)
            .map(partner => ({ name: partner.name.slice(0, 100), value: String(partner.id) }));
        await interaction.respond(choices);
    },

    async execute(interaction) {
        const guild = interaction.guild;
        const value = interaction.options.getString('partner');
        // Normalerweise kommt die ID aus der Auswahl, getippte Namen gehen aber auch
        const partner = db.prepare('SELECT * FROM partners WHERE guild_id = ? AND (id = ? OR name = ? COLLATE NOCASE)')
            .get(guild.id, Number(value) || -1, value);

        if (!partner) {
            return interaction.reply({ content: '❌ Diesen Partner gibt es nicht.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });

        const config = getConfig(guild.id);
        const channel = config && await guild.channels.fetch(config.channel_id).catch(() => null);
        const card = partner.message_id && await channel?.messages.fetch(partner.message_id).catch(() => null);
        await card?.delete().catch(() => null);

        db.prepare('DELETE FROM partners WHERE id = ?').run(partner.id);
        await removeOwnerRole(guild, partner.owner_id);

        await interaction.editReply({ content: `🗑️ **${partner.name}** ist kein Partner mehr. Infokarte und Partner-Rolle wurden entfernt.` });
    },
};
