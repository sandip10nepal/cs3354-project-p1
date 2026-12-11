import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, cp, mkdir, rm, symlink } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocket } from 'ws';

const root = fileURLToPath(new URL('../../', import.meta.url));
const selected = process.argv.includes('--degraded') ? ['degraded']
  : process.argv.includes('--nominal') ? ['nominal']
    : ['nominal', 'degraded'];
const scenarios = {
  nominal: { stallRate: 0.02, stallMs: 1_000 },
  degraded: { stallRate: 0.20, stallMs: 2_000 },
};
const orders = 50;
const tables = 20;
const spreadMs = 30_000;
const pollMs = 3_000;
const thresholdMs = 5_000;
const seed = 3354;

function rng(initialSeed) {
  let state = initialSeed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function wifi(random, { stallRate, stallMs }) {
  const base = 5 + random() * 75;
  return base + (random() < stallRate ? stallMs : 0);
}

function request(origin, agent, method, endpoint, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const req = http.request(new URL(endpoint, origin), {
      agent,
      method,
      headers: payload === undefined ? {} : {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
      },
    }, (res) => {
      let content = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { content += chunk; });
      res.once('error', reject);
      res.once('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(content) });
        } catch (error) {
          reject(error);
        }
      });
    });
    req.once('error', reject);
    req.end(payload);
  });
}

function summarize(sent, delivered) {
  const durations = [...sent].flatMap(([ref, started]) => delivered.has(ref)
    ? [delivered.get(ref) - started] : []).sort((a, b) => a - b);
  const within5s = durations.filter((duration) => duration <= thresholdMs).length;
  const quantile = (fraction) => durations.length
    ? Math.round(durations[Math.max(0, Math.ceil(durations.length * fraction) - 1)]) : null;
  return {
    delivered: durations.length,
    missed: sent.size - durations.length,
    within5s,
    percentWithin5s: 100 * within5s / sent.size,
    p50Ms: quantile(0.5),
    p95Ms: quantile(0.95),
    maxMs: quantile(1),
    simulatedThresholdMet: within5s / sent.size >= 0.95,
  };
}

