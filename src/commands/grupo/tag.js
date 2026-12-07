const { unwrapMessage } = require("../../utils/helpers");

module.exports = {
  name: "tag",
  aliases: ["hidetag", "todos", "all"],
  description: "Menciona a todos los integrantes del grupo con el aviso o mensaje que escribas.",
  async execute({ sock, msg, from, args }) {
    const metadata = await sock.groupMetadata(from);
    const participants = metadata.participants.map((p) => p.id);

    const unwrapped = unwrapMessage(msg.message);
    const quotedText =
      unwrapped?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation ||
      unwrapped?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text ||
      "";

    const announcement = args.join(" ").trim() || quotedText || "¡Atención a todos los miembros del grupo!";

    await sock.sendMessage(
      from,
      {
        text: `「 ✧ 𝐀𝐯𝐢𝐬𝐨 𝐆𝐞𝐧𝐞𝐫𝐚𝐥 ✧ 」\n\n*${announcement}*`,
        mentions: participants,
      },
      { quoted: msg }
    );
  },
};
