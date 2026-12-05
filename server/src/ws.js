import { WebSocket, WebSocketServer } from 'ws';

/**
 * Attach a WebSocketServer at /ws to an HTTP server and return { wss, broadcast }.
 */
export function setupWebSocket(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    socket.on('error', (err) => {
      console.error('WebSocket client error:', err);
    });
  });

  function broadcast(payload) {
    const message = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }

  return { wss, broadcast };
}
