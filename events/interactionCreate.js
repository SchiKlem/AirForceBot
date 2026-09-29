const {
  Events,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require("discord.js");
const db = require("../database.js");
const { buildSkinsPage } = require("../skinsView.js");

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    // Slash-Befehle
    if (interaction.isChatInputCommand()) {
      const command = interaction.client.commands.get(interaction.commandName);

      if (!command) {
        console.error(`Kein Befehl gefunden für ${interaction.commandName}.`);
        return;
      }

      try {
        await command.execute(interaction);
      } catch (error) {
        console.error(error);
        await interaction.reply({
          content: "Beim Ausführen dieses Befehls ist ein Fehler aufgetreten!",
          ephemeral: true,
        });
      }
      return;
    }

    // "Regeln akzeptiert"-Button
    if (interaction.isButton() && interaction.customId === "accept_rules") {
      const getConfig = db.prepare(
        "SELECT * FROM verify_config WHERE guild_id = ?",
      );
      const config = getConfig.get(interaction.guild.id);

      if (!config || !config.verify_role_id) {
        return interaction.reply({
          content: "❌ Für diesen Button ist keine Rolle eingerichtet.",
          ephemeral: true,
        });
      }

      if (interaction.member.roles.cache.has(config.verify_role_id)) {
        return interaction.reply({
          content: "✅ Du hast diese Rolle bereits!",
          ephemeral: true,
        });
      }

      try {
        await interaction.member.roles.add(config.verify_role_id);
        await interaction.reply({
          content:
            "✅ Danke! Du hast jetzt Zugriff auf alle relevanten Kanäle.",
          ephemeral: true,
        });
      } catch (error) {
        console.error(error);
        await interaction.reply({
          content:
            "❌ Ich konnte dir die Rolle nicht geben. Sag einem Admin Bescheid.",
          ephemeral: true,
        });
      }
      return;
    }

    // Panel-Button: "Skin hinzufügen" -> öffnet Formular
    if (interaction.isButton() && interaction.customId === "skin_panel_add") {
      const modal = new ModalBuilder()
        .setCustomId("skin_add_modal")
        .setTitle("Neuen Skin hinzufügen");

      const nameInput = new TextInputBuilder()
        .setCustomId("skin_name")
        .setLabel("Name des Skins")
        .setStyle(TextInputStyle.Short)
        .setMaxLength(80)
        .setRequired(true);

      const dinoInput = new TextInputBuilder()
        .setCustomId("skin_dino")
        .setLabel("Von welchem Dino ist der Skin?")
        .setStyle(TextInputStyle.Short)
        .setMaxLength(50)
        .setRequired(true);

      const codeInput = new TextInputBuilder()
        .setCustomId("skin_code")
        .setLabel("Skin-Code")
        .setStyle(TextInputStyle.Paragraph)
        .setMaxLength(4000)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(nameInput),
        new ActionRowBuilder().addComponents(dinoInput),
        new ActionRowBuilder().addComponents(codeInput),
      );

      return interaction.showModal(modal);
    }

    // Panel-Button: "Skins anzeigen"
    if (interaction.isButton() && interaction.customId === "skin_panel_list") {
      return interaction.reply({ ...buildSkinsPage(0), ephemeral: true });
    }

    // Formular abgeschickt -> Skin speichern
    if (
      interaction.isModalSubmit() &&
      interaction.customId === "skin_add_modal"
    ) {
      const name = interaction.fields.getTextInputValue("skin_name").trim();
      const dino = interaction.fields.getTextInputValue("skin_dino").trim();
      const code = interaction.fields.getTextInputValue("skin_code").trim();

      const existing = db
        .prepare("SELECT * FROM skins WHERE skin_name = ? COLLATE NOCASE")
        .get(name);
      if (existing) {
        return interaction.reply({
          content: `❌ Für **${name}** gibt es schon einen Code.`,
          ephemeral: true,
        });
      }

      db.prepare(
        "INSERT INTO skins (user_id, skin_name, skin_code, dino_type) VALUES (?, ?, ?, ?)",
      ).run(interaction.user.id, name, code, dino);

      return interaction.reply({
        content: `✅ **${name}** (${dino}) wurde hinzugefügt! Zu finden über den "Skins anzeigen"-Button.`,
        ephemeral: true,
      });
    }

    // Skin aus dem Dropdown ausgewählt
    if (
      interaction.isStringSelectMenu() &&
      interaction.customId.startsWith("skin_select_")
    ) {
      const skinId = interaction.values[0];
      const skin = db.prepare("SELECT * FROM skins WHERE id = ?").get(skinId);

      if (!skin) {
        return interaction.reply({
          content: "❌ Dieser Skin wurde nicht gefunden (evtl. gelöscht).",
          ephemeral: true,
        });
      }

      let addedBy = "einem Server-Mitglied";
      try {
        const user = await interaction.client.users.fetch(skin.user_id);
        addedBy = user.username;
      } catch {
        // Egal, dann bleibt der Standardtext
      }

      const safeCode =
        skin.skin_code.length > 3800
          ? skin.skin_code.slice(0, 3800) + "…"
          : skin.skin_code;

      const embed = new EmbedBuilder()
        .setColor("#8B0000")
        .setTitle(`🦖 ${skin.skin_name}`)
        .setDescription(
          `\`\`\`${safeCode}\`\`\`\nTippe/klicke auf den Code, um ihn zu markieren, und kopiere ihn.`,
        )
        .addFields({
          name: "Dino",
          value: skin.dino_type || "Unbekannt",
          inline: true,
        })
        .setFooter({ text: `Hinzugefügt von ${addedBy}` });

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // Blättern durch die Skin-Seiten
    if (
      interaction.isButton() &&
      interaction.customId.startsWith("skins_page_")
    ) {
      const page = parseInt(
        interaction.customId.replace("skins_page_", ""),
        10,
      );
      return interaction.update(buildSkinsPage(page));
    }
  },
};
