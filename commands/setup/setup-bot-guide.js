const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const db = require('../../database.js');
const { buildGuideEmbeds } = require('../../botGuide.js');

async function createOrUpdateGuide(interaction) {
    const guild = interaction.guild;
    const embeds = buildGuideEmbeds(guild, interaction.client.user.username);
    const saved = db.prepare('SELECT * FROM bot_guide WHERE guild_id = ?').get(guild.id);

    // Guide existiert schon: Nachricht aktualisieren statt neuen Kanal zu erstellen
    if (saved) {
        const channel = await guild.channels.fetch(saved.channel_id).catch(() => null);
        if (channel) {
            const message = await channel.messages.fetch(saved.message_id).catch(() => null);
            if (message) {
                await message.edit({ embeds });
            } else {
                const newMessage = await channel.send({ embeds });
                db.prepare('UPDATE bot_guide SET message_id = ? WHERE guild_id = ?').run(newMessage.id, guild.id);
            }
            return interaction.editReply({ content: `✅ Der Guide in ${channel} wurde aktualisiert.` });
        }
    }

    const category = interaction.options.getChannel('kategorie');
    const name = interaction.options.getString('name') || '📖・bot-guide';

    // Alle dürfen lesen, nur der Bot darf schreiben
    const channel = await guild.channels.create({
        name,
        type: ChannelType.GuildText,
        parent: category?.id ?? null,
        topic: 'Alle Funktionen des Bots mit Anleitung. Nur der Bot schreibt hier.',
        permissionOverwrites: [
            {
                id: guild.roles.everyone.id,
                allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
                deny: [
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.AddReactions,
                    PermissionFlagsBits.CreatePublicThreads,
                    PermissionFlagsBits.CreatePrivateThreads,
                    PermissionFlagsBits.SendMessagesInThreads,
                ],
            },
            {
                id: interaction.client.user.id,
                allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.EmbedLinks,
                    PermissionFlagsBits.ReadMessageHistory,
                ],
            },
        ],
    });

    const message = await channel.send({ embeds });

    db.prepare('INSERT OR REPLACE INTO bot_guide (guild_id, channel_id, message_id) VALUES (?, ?, ?)')
        .run(guild.id, channel.id, message.id);

    await interaction.editReply({
        content: `✅ ${channel} wurde erstellt. Führe den Befehl erneut aus, um den Guide nach Änderungen zu aktualisieren.`,
    });
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup-bot-guide')
        .setDescription('Erstellt den Bot-Guide-Kanal oder aktualisiert den bestehenden Guide')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addChannelOption(option =>
            option.setName('kategorie')
                .setDescription('Optional: In welcher Kategorie soll der Kanal erstellt werden?')
                .addChannelTypes(ChannelType.GuildCategory)
                .setRequired(false))
        .addStringOption(option =>
            option.setName('name')
                .setDescription('Optional: Name des Kanals (Standard: 📖・bot-guide)')
                .setMaxLength(100)
                .setRequired(false)),

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });

        try {
            await createOrUpdateGuide(interaction);
        } catch (error) {
            console.error(`Fehler beim Bot-Guide (Guild ${interaction.guild.id}): ${error}`);
            await interaction.editReply({ content: '❌ Das hat nicht geklappt. Hat der Bot das Recht "Kanäle verwalten"?' });
        }
    },
};
