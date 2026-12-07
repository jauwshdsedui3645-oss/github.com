const config = require("../config/config");
const WebP = require("node-webpmux");

function cleanNumber(jidOrNumber = "") {
  return String(jidOrNumber)
    .split("@")[0]
    .split(":")[0]
    .replace(/\D/g, "");
}

function isOwner(senderJid, botJid, msgKey = {}) {
  if (msgKey.fromMe) return true;
  const senderNum = cleanNumber(senderJid);
  const ownerNum = cleanNumber(config.ownerNumber);
  const selfNum = cleanNumber(botJid);

  return (ownerNum && senderNum === ownerNum) || (selfNum && senderNum === selfNum);
}

async function isGroupAdmin(sock, groupJid, userJid) {
  try {
    const metadata = await sock.groupMetadata(groupJid);
    const userNum = cleanNumber(userJid);
    const participant = metadata.participants.find(
      (p) => cleanNumber(p.id) === userNum || cleanNumber(p.jid) === userNum
    );
    return Boolean(participant && (participant.admin === "admin" || participant.admin === "superadmin"));
  } catch (_) {
    return false;
  }
}

function unwrapMessage(message) {
  let msg = message;
  while (
    msg?.ephemeralMessage?.message ||
    msg?.viewOnceMessage?.message ||
    msg?.viewOnceMessageV2?.message ||
    msg?.viewOnceMessageV2Extension?.message ||
    msg?.documentWithCaptionMessage?.message
  ) {
    msg =
      msg.ephemeralMessage?.message ||
      msg.viewOnceMessage?.message ||
      msg.viewOnceMessageV2?.message ||
      msg.viewOnceMessageV2Extension?.message ||
      msg.documentWithCaptionMessage?.message;
  }
  return msg;
}

function extractText(message) {
  const unwrapped = unwrapMessage(message);
  if (!unwrapped) return "";
  return (
    unwrapped.conversation ||
    unwrapped.extendedTextMessage?.text ||
    unwrapped.imageMessage?.caption ||
    unwrapped.videoMessage?.caption ||
    unwrapped.documentMessage?.caption ||
    ""
  ).trim();
}

function getQuotedContext(msg) {
  const unwrapped = unwrapMessage(msg?.message);
  if (!unwrapped) return null;

  const contextInfo =
    unwrapped.extendedTextMessage?.contextInfo ||
    unwrapped.imageMessage?.contextInfo ||
    unwrapped.videoMessage?.contextInfo ||
    unwrapped.audioMessage?.contextInfo ||
    unwrapped.stickerMessage?.contextInfo;

  if (!contextInfo?.quotedMessage || !contextInfo?.stanzaId) return null;

  const quoted = unwrapMessage(contextInfo.quotedMessage);
  const quotedKey = {
    remoteJid: msg.key.remoteJid,
    fromMe: false,
    id: contextInfo.stanzaId,
    participant: msg.key.remoteJid.endsWith("@g.us") ? contextInfo.participant : undefined,
  };

  return { quoted, quotedKey, participant: contextInfo.participant };
}

function extractTargetUser(msg, args = []) {
  const unwrapped = unwrapMessage(msg?.message);
  const mentioned = unwrapped?.extendedTextMessage?.contextInfo?.mentionedJid;
  if (Array.isArray(mentioned) && mentioned.length > 0) return mentioned[0];

  const ctx = getQuotedContext(msg);
  if (ctx?.participant) return ctx.participant;

  if (args[0]) {
    const num = cleanNumber(args[0]);
    if (num.length >= 7) return `${num}@s.whatsapp.net`;
  }
  return null;
}

function extractMediaMessage(msg) {
  const unwrapped = unwrapMessage(msg?.message);
  if (!unwrapped) return null;

  if (unwrapped.videoMessage) {
    return {
      type: "video",
      key: msg.key,
      message: { videoMessage: unwrapped.videoMessage },
      seconds: Number(unwrapped.videoMessage.seconds || 0),
    };
  }
  if (unwrapped.imageMessage) {
    return {
      type: "image",
      key: msg.key,
      message: { imageMessage: unwrapped.imageMessage },
      seconds: 0,
    };
  }

  const ctx = getQuotedContext(msg);
  if (ctx?.quoted?.videoMessage) {
    return {
      type: "video",
      key: ctx.quotedKey,
      message: { videoMessage: ctx.quoted.videoMessage },
      seconds: Number(ctx.quoted.videoMessage.seconds || 0),
    };
  }
  if (ctx?.quoted?.imageMessage) {
    return {
      type: "image",
      key: ctx.quotedKey,
      message: { imageMessage: ctx.quoted.imageMessage },
      seconds: 0,
    };
  }

  return null;
}

function extractVideoMessage(msg) {
  const media = extractMediaMessage(msg);
  return media?.type === "video" ? media : null;
}

function extractAudioAndSticker(msg) {
  const unwrapped = unwrapMessage(msg?.message);
  const ctx = getQuotedContext(msg);
  if (!unwrapped || !ctx?.quoted) return null;

  if (unwrapped.audioMessage && ctx.quoted.stickerMessage) {
    return {
      audio: { key: msg.key, message: { audioMessage: unwrapped.audioMessage }, seconds: Number(unwrapped.audioMessage.seconds || 0) },
      sticker: { key: ctx.quotedKey, message: { stickerMessage: ctx.quoted.stickerMessage } },
    };
  }
  if (unwrapped.stickerMessage && ctx.quoted.audioMessage) {
    return {
      sticker: { key: msg.key, message: { stickerMessage: unwrapped.stickerMessage } },
      audio: { key: ctx.quotedKey, message: { audioMessage: ctx.quoted.audioMessage }, seconds: Number(ctx.quoted.audioMessage.seconds || 0) },
    };
  }
  return null;
}

function getUserTag(msg, sender) {
  const rawName = (msg.pushName || "").trim();
  if (rawName) {
    const clean = rawName.replace(/\s+/g, "");
    return clean.startsWith("@") ? clean : `@${clean}`;
  }
  return `@${cleanNumber(sender) || "usuario"}`;
}

// Etiqueta en una sola línea para que WhatsApp no la corte:
// Alya Kujou · @usuario | Creador: +58 04146278396
async function addStickerExif(webpBuffer, packname, authorTag) {
  const img = new WebP.Image();
  await img.load(webpBuffer);

  const publisherText = `${authorTag} | Creador: ${config.ownerContact || "+58 04146278396"}`;

  const json = {
    "sticker-pack-id": "com.alyakujou.stickers",
    "sticker-pack-name": packname || "Alya Kujou",
    "sticker-pack-publisher": publisherText,
    emojis: ["✧", "♡"],
  };

  const exifAttr = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
  ]);
  const jsonBuffer = Buffer.from(JSON.stringify(json), "utf8");
  const exif = Buffer.concat([exifAttr, jsonBuffer]);
  exif.writeUIntLE(jsonBuffer.length, 14, 4);

  img.exif = exif;
  return await img.save(null);
}

module.exports = {
  cleanNumber,
  isOwner,
  isGroupAdmin,
  unwrapMessage,
  extractText,
  extractTargetUser,
  extractMediaMessage,
  extractVideoMessage,
  extractAudioAndSticker,
  getUserTag,
  addStickerExif,
};
