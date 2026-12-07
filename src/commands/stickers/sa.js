const fs = require("fs");
const path = require("path");
const os = require("os");
const ffmpeg = require("fluent-ffmpeg");
const {
  downloadMediaMessage,
  prepareWAMessageMedia,
  generateMessageID,
  proto,
} = require("@whiskeysockets/baileys");
const protobuf = require("protobufjs");
const {
  extractVideoMessage,
  extractAudioAndSticker,
  getUserTag,
  addStickerExif,
} = require("../../utils/helpers");

const projectRoot = path.join(__dirname, "..", "..", "..");
const localFfmpeg = path.join(projectRoot, "ffmpeg.exe");
const localFfprobe = path.join(projectRoot, "ffprobe.exe");

if (fs.existsSync(localFfmpeg)) ffmpeg.setFfmpegPath(localFfmpeg);
if (fs.existsSync(localFfprobe)) ffmpeg.setFfprobePath(localFfprobe);

const MAX_STICKER_DURATION = 15;
const MAX_INPUT_DURATION = 16;
const MAX_STICKER_BYTES = 550 * 1024;
const PACK_NAME = "Alya Kujou";

function probeMedia(filePath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err);
      const duration = Number(metadata?.format?.duration || 0);
      const hasAudio = Array.isArray(metadata?.streams)
        ? metadata.streams.some((s) => s.codec_type === "audio")
        : false;
      resolve({ duration, hasAudio });
    });
  });
}

// Mantiene 18-20 FPS constantes y ajusta calidad para no repetir codificación en Render
function calculateFpsAndQuality(duration, sizeKb) {
  if (duration > 10) return { fps: 18, quality: 38 };
  if (sizeKb > 1500) return { fps: 18, quality: 45 };
  return { fps: 20, quality: 65 };
}

// Renderizado rápido: compression_level 1 + bilinear (3x-4x más veloz en CPU gratuita)
function buildAnimatedSticker(inputPath, outputPath, fps, quality, maxDuration) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .setStartTime(0)
      .setDuration(maxDuration)
      .outputOptions([
        "-vcodec libwebp",
        `-vf fps=${fps},scale=512:512:force_original_aspect_ratio=increase:flags=bilinear,crop=512:512`,
        "-loop 0",
        "-preset default",
        "-compression_level 1",
        `-q:v ${quality}`,
        "-an",
        "-fps_mode passthrough",
      ])
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", (err) => reject(err))
      .run();
  });
}

function extractAudioTrack(inputPath, audioOutputPath, maxDuration = MAX_STICKER_DURATION) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .setStartTime(0)
      .setDuration(maxDuration)
      .noVideo()
      .audioCodec("libopus")
      .audioFrequency(48000)
      .audioChannels(1)
      .audioBitrate("64k")
      .output(audioOutputPath)
      .on("end", () => resolve())
      .on("error", (err) => reject(err))
      .run();
  });
}

function buildSoundStickerPayload(stickerMessage, audioMessage, quotedMsg) {
  if (quotedMsg) {
    stickerMessage.contextInfo = {
      ...(stickerMessage.contextInfo || {}),
      stanzaId: quotedMsg.key.id,
      participant: quotedMsg.key.participant || quotedMsg.key.remoteJid,
      quotedMessage: quotedMsg.message,
    };
  }

  const baseStickerBytes = proto.Message.StickerMessage.encode(stickerMessage).finish();
  const audioBytes = proto.Message.AudioMessage.encode(audioMessage).finish();

  const extWriter = protobuf.Writer.create();
  extWriter.uint32((24 << 3) | 0).uint32(0);
  extWriter.uint32((26 << 3) | 2).bytes(audioBytes);
  const fullStickerBytes = Buffer.concat([baseStickerBytes, extWriter.finish()]);

  const innerMsgWriter = protobuf.Writer.create();
  innerMsgWriter.uint32((26 << 3) | 2).bytes(fullStickerBytes);
  const innerMsgBytes = innerMsgWriter.finish();

  const wrapperWriter = protobuf.Writer.create();
  wrapperWriter.uint32((1 << 3) | 2).bytes(innerMsgBytes);
  const wrapperBytes = wrapperWriter.finish();

  const rootMsg = proto.Message.create({});
  const originalEncode = proto.Message.encode;

  proto.Message.encode = function (message, writer) {
    const w = originalEncode.call(this, message, writer);
    if (message === rootMsg) {
      w.uint32((134 << 3) | 2).bytes(wrapperBytes);
    }
    return w;
  };

  return {
    rootMsg,
    restore: () => {
      proto.Message.encode = originalEncode;
    },
  };
}

