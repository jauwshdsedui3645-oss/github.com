const fs = require("fs");
const path = require("path");

const modeFile = path.join(__dirname, "..", "..", "data", "botMode.json");
let savedSelfMode = false;

if (fs.existsSync(modeFile)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(modeFile, "utf8"));
    if (typeof parsed.selfMode === "boolean") {
      savedSelfMode = parsed.selfMode;
    }
  } catch (_) {}
}

module.exports = {
  ownerNumber: "584146278396",
  ownerContact: "+58 04146278396",
  prefix: "/",
  botName: "𝐀𝐥𝐲𝐚 𝐊𝐮𝐣𝐨𝐮",
  packName: "Alya Kujou",
  selfMode: savedSelfMode,
  deviceName: "Bot-Alya",
  sessionFolder: "./session",
};
