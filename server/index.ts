// One process: Next.js + the realtime (WebSocket) server on the same port. `pnpm dev` / `pnpm start`.
import { createServer } from "http";
import next from "next";
import { WebSocketServer } from "ws";

try { process.loadEnvFile(".env.local"); } catch {} // local dev only; on Railway env comes from the platform

const dev = !process.argv.includes("--prod");
const port = Number(process.env.PORT || 3000);
const app = next({ dev });

app.prepare().then(async () => {
  const { collab } = await import("./collab"); // after env is loaded: it opens the DB
  const handle = app.getRequestHandler();
  const upgrade = app.getUpgradeHandler();
  const wss = new WebSocketServer({ noServer: true });
  const server = createServer((req, res) => { handle(req, res); });
  server.on("upgrade", (req, socket, head) => {
    if (req.url?.startsWith("/collab")) wss.handleUpgrade(req, socket, head, (ws) => collab.handleConnection(ws, req));
    else upgrade(req, socket, head); // Next's own sockets (dev HMR)
  });
  server.listen(port, () => console.log(`> Ready on http://localhost:${port} (${dev ? "dev" : "production"}), realtime at /collab`));
});
