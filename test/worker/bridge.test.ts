import { beforeEach, describe, expect, it } from 'vitest';
import { harness, parseEvents, resetDb, seedUser, testEnv } from './helpers';

const KEY = 'test-student-key-0123456789abcdef';
const selfHosted = () => testEnv({ STUDENT_HOSTING: 'self' });

/** Spielt den eigenen Rechner: verbindet sich per WebSocket und beantwortet Anfragen. */
async function connectServer(h: ReturnType<typeof harness>, key = KEY, reply = ['Antwort ', 'vom ', 'eigenen Server.']) {
  const response = await h.request('/api/student/connect', {
    headers: { Upgrade: 'websocket', 'Sec-WebSocket-Protocol': `pa-bridge.v1, key.${key}` },
  });
  if (response.status !== 101) return { status: response.status, socket: null, requests: [] as unknown[] };
  const socket = response.webSocket!;
  socket.accept();
  const requests: { path: string; body: { model: string; messages: unknown[] } }[] = [];
  socket.addEventListener('message', (event) => {
    if (event.data === 'pong') return;
    const message = JSON.parse(String(event.data)) as { t: string; id: string; path: string; body: string };
    if (message.t !== 'req') return;
    requests.push({ path: message.path, body: JSON.parse(message.body) });
    socket.send(JSON.stringify({ t: 'head', id: message.id, status: 200 }));
    for (const text of reply) {
      socket.send(JSON.stringify({ t: 'chunk', id: message.id, data: `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n` }));
    }
    socket.send(JSON.stringify({ t: 'chunk', id: message.id, data: 'data: [DONE]\n\n' }));
    socket.send(JSON.stringify({ t: 'end', id: message.id }));
  });
  socket.send(JSON.stringify({ t: 'hello', backend: 'llama.cpp', models: ['qwen3.6-27b-q4'] }));
  // Dem Objekt einen Moment geben, die Begrüßung zu verarbeiten.
  await new Promise((resolve) => setTimeout(resolve, 50));
  return { status: 101, socket, requests };
}

describe('Brücke zum eigenen Server', () => {
  beforeEach(resetDb);

  it('nimmt Verbindungen nur mit dem richtigen Schlüssel an', async () => {
    const h = harness({ env: selfHosted() });
    expect((await connectServer(h, 'falscher-schluessel-0123456789')).status).toBe(401);
    const noProtocol = await h.request('/api/student/connect', { headers: { Upgrade: 'websocket' } });
    expect(noProtocol.status).toBe(401);
  });

  it('leitet Chats an den verbundenen Rechner weiter und streamt die Antwort', async () => {
    const h = harness({ env: selfHosted() });
    const user = await seedUser('Anna', 'owner');
    const server = await connectServer(h);
    expect(server.status).toBe(101);

    const bridge = (await (await h.request('/api/student/bridge', { cookie: user.cookie })).json()) as { connected: boolean; backend: string; models: string[] };
    expect(bridge).toMatchObject({ connected: true, backend: 'llama.cpp', models: ['qwen3.6-27b-q4'] });

    const events = parseEvents(await (await h.request('/api/chat', { json: { message: 'Hallo Server' }, cookie: user.cookie })).text());
    expect(events.find((e) => e.type === 'route')).toMatchObject({ target: 'student', reason: 'default' });
    expect(events.flatMap((e) => (e.type === 'delta' ? [e.text] : [])).join('')).toBe('Antwort vom eigenen Server.');
    expect(events.at(-1)?.type).toBe('done');
    expect(server.requests).toHaveLength(1);
    expect(server.requests[0]).toMatchObject({ path: '/v1/chat/completions' });

    const status = (await (await h.request('/api/status', { cookie: user.cookie })).json()) as { student: { configured: boolean; state: string } };
    expect(status.student).toMatchObject({ configured: true, state: 'awake' });
    server.socket?.close();
  });

  it('übergibt an den Lehrer, wenn kein Rechner verbunden ist', async () => {
    const h = harness({ env: selfHosted() });
    const user = await seedUser('Anna');
    const events = parseEvents(await (await h.request('/api/chat', { json: { message: 'Hallo' }, cookie: user.cookie })).text());
    expect(events.find((e) => e.type === 'route')).toMatchObject({ target: 'teacher', reason: 'student_unconfigured' });
    expect(events.flatMap((e) => (e.type === 'delta' ? [e.text] : [])).join('')).toBe('Lehrer antwortet.');
  });
});
