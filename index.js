const http = require("http");
const { startSubbot } = require("./src/connection/connect");

// Puerto HTTP para que Koyeb detecte que el bot está activo y no lo reinicie
const PORT = process.env.PORT || 8000;

http
  .createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Alya Kujou Bot activo 24/7");
  })
  .listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor HTTP activo en puerto ${PORT}`);
  });

console.log("Iniciando subbot Alya Kujou...");
startSubbot().catch((err) => {
  console.error("Error fatal al iniciar el subbot:", err);
});