async function withIsolatedSystem(run) {
  const workspace = await mkdtemp(path.join(os.tmpdir(), 'toulene-s01-'));
  try {
    await mkdir(path.join(workspace, 'server'));
    await cp(path.join(root, 'server/src'), path.join(workspace, 'server/src'), { recursive: true });
    await cp(path.join(root, 'server/package.json'), path.join(workspace, 'server/package.json'));
    await cp(path.join(root, 'db'), path.join(workspace, 'db'), { recursive: true });
    await symlink(path.join(root, 'server/node_modules'), path.join(workspace, 'server/node_modules'));
    const load = (file) => import(pathToFileURL(path.join(workspace, 'server/src', file)).href);
    const [{ createPool, initSchema }, { createApp }, { setupWebSocket }] = await Promise.all([
      load('db/pool.js'), load('app.js'), load('ws.js'),
    ]);
    // An explicit empty connection string selects the isolated PGlite adapter,
    // even if the user's shell has DATABASE_URL configured for another database.
    const pool = createPool('');
    try {
      await initSchema(pool);
      await pool.query(`INSERT INTO tables (table_number, capacity, status)
        SELECT n, 4, 'occupied' FROM generate_series(101, 120) AS n`);
      return await run({ pool, createApp, setupWebSocket });
    } finally {
      await pool.end();
    }
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

async function measure(scenarioName) {
  return withIsolatedSystem(async ({ pool, createApp, setupWebSocket }) => {
    const scenario = scenarios[scenarioName];
    const orderRandom = rng(seed);
    const pollRandom = rng(seed + 1);
    const inputs = Array.from({ length: orders }, (_, index) => ({
      ref: `S01-${index + 1}`,
      tableNumber: 101 + index % tables,
      scheduled: orderRandom() * spreadMs,
      incoming: wifi(orderRandom, scenario),
      outgoing: wifi(orderRandom, scenario),
    }));
    const byRef = new Map(inputs.map((input) => [input.ref, input]));
    const sent = new Map();
    const pushed = new Map();
    const polled = new Map();
    const committed = new Set();
    const pendingPush = new Set();
    let broadcaster = () => {};
    const server = http.createServer(createApp({ pool, broadcast: (payload) => broadcaster(payload) }));
    const { wss, broadcast } = setupWebSocket(server);
    broadcaster = broadcast;
    let origin = 'http://127.0.0.1';
    let agent;
    let socket;
    const pollingAbort = new AbortController();
    let polling;
    try {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      origin += `:${server.address().port}`;
      agent = new http.Agent({ keepAlive: false });
      socket = new WebSocket(`${origin.replace('http:', 'ws:')}/ws`, { agent });
      socket.on('message', (raw) => {
        const event = JSON.parse(raw.toString());
        if (event.type !== 'ORDER_CREATED') return;
        const ref = event.order.items[0].specialRequests;
        if (!byRef.has(ref)) return;
        const wait = sleep(byRef.get(ref).outgoing).then(() => {
          if (!pushed.has(ref)) pushed.set(ref, performance.now());
        });
        pendingPush.add(wait);
        wait.finally(() => pendingPush.delete(wait));
      });
      await once(socket, 'open');
      const { signal } = pollingAbort;
      polling = (async () => {
        while (!signal.aborted && polled.size < orders) {
          await sleep(wifi(pollRandom, scenario), undefined, { signal });
          const result = await request(origin, agent, 'GET', '/api/orders');
          assert.equal(result.status, 200);
          await sleep(wifi(pollRandom, scenario), undefined, { signal });
          const observedAt = performance.now();
          for (const order of result.body) {
            const ref = order.items[0].specialRequests;
            if (byRef.has(ref) && !polled.has(ref)) polled.set(ref, observedAt);
          }
          if (polled.size < orders) await sleep(pollMs, undefined, { signal });
        }
      })().catch((error) => {
        if (error.name !== 'AbortError') throw error;
      });
      // Observe errors concurrently with writes so an early polling failure is reported.
      const submissions = inputs.map(async ({ ref, tableNumber, scheduled, incoming }) => {
        await sleep(scheduled);
        sent.set(ref, performance.now());
        await sleep(incoming);
        const response = await request(origin, agent, 'POST', '/api/orders', {
          tableNumber, items: [{ itemId: 1, quantity: 1, specialRequests: ref }],
        });
        assert.equal(response.status, 201, JSON.stringify(response.body));
        assert.equal(response.body.items[0].specialRequests, ref);
        committed.add(response.body.orderId);
      });
      const deadline = setTimeout(() => pollingAbort.abort(), spreadMs + 14_000);
      try {
        await Promise.all([polling, ...submissions]);
      } finally {
        clearTimeout(deadline);
      }
      await Promise.all(pendingPush);
      assert.equal(committed.size, orders);
      const persisted = await pool.query('SELECT count(*)::int AS count FROM order_items');
      assert.equal(persisted.rows[0].count, orders);
      return { scenario: scenarioName, committedOrders: committed.size,
        push: summarize(sent, pushed), polling: summarize(sent, polled) };
    } finally {
      pollingAbort.abort();
      await polling?.catch(() => {});
      socket?.terminate();
      for (const client of wss.clients) client.terminate();
      await new Promise((resolve) => wss.close(resolve));
      agent?.destroy();
      if (server.listening) await new Promise((resolve) => server.close(resolve));
    }
  });
}

const runs = [];
for (const scenario of selected) runs.push(await measure(scenario));
console.log(JSON.stringify({
  node: process.version, database: 'disk-backed embedded PostgreSQL (PGlite)',
  transport: 'TCP loopback',
  orders, tables, spreadMs, pollMs, thresholdMs, seed, scenarios, runs,
}, null, 2));
