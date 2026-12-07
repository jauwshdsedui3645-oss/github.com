const { cleanNumber, isGroupAdmin, extractTargetUser } = require("../../utils/helpers");

module.exports = {
  name: "ban",
  aliases: ["kick", "expulsar"],
  description: "Expulsa del grupo al usuario que menciones o al que le respondas un mensaje.",
  async execute({ sock, msg, from, args }) {
    const botId = sock.user?.id;
    const botIsAdmin = await isGroupAdmin(sock, from, botId);

    if (!botIsAdmin) {
      await sock.sendMessage(
        from,
        { text: "「 ✧ 𝐄𝐫𝐫𝐨𝐫 ✧ 」\n_(｡•́︿•̀｡) Necesito ser *administrador* del grupo para poder expulsar miembros._" },
        { quoted: msg }
      );
      return;
    }

    const target = extractTargetUser(msg, args);
    if (!target) {
      await sock.sendMessage(
        from,
        { text: "「 ✧ 𝐔𝐬𝐨 𝐝𝐞 /𝐛𝐚𝐧 ✧ 」\n_Menciona a un usuario (`@usuario`) o responde a su mensaje con `/ban`._" },
        { quoted: msg }
      );
      return;
    }

    if (cleanNumber(target) === cleanNumber(botId)) {
      await sock.sendMessage(from, { text: "_(・_・;) No puedo expulsarme a mí misma._" }, { quoted: msg });
      return;
    }

    const targetIsAdmin = await isGroupAdmin(sock, from, target);
    if (targetIsAdmin) {
      await sock.sendMessage(
        from,
        { text: "「 ✧ 𝐀𝐯𝐢𝐬𝐨 ✧ 」\n_(｀・ω・´) No puedo expulsar a otro administrador del grupo._" },
        { quoted: msg }
      );
      return;
    }

    await sock.groupParticipantsUpdate(from, [target], "remove");
    await sock.sendMessage(
      from,
      {
        text: `「 ✧ 𝐔𝐬𝐮𝐚𝐫𝐢𝐨 𝐄𝐱𝐩𝐮𝐥𝐬𝐚𝐝𝐨 ✧ 」\n_(ノಠ益ಠ)ノ彡┻━┻ @${cleanNumber(target)} ha sido eliminado del grupo._`,
        mentions: [target],
      },
      { quoted: msg }
    );
  },
};
