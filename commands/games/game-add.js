const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { EMOJI_REGEX, MAX_GAMES, createGameArea, findGame, getGames, updateGamePanel } = require('../../games.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('game-add')
        .setDescription('Fügt ein Spiel hinzu: Rolle + Kategorie, die nur mit dieser Rolle sichtbar ist')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName('name')
                .setDescription('Name des Spiels, z. B. ARK')
                .setMaxLength(40)
                .setRequired(true))
        .addStringOption(option =>
            option.setName('emoji')
                .setDescription('Optional: Emoji für Button und Kategorie, z. B. 🦕')
                .setRequired(false))
        .addRoleOption(option =>
            option.setName('rolle')
                .setDescription('Optional: Vorhandene Rolle nutzen, statt eine neue zu erstellen')
                .setRequired(false))
        .addChannelOption(option =>
            option.setName('kategorie')
                .setDescription('Optional: Vorhandene Kategorie nutzen, statt eine neue zu erstellen')
                .addChannelTypes(ChannelType.GuildCategory)
                .setRequired(false)),

    async execute(interaction) {
        const guild = interaction.guild;
        const name = interaction.options.getString('name').trim();
        const emoji = interaction.options.getString('emoji')?.trim() || null;
        const role = interaction.options.getRole('rolle');
        const category = interaction.options.getChannel('kategorie');

        if (findGame(guild.id, name)) {
            return interaction.reply({ content: `❌ **${name}** gibt es schon.`, ephemeral: true });
        }
        if (getGames(guild.id).length >= MAX_GAMES) {
            return interaction.reply({ content: `❌ Mehr als ${MAX_GAMES} Spiele passen nicht ins Panel.`, ephemeral: true });
        }
        if (emoji && !EMOJI_REGEX.test(emoji)) {
            return interaction.reply({ content: '❌ Das ist kein gültiges Emoji. Gib genau ein Emoji ein, z. B. 🦕', ephemeral: true });
        }
        if (role && (role.managed || !role.editable || role.id === guild.roles.everyone.id)) {
            return interaction.reply({
                content: `❌ Die Rolle ${role} kann der Bot nicht vergeben. Sie muss in den Servereinstellungen unter der Bot-Rolle stehen.`,
                ephemeral: true,
            });
        }

        await interaction.deferReply({ ephemeral: true });

        try {
            const created = await createGameArea(guild, { name, emoji, role, category });
            await updateGamePanel(guild);

            const lines = [`✅ **${name}** ist eingerichtet.`];
            lines.push(created.createdRole ? `• Neue Rolle ${created.role}` : `• Rolle ${created.role} verknüpft`);
            lines.push(created.createdCategory
                ? `• Neue Kategorie **${created.category.name}** mit Chat und Voice, nur mit der Rolle sichtbar`
                : `• Kategorie **${created.category.name}** und ihre Kanäle sind jetzt nur noch mit der Rolle sichtbar`);
            lines.push('', 'Das Spiele-Panel wurde aktualisiert. Noch keins? `/setup-game-panel`');
            await interaction.editReply({ content: lines.join('\n') });
        } catch (error) {
            console.error(`Fehler beim Anlegen eines Spiels (Guild ${guild.id}): ${error}`);
            await interaction.editReply({ content: '❌ Das hat nicht geklappt. Hat der Bot die Rechte "Rollen verwalten" und "Kanäle verwalten"?' });
        }
    },
};
