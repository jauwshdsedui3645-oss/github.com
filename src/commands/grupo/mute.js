const { cleanNumber, isGroupAdmin, extractTargetUser } = require("../../utils/helpers");

module.exports = {
  name: "mute",
  aliases: ["silenciar"],
  description: "Silencia a un usuario y elimina automáticamente todos sus mensajes hasta usar /unmute.",
  async execute({ sock, msg, from, args, mutedUsers }) {
    const botIsAdmin = await isGroupAdmin(sock, from, sock.user?.id);
    if (!botIsAdmin) {
      await sock.sendMessage(
        from,
        { text: "「 ✧ 𝐄𝐫𝐫𝐨𝐫 ✧ 」\n_(｡•́︿•̀｡) Necesito ser *administrador* del grupo para poder eliminar los mensajes del usuario silenciado._" },
        { quoted: msg }
      );
      return;
    }

    const target = extractTargetUser(msg, args);
    if (!target) {
      await sock.sendMessage(
        from,
        { text: "「 ✧ 𝐔𝐬𝐨 𝐝𝐞 /𝐦𝐮𝐭𝐞 ✧ 」\n_Menciona a un usuario (`@usuario`) o responde a su mensaje con `/mute`._" },
        { quoted: msg }
      );
      return;
    }

    const targetNum = cleanNumber(target);
    if (targetNum === cleanNumber(sock.user?.id)) return;

    const targetIsAdmin = await isGroupAdmin(sock, from, target);
    if (targetIsAdmin) {
      await sock.sendMessage(
        from,
        { text: "「 ✧ 𝐀𝐯𝐢𝐬𝐨 ✧ 」\n_(｀・ω・´) No se puede silenciar a un administrador del grupo._" },
        { quoted: msg }
      );
      return;
    }

    if (!mutedUsers.has(from)) mutedUsers.set(from, new Set());
    mutedUsers.get(from).add(targetNum);

    await sock.sendMessage(
      from,
      {
        text:
          `「 ✧ 𝐔𝐬𝐮𝐚𝐫𝐢𝐨 𝐒𝐢𝐥𝐞𝐧𝐜𝐢𝐚𝐝𝐨 ✧ 」\n` +
          `_(－_－) zzZ *@${targetNum}* ha sido silenciado.\n` +
          `_Todos sus mensajes serán eliminados automáticamente hasta que un admin use \`/unmute\`._`,
        mentions: [target],
      },
      { quoted: msg }
    );
  },
};
