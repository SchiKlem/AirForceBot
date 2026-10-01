const { ContextMenuCommandBuilder, ApplicationCommandType } = require('discord.js');
const db = require('../../database.js');
const { buildQuoteMessage, isImage, postToWall, saveQuote } = require('../../quotes.js');

module.exports = {
    // Rechtsklick auf eine Nachricht -> Apps -> "Zitat speichern"
    data: new ContextMenuCommandBuilder()
        .setName('Zitat speichern')
        .setType(ApplicationCommandType.Message),

    async execute(interaction) {
        const message = interaction.targetMessage;
        const hasImage = message.attachments.some(isImage);

        if (!message.content && !hasImage) {
            return interaction.reply({ content: '❌ Diese Nachricht hat keinen Text und kein Bild, das man zitieren könnte.', ephemeral: true });
        }

        const existing = db.prepare('SELECT id FROM quotes WHERE guild_id = ? AND message_id = ?')
            .get(interaction.guild.id, message.id);
        if (existing) {
            return interaction.reply({ content: `📌 Diese Nachricht ist schon gespeichert, als **Zitat #${existing.id}**.`, ephemeral: true });
        }

        const savedByName = interaction.member.displayName;
        const quote = saveQuote({
            guild_id: interaction.guild.id,
            channel_id: message.channelId,
            message_id: message.id,
            author_id: message.author.id,
            author_name: message.member?.displayName ?? message.author.displayName,
            content: message.content,
            has_image: hasImage ? 1 : 0,
            created_at: message.createdTimestamp,
            saved_by_id: interaction.user.id,
            saved_by_name: savedByName,
        });

        // Mit Zitate-Wand: dort posten und nur kurz bestätigen. Ohne: direkt hier im Kanal zeigen
        await interaction.deferReply({ ephemeral: true });
        const posted = await postToWall(interaction.guild, quote, savedByName);
        if (posted) {
            return interaction.editReply({ content: `✅ Gespeichert als **Zitat #${quote.id}**: ${posted.url}` });
        }

        await interaction.editReply({ content: `✅ Gespeichert als **Zitat #${quote.id}**.` });
        await interaction.followUp({
            content: `📌 **${savedByName}** hat ein Zitat gespeichert:`,
            ...await buildQuoteMessage(interaction.guild, quote),
        });
    },
};
