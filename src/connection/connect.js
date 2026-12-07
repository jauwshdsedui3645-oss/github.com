const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
} = require("@whiskeysockets/baileys");
const pino = require("pino");
const readline = require("readline");
const config = require("../config/config");
const { cleanNumber } = require("../utils/helpers");
const { handleMessages } = require("../handlers/messageHandler");

const logger = pino({ level: "silent" });
let cachedPhoneNumber = null;

function askQuestion(query) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(query, (ans) => {
      rl.close();
      resolve(ans);
    })
  );
}

async function resolvePhoneNumber(isRegistered) {
  if (isRegistered) return null;

  const fromConfig = cleanNumber(config.ownerNumber);
  if (fromConfig && !fromConfig.endsWith("000000")) {
    return fromConfig;
  }

  if (cachedPhoneNumber) {
    return cachedPhoneNumber;
  }

  const input = await askQuestion(
    "Ingresa el número a vincular (con código de país sin 0, ej. 584146278396): "
  );
  cachedPhoneNumber = cleanNumber(input);
  return cachedPhoneNumber;
}

async function startSubbot(attempt = 1) {
  const { state, saveCreds } = await useMultiFileAuthState(config.sessionFolder);
  const { version } = await fetchLatestBaileysVersion();
  const phoneNumber = await resolvePhoneNumber(state.creds.registered);

  const sock = makeWASocket({
    version,
    logger,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    browser: ["Ubuntu", "Chrome", "20.0.04"],
    printQRInTerminal: false,
    markOnlineOnConnect: true,
    syncFullHistory: false,
  });

  let pairingCodeRequested = false;

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
    if (
      !sock.authState.creds.registered &&
      phoneNumber &&
      !pairingCodeRequested &&
      (qr || connection === "connecting")
    ) {
      pairingCodeRequested = true;
      try {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const code = await sock.requestPairingCode(phoneNumber);
        const formatted = code?.match(/.{1,4}/g)?.join("-") || code;
        console.log("\n========================================");
        console.log(`CÓDIGO DE VINCULACIÓN: ${formatted}`);
        console.log("En WhatsApp: Dispositivos vinculados > Vincular con el número de teléfono");
        console.log("========================================\n");
      } catch (err) {
        pairingCodeRequested = false;
        console.error("Error al pedir código:", err?.message || err);
      }
    }

    if (connection === "open") {
      console.log("✅ Subbot conectado correctamente.");
    } else if (connection === "close") {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const loggedOut = statusCode === DisconnectReason.loggedOut;

      console.log(`⚠️ Conexión cerrada (código: ${statusCode || "desconocido"}).`);

      if (loggedOut) {
        console.log("Sesión cerrada en WhatsApp. Borra la carpeta session y vuelve a vincular.");
        return;
      }

      if (attempt >= 5) {
        console.log("Se alcanzó el límite de reintentos automáticos. Revisa tu conexión o actualiza Baileys.");
        return;
      }

      const delay = Math.min(attempt * 3000, 15000);
      console.log(`Reintentando en ${delay / 1000}s... (intento ${attempt}/5)`);
      setTimeout(() => {
        startSubbot(attempt + 1);
      }, delay);
    }
  });

  sock.ev.on("messages.upsert", (upsert) => handleMessages(sock, upsert));
}

module.exports = { startSubbot };