function safeUnlink(filePath) {
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch (_) {}
  }
}
module.exports = {
  name: "sa",
  aliases: ["stickeraudio", "soundsticker"],
  description: "Crea un sticker animado con sonido fluido de hasta 15s (video máx. 16s)",
  async execute({ sock, msg, from, sender, args }) {
    const videoTarget = extractVideoMessage(msg);
    const pairTarget = !videoTarget ? extractAudioAndSticker(msg) : null;

    if (!videoTarget && !pairTarget) {
      await sock.sendMessage(
        from,
        {
          text:
            "「 ✧ 𝐔𝐬𝐨 𝐝𝐞 /𝐬𝐚 ✧ 」\n" +
            "◈ _Envía o responde a un *video* con `/sa` (duración máxima de 15 segundos)._\n" +
            "◈ _O responde a un *sticker* con un *audio* usando `/sa`._",
        },
        { quoted: msg }
      );
      return;
    }

    if (videoTarget && videoTarget.seconds > MAX_INPUT_DURATION) {
      await sock.sendMessage(
        from,
        {
          text: `「 ✧ 𝐋í𝐦𝐢𝐭𝐞 𝐝𝐞 𝐓𝐢𝐞𝐦𝐩𝐨 ✧ 」\n_(｡•́︿•̀｡) El video dura *${videoTarget.seconds}s*. El máximo permitido es de *15 segundos*._`,
        },
        { quoted: msg }
      );
      return;
    }

    await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } }).catch(() => {});

    const tempId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const tempDir = os.tmpdir();
    const inputPath = path.join(tempDir, `sa_in_${tempId}.mp4`);
    const stickerPath = path.join(tempDir, `sa_out_${tempId}.webp`);
    const rawAudioPath = path.join(tempDir, `sa_raw_${tempId}.ogg`);
    const audioPath = path.join(tempDir, `sa_aud_${tempId}.ogg`);

    try {
      let stickerBuffer;
      let audioBuffer = null;
      let finalDuration = 5;
      let isAnimated = true;

      if (pairTarget) {
        const [downloadedSticker, downloadedAudio] = await Promise.all([
          downloadMediaMessage(
            pairTarget.sticker,
            "buffer",
            {},
            { logger: sock.logger, reuploadRequest: sock.updateMediaMessage }
          ),
          downloadMediaMessage(
            pairTarget.audio,
            "buffer",
            {},
            { logger: sock.logger, reuploadRequest: sock.updateMediaMessage }
          ),
        ]);

        stickerBuffer = downloadedSticker;
        fs.writeFileSync(rawAudioPath, downloadedAudio);
        const audioMeta = await probeMedia(rawAudioPath);

        if (audioMeta.duration > MAX_INPUT_DURATION) {
          await sock.sendMessage(
            from,
            {
              text: `「 ✧ 𝐋í𝐦𝐢𝐭𝐞 𝐝𝐞 𝐓𝐢𝐞𝐦𝐩𝐨 ✧ 」\n_(｡•́︿•̀｡) El audio dura *${audioMeta.duration.toFixed(2)}s*. El máximo permitido es de *15 segundos*._`,
            },
            { quoted: msg }
          );
          await sock.sendMessage(from, { react: { text: "❌", key: msg.key } }).catch(() => {});
          return;
        }

        finalDuration = Math.min(
          MAX_STICKER_DURATION,
          Math.max(1, audioMeta.duration || pairTarget.audio.seconds || 5)
        );
        isAnimated = Boolean(pairTarget.sticker.message.stickerMessage?.isAnimated);

        await extractAudioTrack(rawAudioPath, audioPath, finalDuration);
        audioBuffer = fs.readFileSync(audioPath);

        const userTag = getUserTag(msg, sender);
        stickerBuffer = await addStickerExif(stickerBuffer, PACK_NAME, userTag);
      } else {
        const buffer = await downloadMediaMessage(
          videoTarget,
          "buffer",
          {},
          { logger: sock.logger, reuploadRequest: sock.updateMediaMessage }
        );

        fs.writeFileSync(inputPath, buffer);
        const { duration, hasAudio } = await probeMedia(inputPath);

        if (duration > MAX_INPUT_DURATION) {
          await sock.sendMessage(
            from,
            {
              text: `「 ✧ 𝐋í𝐦𝐢𝐭𝐞 𝐝𝐞 𝐓𝐢𝐞𝐦𝐩𝐨 ✧ 」\n_(｡•́︿•̀｡) El video dura *${duration.toFixed(2)}s*. El máximo permitido es de *15 segundos*._`,
            },
            { quoted: msg }
          );
          await sock.sendMessage(from, { react: { text: "❌", key: msg.key } }).catch(() => {});
          return;
        }

        const requestedSec = Number(args[0]);
        const baseDuration =
          requestedSec > 0 && requestedSec <= MAX_STICKER_DURATION
            ? Math.min(duration || requestedSec, requestedSec)
            : Math.min(duration || MAX_STICKER_DURATION, MAX_STICKER_DURATION);

        finalDuration = Math.max(1, baseDuration);

        const sizeKb = Math.max(1, Math.round(buffer.length / 1024));
        const { fps, quality } = calculateFpsAndQuality(finalDuration, sizeKb);

        // Procesa el sticker animado y el audio AL MISMO TIEMPO para mayor velocidad
        const [, extractedAudio] = await Promise.all([
          buildAnimatedSticker(inputPath, stickerPath, fps, quality, finalDuration),
          hasAudio
            ? extractAudioTrack(inputPath, audioPath, finalDuration).then(() => fs.readFileSync(audioPath))
            : Promise.resolve(null),
        ]);

        stickerBuffer = fs.readFileSync(stickerPath);
        audioBuffer = extractedAudio;

        if (stickerBuffer.length > MAX_STICKER_BYTES) {
          await buildAnimatedSticker(inputPath, stickerPath, 18, 25, finalDuration);
          stickerBuffer = fs.readFileSync(stickerPath);
        }

        const userTag = getUserTag(msg, sender);
        stickerBuffer = await addStickerExif(stickerBuffer, PACK_NAME, userTag);

        if (!hasAudio) {
          await sock.sendMessage(from, { sticker: stickerBuffer }, { quoted: msg });
          await sock.sendMessage(from, { react: { text: "✅", key: msg.key } }).catch(() => {});
          return;
        }
      }

      // Sube el sticker y el audio en paralelo a WhatsApp
      const [uploadedSticker, uploadedAudio] = await Promise.all([
        prepareWAMessageMedia(
          { sticker: stickerBuffer, isAnimated },
          { upload: sock.waUploadToServer }
        ),
        prepareWAMessageMedia(
          {
            audio: audioBuffer,
            mimetype: "audio/ogg; codecs=opus",
            ptt: false,
            seconds: Math.max(1, Math.round(finalDuration)),
          },
          { upload: sock.waUploadToServer }
        ),
      ]);

      const { rootMsg, restore } = buildSoundStickerPayload(
        uploadedSticker.stickerMessage,
        uploadedAudio.audioMessage,
        msg
      );

      try {
        await sock.relayMessage(from, rootMsg, {
          messageId: generateMessageID(),
        });
        await sock.sendMessage(from, { react: { text: "✅", key: msg.key } }).catch(() => {});
      } finally {
        restore();
      }
    } catch (err) {
      console.error("Error en /sa:", err);
      await sock.sendMessage(
        from,
        { text: "「 ✧ 𝐄𝐫𝐫𝐨𝐫 ✧ 」\n_(｡•́︿•̀｡) No pude crear el sticker con sonido. Intenta con otro video._" },
        { quoted: msg }
      );
    } finally {
      safeUnlink(inputPath);
      safeUnlink(stickerPath);
      safeUnlink(rawAudioPath);
      safeUnlink(audioPath);
    }
  },
};
