const fs = require("fs");
const path = require("path");
const config = require("../config/config");
const { isOwner, extractText } = require("../utils/helpers");

const commands = new Map();
const commandsBaseDir = path.join(__dirname, "..", "commands");

function loadCommands(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      loadCommands(fullPath);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      const cmd = require(fullPath);
      if (cmd && cmd.name) {
        cmd.category = path.basename(dir);
        commands.set(cmd.name.toLowerCase(), cmd);
        if (Array.isArray(cmd.aliases)) {
          for (const alias of cmd.aliases) {
            commands.set(alias.toLowerCase(), cmd);
          }
        }
      }
    }
  }
}

loadCommands(commandsBaseDir);

async function handleMessages(sock, upsert) {
  if (upsert.type !== "notify") return;

  for (const msg of upsert.messages) {
    if (!msg.message) continue;

    const from = msg.key.remoteJid;
    if (!from || from === "status@broadcast") continue;

    const sender = msg.key.fromMe
      ? sock.user?.id
      : msg.key.participant || msg.key.remoteJid;

    const owner = isOwner(sender, sock.user?.id, msg.key);

    if (config.selfMode && !owner) continue;

    const text = extractText(msg.message);
    if (!text.startsWith(config.prefix)) continue;

    const parts = text.slice(config.prefix.length).trim().split(/\s+/);
    const commandName = parts.shift()?.toLowerCase();
    const args = parts;

    const command = commands.get(commandName);
    if (!command) continue;

    if (command.category === "owner" && !owner) continue;

    try {
      await command.execute({ sock, msg, from, sender, args, isOwner: owner });
    } catch (err) {
      console.error(`Error ejecutando ${config.prefix}${commandName}:`, err);
    }
  }
}

module.exports = { handleMessages, commands };
