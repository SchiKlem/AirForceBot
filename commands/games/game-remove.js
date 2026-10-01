const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { findGame, getGames, removeGame } = require('../../games.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('game-remove')
        .setDescription('Entfernt ein Spiel aus dem Spiele-Panel')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName('spiel')
                .setDescription('Welches Spiel?')
                .setAutocomplete(true)
                .setRequired(true))
        .addBooleanOption(option =>
            option.setName('alles_loeschen')
                .setDescription('Auch Rolle und Kategorie löschen, die der Bot dafür erstellt hat? (Standard: nein)')
                .setRequired(false)),

    async autocomplete(interaction) {
        const typed = interaction.options.getFocused().toLowerCase();
        const choices = getGames(interaction.guild.id)
            .filter(game => game.name.toLowerCase().includes(typed))
            .slice(0, 25)
            .map(game => ({ name: game.name, value: game.name }));
        await interaction.respond(choices);
    },

    async execute(interaction) {
        const game = findGame(interaction.guild.id, interaction.options.getString('spiel'));
        if (!game) {
            return interaction.reply({ content: '❌ Dieses Spiel gibt es nicht.', ephemeral: true });
        }

        await interaction.deferReply({ ephemeral: true });

        try {
            const deleted = await removeGame(interaction.guild, game, interaction.options.getBoolean('alles_loeschen') ?? false);
            const detail = deleted.length
                ? `${deleted.join(' und ')} wurden gelöscht.`
                : 'Rolle und Kategorie bleiben bestehen, du kannst sie selbst löschen.';
            await interaction.editReply({ content: `🗑️ **${game.name}** ist nicht mehr im Spiele-Panel. ${detail}` });
        } catch (error) {
            console.error(`Fehler beim Entfernen eines Spiels (Guild ${interaction.guild.id}): ${error}`);
            await interaction.editReply({ content: '❌ Das hat nicht geklappt. Hat der Bot die Rechte "Rollen verwalten" und "Kanäle verwalten"?' });
        }
    },
};
