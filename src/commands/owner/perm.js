const fs = require("fs");
const path = require("path");
const config = require("../../config/config");

const dataDir = path.join(__dirname, "..", "..", "..", "data");
const modeFile = path.join(dataDir, "botMode.json");

function saveMode(selfMode) {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  fs.writeFileSync(modeFile, JSON.stringify({ selfMode }, null, 2));
}

module.exports = {
  name: "perm",
  aliases: ["modo", "mode"],
  description: "Cambia los permisos del bot: /perm me (solo creador) o /perm all (todos los usuarios).",
  async execute({ sock, msg, from, args }) {
    const option = (args[0] || "").toLowerCase();

    if (option === "me" || option === "yo" || option === "private") {
      config.selfMode = true;
      saveMode(true);

      await sock.sendMessage(
        from,
        {
          text:
            `╭──〔 ✧ 𝐌𝐨𝐝𝐨 𝐏𝐫𝐢𝐯𝐚𝐝𝐨 ✧ 〕──╮\n` +
            `│  (｀・ω・´)\n` +
            `│  *Permisos:* \`ME\` (Solo Creador)\n` +
            `│  _Ahora solo responderé a tus comandos._\n` +
            `╰───────────────────────╯`,
        },
        { quoted: msg }
      );
      return;
    }

    if (option === "all" || option === "todos" || option === "public") {
      config.selfMode = false;
      saveMode(false);

      await sock.sendMessage(
        from,
        {
          text:
            `╭──〔 ✧ 𝐌𝐨𝐝𝐨 𝐏ú𝐛𝐥𝐢𝐜𝐨 ✧ 〕──╮\n` +
            `│  (ﾉ◕ヮ◕)ﾉ*:･ﾟ✧\n` +
            `│  *Permisos:* \`ALL\` (Todos)\n` +
            `│  _Ahora responderé a todos los usuarios (manteniendo los comandos de admin y creador protegidos)._\n` +
            `╰───────────────────────╯`,
        },
        { quoted: msg }
      );
      return;
    }

    const currentStatus = config.selfMode ? "ME (Solo Creador)" : "ALL (Todos)";
    await sock.sendMessage(
      from,
      {
        text:
          `「 ✧ 𝐏𝐞𝐫𝐦𝐢𝐬𝐨𝐬 𝐝𝐞𝐥 𝐁𝐨𝐭 ✧ 」\n\n` +
          `*Estado actual:* \`${currentStatus}\`\n\n` +
          `◈ \`${config.prefix}perm me\` — _Solo tú puedes usar el bot._\n` +
          `◈ \`${config.prefix}perm all\` — _Todos pueden usar el bot._`,
      },
      { quoted: msg }
    );
  },
};
