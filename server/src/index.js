import 'dotenv/config';
import http from 'node:http';
import { createApp } from './app.js';
import { createPool, initSchema } from './db/pool.js';
import { setupWebSocket } from './ws.js';

const PORT = Number(process.env.PORT) || 3001;

async function start() {
  const pool = createPool();
  await initSchema(pool);

  let broadcaster = () => {};
  const app = createApp({
    pool,
    broadcast: (payload) => broadcaster(payload),
  });

  const server = http.createServer(app);
  const { broadcast } = setupWebSocket(server);
  broadcaster = broadcast;

  server.listen(PORT, () => {
    console.log(`Toulene server listening on http://localhost:${PORT} (ws://localhost:${PORT}/ws)`);
  });

  const shutdown = async () => {
    server.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start Toulene server:', err);
  process.exit(1);
});
