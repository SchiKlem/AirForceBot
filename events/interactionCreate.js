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
const { channelNamesToMentions } = require("../welcomeEmbed.js");
const { handleTempVoiceInteraction } = require("../tempVoice.js");
const { handleApplicationInteraction } = require("../applications.js");
const { handleQuoteInteraction } = require("../quotes.js");
const { handleGameInteraction } = require("../games.js");
const { handlePartnerInteraction } = require("../partners.js");
const { handleAnnouncementInteraction } = require("../announcements.js");
const { handleBirthdayInteraction } = require("../birthdays.js");
const { handleWheelInteraction } = require("../wheel.js");

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    // Alle Funktionen sind pro Server gespeichert, in DMs gibt es nichts zu tun
    if (!interaction.inGuild()) {
      if (interaction.isRepliable()) {
        await interaction.reply({
          content: "❌ Dieser Bot funktioniert nur auf Servern, nicht in DMs.",
          ephemeral: true,
        });
      }
      return;
    }

    // Nur mit "applications.commands" eingeladen: Befehle sind da, der Bot selbst aber nicht auf dem Server
    if (!interaction.inCachedGuild()) {
      if (interaction.isRepliable()) {
        await interaction.reply({
          content: "❌ Der Bot ist auf diesem Server nicht richtig eingeladen. Bitte neu einladen, mit den Scopes **bot** und **applications.commands**.",
          ephemeral: true,
        });
      }
      return;
    }

    // Vorschläge beim Tippen (z. B. Spiel-Auswahl bei /game-remove)
    if (interaction.isAutocomplete()) {
      const command = interaction.client.commands.get(interaction.commandName);
      try {
        await command?.autocomplete?.(interaction);
      } catch (error) {
        console.error(`Fehler bei der Autovervollständigung von ${interaction.commandName}: ${error}`);
      }
      return;
    }

    // Slash-Befehle und Rechtsklick-Befehle (z. B. "Zitat speichern")
    if (interaction.isChatInputCommand() || interaction.isContextMenuCommand()) {
      const command = interaction.client.commands.get(interaction.commandName);

      if (!command) {
        console.error(`Kein Befehl gefunden für ${interaction.commandName}.`);
        return;
      }

      try {
        await command.execute(interaction);
      } catch (error) {
        console.error(`Fehler bei /${interaction.commandName}:`, error);
        // Hat der Befehl schon geantwortet (z. B. deferReply), geht nur noch followUp
        const content = "Beim Ausführen dieses Befehls ist ein Fehler aufgetreten!";
        try {
          if (interaction.deferred || interaction.replied) {
            await interaction.followUp({ content, ephemeral: true });
          } else {
            await interaction.reply({ content, ephemeral: true });
          }
        } catch (replyError) {
          console.error(`Fehlermeldung konnte nicht gesendet werden: ${replyError}`);
        }
      }
      return;
    }

    // Steuerpanel der temporären Sprachkanäle (Buttons, Formulare, Auswahl)
    if (interaction.customId?.startsWith("tempvoice_")) {
      try {
        await handleTempVoiceInteraction(interaction);
      } catch (error) {
        console.error(`Fehler im Temp-Voice-Panel: ${error}`);
        const content = "❌ Das hat nicht geklappt. Hat der Bot die nötigen Rechte?";
        if (interaction.deferred) {
          await interaction.editReply({ content });
        } else if (!interaction.replied) {
          await interaction.reply({ content, ephemeral: true });
        }
      }
      return;
    }

    // Bewerbungssystem (Panel, Formular, Abstimmung, Entscheidung)
    if (interaction.customId?.startsWith("apply_")) {
      try {
        await handleApplicationInteraction(interaction);
      } catch (error) {
        console.error(`Fehler im Bewerbungssystem: ${error}`);
        const content = "❌ Das hat nicht geklappt. Hat der Bot die nötigen Rechte?";
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp({ content, ephemeral: true });
        } else {
          await interaction.reply({ content, ephemeral: true });
        }
      }
      return;
    }

    // Zitate ("Noch eins"-Button)
    if (interaction.customId?.startsWith("quote_")) {
      try {
        await handleQuoteInteraction(interaction);
      } catch (error) {
        console.error(`Fehler bei den Zitaten: ${error}`);
        const content = "❌ Das hat nicht geklappt.";
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp({ content, ephemeral: true });
        } else {
          await interaction.reply({ content, ephemeral: true });
        }
      }
      return;
    }

    // Spiele-Panel (Rolle an/aus)
    if (interaction.customId?.startsWith("game_")) {
      try {
        await handleGameInteraction(interaction);
      } catch (error) {
        console.error(`Fehler im Spiele-Panel: ${error}`);
        await interaction.reply({
          content: "❌ Ich konnte die Rolle nicht ändern. Sag einem Admin Bescheid (die Rolle muss unter der Bot-Rolle stehen).",
          ephemeral: true,
        });
      }
      return;
    }

    // Partner-Formular
    if (interaction.customId?.startsWith("partner_")) {
      try {
        await handlePartnerInteraction(interaction);
      } catch (error) {
        console.error(`Fehler beim Partner-System: ${error}`);
        const content = "❌ Das hat nicht geklappt. Hat der Bot die nötigen Rechte?";
        if (interaction.deferred || interaction.replied) {
          await interaction.editReply({ content });
        } else {
          await interaction.reply({ content, ephemeral: true });
        }
      }
      return;
    }

    // Ankündigungen (Formular, Vorschau, Senden)
    if (interaction.customId?.startsWith("announce_")) {
      try {
        await handleAnnouncementInteraction(interaction);
      } catch (error) {
        console.error(`Fehler bei der Ankündigung: ${error}`);
        const content = "❌ Das hat nicht geklappt. Hat der Bot die nötigen Rechte?";
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp({ content, ephemeral: true });
        } else {
          await interaction.reply({ content, ephemeral: true });
        }
      }
      return;
    }

    // Geburtstage (Eintragen, Austragen, Formular)
    if (interaction.customId?.startsWith("bday_")) {
      try {
        await handleBirthdayInteraction(interaction);
      } catch (error) {
        console.error(`Fehler bei den Geburtstagen: ${error}`);
        const content = "❌ Das hat nicht geklappt.";
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp({ content, ephemeral: true });
        } else {
          await interaction.reply({ content, ephemeral: true });
        }
      }
      return;
    }

    // Glücksrad (Drehen, Rad-Auswahl, Formulare)
    if (interaction.customId?.startsWith("wheel_")) {
      try {
        await handleWheelInteraction(interaction);
      } catch (error) {
        console.error(`Fehler beim Glücksrad: ${error}`);
        const content = "❌ Das hat nicht geklappt. Versuch es gleich nochmal.";
        if (interaction.deferred || interaction.replied) {
          await interaction.followUp({ content, ephemeral: true });
        } else {
          await interaction.reply({ content, ephemeral: true });
        }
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
      return interaction.reply({
        ...buildSkinsPage(interaction.guild.id, 0),
        ephemeral: true,
      });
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
        .prepare(
          "SELECT * FROM skins WHERE guild_id = ? AND skin_name = ? COLLATE NOCASE",
        )
        .get(interaction.guild.id, name);
      if (existing) {
        return interaction.reply({
          content: `❌ Für **${name}** gibt es schon einen Code.`,
          ephemeral: true,
        });
      }

      db.prepare(
        "INSERT INTO skins (guild_id, user_id, skin_name, skin_code, dino_type) VALUES (?, ?, ?, ?, ?)",
      ).run(interaction.guild.id, interaction.user.id, name, code, dino);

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
      const skin = db
        .prepare("SELECT * FROM skins WHERE id = ? AND guild_id = ?")
        .get(skinId, interaction.guild.id);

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
      return interaction.update(buildSkinsPage(interaction.guild.id, page));
    }

    // Formular von /setup-welcome-kanaele abgeschickt
    if (
      interaction.isModalSubmit() &&
      interaction.customId === "welcome_channels_modal"
    ) {
      const raw = interaction.fields
        .getTextInputValue("welcome_channels_text")
        .trim();
      const text = raw ? channelNamesToMentions(raw, interaction.guild) : null;

      db.prepare(
        `INSERT INTO server_config (guild_id, welcome_channels_text) VALUES (?, ?)
         ON CONFLICT(guild_id) DO UPDATE SET welcome_channels_text = excluded.welcome_channels_text`,
      ).run(interaction.guild.id, text);

      return interaction.reply({
        content: text
          ? `✅ Kanal-Liste gespeichert. So erscheint sie in der Willkommensnachricht:\n\n${text}\n\nTeste es mit \`/test-welcome\`.`
          : "✅ Die Kanal-Liste wird in der Willkommensnachricht nicht mehr angezeigt.",
        ephemeral: true,
      });
    }
  },
};
