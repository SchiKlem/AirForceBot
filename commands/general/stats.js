const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { STATS } = require('../../stats.js');

const MEDALS = ['🥇', '🥈', '🥉', '4.', '5.'];

module.exports = {
    data: new SlashCommandBuilder()
        .setName('stats')
        .setDescription('Zeigt die Bestenlisten des Servers'),

    async execute(interaction) {
        await interaction.deferReply();
        const guild = interaction.guild;
        const members = await guild.members.fetch();

        const embed = new EmbedBuilder()
            .setColor('#8B0000')
            .setTitle(`📊 Stats von ${guild.name}`)
            .setFooter({ text: 'Nachrichten, Bilder und Voice-Zeit werden seit Einrichtung der Stats gezählt' });

        for (const stat of STATS) {
            if (stat.summary) {
                embed.setDescription(`${stat.emoji} **${stat.title}:** ${stat.summary(members)}`);
                continue;
            }

            const leaders = stat.leaders(guild, members, 5);
            embed.addFields({
                name: `${stat.emoji} ${stat.title}`,
                value: leaders.length
                    ? leaders.map((entry, i) => `${MEDALS[i]} ${entry.member} · ${entry.value}`).join('\n')
                    : 'Noch keine Daten',
                inline: true,
            });
        }

        await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
    },
};
