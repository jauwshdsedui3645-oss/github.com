const { cleanNumber, extractTargetUser } = require("../../utils/helpers");

module.exports = {
  name: "unmute",
  aliases: ["desilenciar"],
  description: "Quita el silencio a un usuario para que pueda volver a escribir en el grupo.",
  async execute({ sock, msg, from, args, mutedUsers }) {
    const target = extractTargetUser(msg, args);
    if (!target) {
      await sock.sendMessage(
        from,
        { text: "「 ✧ 𝐔𝐬𝐨 𝐝𝐞 /𝐮𝐧𝐦𝐮𝐭𝐞 ✧ 」\n_Menciona al usuario (`@usuario`) o responde a su mensaje con `/unmute`._" },
        { quoted: msg }
      );
      return;
    }

    const targetNum = cleanNumber(target);
    const groupMuted = mutedUsers.get(from);

    if (!groupMuted || !groupMuted.has(targetNum)) {
      await sock.sendMessage(
        from,
        {
          text: `「 ✧ 𝐀𝐯𝐢𝐬𝐨 ✧ 」\n_(・ω・) @${targetNum} no estaba silenciado en este grupo._`,
          mentions: [target],
        },
        { quoted: msg }
      );
      return;
    }

    groupMuted.delete(targetNum);

    await sock.sendMessage(
      from,
      {
        text:
          `「 ✧ 𝐒𝐢𝐥𝐞𝐧𝐜𝐢𝐨 𝐑𝐞𝐦𝐨𝐯𝐢𝐝𝐨 ✧ 」\n` +
          `_(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧ *@${targetNum}* ya puede volver a enviar mensajes en el grupo._`,
        mentions: [target],
      },
      { quoted: msg }
    );
  },
};
