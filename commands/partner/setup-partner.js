const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const db = require('../../database.js');
const { getConfig, syncPartners } = require('../../partners.js');

async function createPartnerChannel(interaction) {
    const guild = interaction.guild;

    // Alle dürfen lesen und reagieren, nur der Bot schreibt
    return guild.channels.create({
        name: '🤝・partner',
        type: ChannelType.GuildText,
        parent: interaction.options.getChannel('kategorie')?.id ?? null,
        topic: 'Unsere Partner-Server. Schau gerne vorbei!',
        permissionOverwrites: [
            {
                id: guild.roles.everyone.id,
                allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AddReactions],
                deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.CreatePublicThreads, PermissionFlagsBits.CreatePrivateThreads],
            },
            {
                id: interaction.client.user.id,
                allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ReadMessageHistory],
            },
        ],
    });
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-partner')
        .setDescription('Richtet Partner-Kanal und -Rolle ein, oder aktualisiert alle Partner-Infokarten')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kanal')
                .setDescription('Optional: Vorhandenen Kanal nutzen, statt einen neuen zu erstellen')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(false))
        .addRoleOption(option =>
            option.setName('rolle')
                .setDescription('Optional: Vorhandene Rolle für Partner-Owner nutzen, statt eine neue zu erstellen')
                .setRequired(false))
        .addChannelOption(option =>
            option.setName('kategorie')
                .setDescription('Optional: In welcher Kategorie soll der neue Kanal erstellt werden?')
                .addChannelTypes(ChannelType.GuildCategory)
                .setRequired(false)),

    async execute(interaction) {
        const guild = interaction.guild;
        const givenRole = interaction.options.getRole('rolle');

        if (givenRole && (givenRole.managed || !givenRole.editable || givenRole.id === guild.roles.everyone.id)) {
            return interaction.reply({
                content: `❌ Die Rolle ${givenRole} kann der Bot nicht vergeben. Sie muss in den Servereinstellungen unter der Bot-Rolle stehen.`,
                ephemeral: true,
            });
        }

        await interaction.deferReply({ ephemeral: true });

        try {
            const saved = getConfig(guild.id);
            const savedChannel = saved && await guild.channels.fetch(saved.channel_id).catch(() => null);
            const savedRole = saved && await guild.roles.fetch(saved.role_id).catch(() => null);

            const channel = interaction.options.getChannel('kanal') ?? savedChannel ?? await createPartnerChannel(interaction);
            const role = givenRole ?? savedRole ?? await guild.roles.create({ name: '🤝 Partner', reason: 'Rolle für Owner von Partner-Discords' });

            // Beim Kanalwechsel werden die Karten im neuen Kanal neu gepostet
            if (saved && saved.channel_id !== channel.id) {
                db.prepare('UPDATE partners SET message_id = NULL WHERE guild_id = ?').run(guild.id);
            }

            db.prepare('INSERT OR REPLACE INTO partner_config (guild_id, channel_id, role_id) VALUES (?, ?, ?)')
                .run(guild.id, channel.id, role.id);
            await syncPartners(guild);

            await interaction.editReply({
                content: `✅ Partner-Kanal ${channel} und Rolle ${role} sind eingerichtet. Neue Partner fügst du mit \`/partner-add\` hinzu.`,
            });
        } catch (error) {
            console.error(`Fehler beim Einrichten der Partner (Guild ${guild.id}): ${error}`);
            await interaction.editReply({ content: '❌ Das hat nicht geklappt. Hat der Bot die Rechte "Rollen verwalten" und "Kanäle verwalten"?' });
        }
    },
};
