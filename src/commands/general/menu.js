const config = require("../../config/config");
const { getUserTag } = require("../../utils/helpers");

const CATEGORY_TITLES = {
  general: "「 ✧ 𝐆𝐄𝐍𝐄𝐑𝐀𝐋 ✧ 」 (｡•̀ᴗ-)✧",
  stickers: "「 ✧ 𝐒𝐓𝐈𝐂𝐊𝐄𝐑𝐒 ✧ 」 (ﾉ◕ヮ◕)ﾉ*:･ﾟ✧",
  grupo: "「 ✧ 𝐆𝐑𝐔𝐏𝐎 · 𝐀𝐃𝐌𝐈𝐍𝐒 ✧ 」 (｀・ω・´)",
  owner: "「 ✧ 𝐂𝐑𝐄𝐀𝐃𝐎𝐑 ✧ 」 (★^O^★)",
};

module.exports = {
  name: "menu",
  aliases: ["help", "ayuda", "comandos"],
  description: "Muestra la lista completa de comandos con una nota explicativa de su función.",
  async execute({ sock, msg, from, sender }) {
    const { commands } = require("../../handlers/messageHandler");
    const userTag = getUserTag(msg, sender);

    const grouped = {};
    const seen = new Set();

    for (const cmd of commands.values()) {
      if (seen.has(cmd.name)) continue;
      seen.add(cmd.name);

      const cat = (cmd.category || "general").toLowerCase();
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(cmd);
    }

    let menuText =
      `╭━━━〔 ✧ *${config.botName || "𝐀𝐥𝐲𝐚 𝐊𝐮𝐣𝐨𝐮"}* ✧ 〕━━━╮\n` +
      `┃  (◕‿◕✿) *Hola, ${userTag}*\n` +
      `┃  *Prefijo:* \`${config.prefix}\`\n` +
      `┃  *Creador:* ${config.ownerContact || "+58 04146278396"}\n` +
      `╰━━━━━━━━━━━━━━━━━━━━━━╯\n\n`;

    for (const [category, cmds] of Object.entries(grouped)) {
      const header = CATEGORY_TITLES[category] || `「 ✧ *${category.toUpperCase()}* ✧ 」`;
      menuText += `${header}\n`;

      for (const c of cmds) {
        menuText += `  ◈ *\`${config.prefix}${c.name}\`*\n`;
        menuText += `     _Nota: ${c.description || "Sin descripción."}_\n`;
      }
      menuText += `\n`;
    }

    menuText += `_✧ Usa \`${config.prefix}help\` o \`${config.prefix}menu\` en cualquier momento._`;

    await sock.sendMessage(from, { text: menuText.trim() }, { quoted: msg });
  },
};
