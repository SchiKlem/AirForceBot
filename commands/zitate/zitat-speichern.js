const { ContextMenuCommandBuilder, ApplicationCommandType } = require('discord.js');
const db = require('../../database.js');
const { buildQuoteMessage, isImage } = require('../../quotes.js');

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

        const authorName = message.member?.displayName ?? message.author.displayName;
        const result = db.prepare(`
            INSERT INTO quotes (guild_id, channel_id, message_id, author_id, author_name, content, has_image, created_at, saved_by_id, saved_by_name, saved_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            interaction.guild.id, message.channelId, message.id,
            message.author.id, authorName, message.content, hasImage ? 1 : 0, message.createdTimestamp,
            interaction.user.id, interaction.member.displayName, Date.now(),
        );

        const quote = db.prepare('SELECT * FROM quotes WHERE id = ?').get(result.lastInsertRowid);
        const quoteMessage = await buildQuoteMessage(interaction.guild, quote);
        const announcement = `📌 **${interaction.member.displayName}** hat ein Zitat gespeichert:`;

        // Mit Zitate-Wand: dort posten und nur kurz bestätigen. Ohne: direkt hier im Kanal zeigen
        const config = db.prepare('SELECT * FROM quote_config WHERE guild_id = ?').get(interaction.guild.id);
        const wall = config && await interaction.guild.channels.fetch(config.channel_id).catch(() => null);

        if (wall) {
            try {
                const posted = await wall.send({ content: announcement, ...quoteMessage });
                return interaction.reply({ content: `✅ Gespeichert als **Zitat #${quote.id}**: ${posted.url}`, ephemeral: true });
            } catch (error) {
                console.error(`Zitat konnte nicht in die Zitate-Wand gepostet werden (Guild ${interaction.guild.id}): ${error}`);
            }
        }

        return interaction.reply({ content: announcement, ...quoteMessage });
    },
};
