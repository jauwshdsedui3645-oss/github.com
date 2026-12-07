const fs = require("fs");
const path = require("path");
const os = require("os");
const ffmpeg = require("fluent-ffmpeg");
const { downloadMediaMessage } = require("@whiskeysockets/baileys");
const {
  extractMediaMessage,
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
const MAX_STICKER_BYTES = 500 * 1024;
const PACK_NAME = "Alya Kujou";

function probeDuration(filePath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) return reject(err);
      resolve(Number(metadata?.format?.duration || 0));
    });
  });
}

function convertToWebp(inputPath, outputPath, isVideo, fps = 12, quality = 50) {
  return new Promise((resolve, reject) => {
    const cmd = ffmpeg(inputPath);
    if (isVideo) {
      cmd
        .setStartTime(0)
        .setDuration(MAX_STICKER_DURATION)
        .outputOptions([
          "-vcodec libwebp",
          `-vf fps=${fps},scale=512:512:force_original_aspect_ratio=increase:flags=lanczos,crop=512:512`,
          "-loop 0",
          "-preset default",
          `-q:v ${quality}`,
          "-an",
          "-fps_mode passthrough",
        ]);
    } else {
      cmd.outputOptions([
        "-vcodec libwebp",
        "-vf scale=512:512:force_original_aspect_ratio=increase:flags=lanczos,crop=512:512",
        "-q:v 85",
      ]);
    }
    cmd
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", (err) => reject(err))
      .run();
  });
}

module.exports = {
  name: "s",
  aliases: ["sticker", "stiker"],
  description: "Convierte una imagen o video (máx. 15s) en sticker sin bordes",
  async execute({ sock, msg, from, sender }) {
    const media = extractMediaMessage(msg);

    if (!media) {
      await sock.sendMessage(
        from,
        { text: "🌸 Envía o responde a una *imagen* o *video* con `/s`." },
        { quoted: msg }
      );
      return;
    }

    if (media.type === "video" && media.seconds > MAX_INPUT_DURATION) {
      await sock.sendMessage(
        from,
        { text: `⏱️ El video dura *${media.seconds}s*. El máximo permitido es de *15 segundos*.` },
        { quoted: msg }
      );
      return;
    }

    await sock.sendMessage(from, { react: { text: "⏳", key: msg.key } }).catch(() => {});

    const tempId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const ext = media.type === "video" ? "mp4" : "jpg";
    const inputPath = path.join(os.tmpdir(), `s_in_${tempId}.${ext}`);
    const outputPath = path.join(os.tmpdir(), `s_out_${tempId}.webp`);

    try {
      const buffer = await downloadMediaMessage(
        media,
        "buffer",
        {},
        { logger: sock.logger, reuploadRequest: sock.updateMediaMessage }
      );

      fs.writeFileSync(inputPath, buffer);

      if (media.type === "video") {
        const duration = await probeDuration(inputPath);
        if (duration > MAX_INPUT_DURATION) {
          await sock.sendMessage(
            from,
            { text: `⏱️ El video dura *${duration.toFixed(2)}s*. El máximo permitido es de *15 segundos*.` },
            { quoted: msg }
          );
          await sock.sendMessage(from, { react: { text: "❌", key: msg.key } }).catch(() => {});
          return;
        }
      }

      await convertToWebp(inputPath, outputPath, media.type === "video", 12, 50);
      let rawWebp = fs.readFileSync(outputPath);

      if (media.type === "video" && rawWebp.length > MAX_STICKER_BYTES) {
        await convertToWebp(inputPath, outputPath, true, 7, 30);
        rawWebp = fs.readFileSync(outputPath);
      }

      const userTag = getUserTag(msg, sender);
      const finalSticker = await addStickerExif(rawWebp, PACK_NAME, userTag);

      await sock.sendMessage(from, { sticker: finalSticker }, { quoted: msg });
      await sock.sendMessage(from, { react: { text: "✅", key: msg.key } }).catch(() => {});
    } catch (err) {
      console.error("Error en /s:", err);
      await sock.sendMessage(
        from,
        { text: "❌ No pude crear el sticker. Intenta con otra imagen o video." },
        { quoted: msg }
      );
    } finally {
      if (fs.existsSync(inputPath)) try { fs.unlinkSync(inputPath); } catch (_) {}
      if (fs.existsSync(outputPath)) try { fs.unlinkSync(outputPath); } catch (_) {}
    }
  },
};
