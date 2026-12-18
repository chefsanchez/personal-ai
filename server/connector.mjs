#!/usr/bin/env node
// Personal AI – Verbindungsprogramm für den eigenen Server.
//
// Läuft auf dem Rechner mit Grafikkarte neben llama.cpp, Ollama oder vLLM.
// Baut von sich aus eine WebSocket-Verbindung zur App auf (kein Tunnel, keine Domain,
// kein offener Port) und reicht Chat-Anfragen an das lokale Modell weiter.
//
// Start:  node server/connector.mjs        (Einstellungen in server/.env)
// Nötig:  Node.js 22 oder neuer, sonst nichts.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROTOCOL = 'pa-bridge.v1';
const ALLOWED_PATHS = new Set(['/v1/chat/completions']);
const PING_EVERY_MS = 25_000;
const PONG_TIMEOUT_MS = 10_000;

// Einstellungen ------------------------------------------------------------

function loadEnvFile() {
  const file = process.env.PA_ENV_FILE ?? join(dirname(fileURLToPath(import.meta.url)), '.env');
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return;
  }
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match || line.trimStart().startsWith('#')) continue;
    const [, key, raw] = match;
    if (process.env[key] === undefined) process.env[key] = raw.replace(/^(['"])(.*)\1$/, '$2');
  }
}
loadEnvFile();

const config = {
  appUrl: (process.env.PA_APP_URL ?? '').replace(/\/+$/, ''),
  studentKey: process.env.PA_STUDENT_KEY ?? '',
  localUrl: (process.env.PA_LOCAL_URL ?? 'http://127.0.0.1:8080').replace(/\/+$/, ''),
  localKey: process.env.PA_LOCAL_KEY ?? '',
  localModel: process.env.PA_LOCAL_MODEL ?? '',
  backend: process.env.PA_BACKEND ?? '',
};

function fail(message) {
  console.error(`✖ ${message}`);
  process.exit(1);
}

if (!/^https?:\/\//.test(config.appUrl)) fail('PA_APP_URL fehlt (z. B. https://personal-ai.<name>.workers.dev)');
if (config.studentKey.length < 24) fail('PA_STUDENT_KEY fehlt oder ist zu kurz (derselbe Wert wie das Secret STUDENT_KEY)');
if (typeof WebSocket !== 'function') fail('Dieses Node.js ist zu alt. Bitte Node.js 22 oder neuer installieren.');

function detectBackend() {
  if (config.backend) return config.backend;
  const port = new URL(config.localUrl).port;
  if (port === '11434') return 'ollama';
  if (port === '8000') return 'vllm';
  if (port === '8080') return 'llama.cpp';
  return 'openai-kompatibel';
}

const backend = detectBackend();
const log = (...args) => console.log(new Date().toLocaleTimeString('de-DE'), ...args);

// Lokales Modell -------------------------------------------------------------

function localHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (config.localKey) headers.Authorization = `Bearer ${config.localKey}`;
  return headers;
}

async function localModels() {
  try {
    const response = await fetch(`${config.localUrl}/v1/models`, { headers: localHeaders(), signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return [];
    const body = await response.json();
    return Array.isArray(body?.data) ? body.data.map((m) => String(m.id)).slice(0, 50) : [];
  } catch {
    return [];
  }
}

// Verbindung zur App ------------------------------------------------------

const running = new Map();
let socket = null;
let retryMs = 1_000;
let pingTimer = null;
let pongTimer = null;

function send(message) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

async function handleRequest(id, path, body) {
  if (!ALLOWED_PATHS.has(path)) {
    send({ t: 'err', id, message: 'Pfad nicht erlaubt' });
    return;
  }
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    send({ t: 'err', id, message: 'Ungültige Anfrage' });
    return;
  }
  if (config.localModel) payload.model = config.localModel;
  const controller = new AbortController();
  running.set(id, controller);
  const started = Date.now();
  try {
    const response = await fetch(`${config.localUrl}${path}`, {
      method: 'POST',
      headers: localHeaders(),
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    send({ t: 'head', id, status: response.status });
    if (response.body) {
      const decoder = new TextDecoder();
      for await (const chunk of response.body) {
        const data = decoder.decode(chunk, { stream: true });
        if (data) send({ t: 'chunk', id, data });
      }
      const rest = decoder.decode();
      if (rest) send({ t: 'chunk', id, data: rest });
    }
    send({ t: 'end', id });
    log(`✓ Antwort (${response.status}) in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  } catch (error) {
    if (controller.signal.aborted) {
      log('· Anfrage abgebrochen');
    } else {
      log(`✖ Lokales Modell nicht erreichbar: ${error?.message ?? error}`);
      send({ t: 'err', id, message: 'Lokales Modell nicht erreichbar' });
    }
  } finally {
    running.delete(id);
  }
}

function stopHeartbeat() {
  clearInterval(pingTimer);
  clearTimeout(pongTimer);
}

function connect() {
  const url = `${config.appUrl.replace(/^http/, 'ws')}/api/student/connect`;
  log(`… verbinde mit ${config.appUrl}`);
  socket = new WebSocket(url, [PROTOCOL, `key.${config.studentKey}`]);

  socket.addEventListener('open', async () => {
    retryMs = 1_000;
    const models = await localModels();
    send({ t: 'hello', backend, models });
    if (models.length) log(`✓ verbunden · ${backend} · Modelle: ${models.join(', ')}`);
    else log(`✓ verbunden · ${backend} · ⚠ lokales Modell unter ${config.localUrl} antwortet (noch) nicht`);
    pingTimer = setInterval(() => {
      if (socket?.readyState !== WebSocket.OPEN) return;
      socket.send('ping');
      clearTimeout(pongTimer);
      pongTimer = setTimeout(() => socket?.close(), PONG_TIMEOUT_MS);
    }, PING_EVERY_MS);
  });

  socket.addEventListener('message', (event) => {
    if (event.data === 'pong') {
      clearTimeout(pongTimer);
      return;
    }
    let message;
    try {
      message = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (message.t === 'req' && typeof message.id === 'string') void handleRequest(message.id, message.path, message.body);
    if (message.t === 'cancel') running.get(message.id)?.abort();
  });

  socket.addEventListener('close', (event) => {
    stopHeartbeat();
    for (const controller of running.values()) controller.abort();
    running.clear();
    if (event.code === 4000) {
      log('· Ein anderer Rechner hat die Verbindung übernommen. Neuer Versuch in 5 Minuten.');
      setTimeout(connect, 5 * 60_000);
      return;
    }
    log(`· Verbindung getrennt${event.reason ? ` (${event.reason})` : ''}. Neuer Versuch in ${Math.round(retryMs / 1000)} s.`);
    setTimeout(connect, retryMs);
    retryMs = Math.min(retryMs * 2, 30_000);
  });

  socket.addEventListener('error', () => {
    // Details folgen im close-Ereignis.
  });
}

process.on('SIGINT', () => {
  log('Beendet.');
  process.exit(0);
});

connect();
