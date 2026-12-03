/* Talk window contract fixture. This file is not loaded by the APP.
 * Run: node --test tests/talk_window_contract.cjs
 *
 * Public MVP: one local deterministic guide, one thread for the public MINI
 * context. Both views use the same origin and profile. An authorized product
 * adapter must resolve that scope, not take it from a URL or from a message.
 * The same thread opens inline or in a user-opened browser window. Keep the
 * accessible inline option if the browser blocks a new window.
 *
 * Owner APP: the current /api/conversacion is a shared rack journal; `para`
 * is not a private thread. Do not copy it into this fixture's storage. Wait for
 * an authorized destination and a stable, destination-scoped thread and
 * receipt. A plan tab or prior message never authorizes a send.
 *
 * This fixture uses two synthetic clients and a serial lock, not two browsers.
 * Still to run: same-origin windows on the real public route; cross-tab state
 * update; keyboard and blocked-popup fallback; no public-to-private traffic.
 */
'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const mini = require('../mvp-android/offline_mini.js');

const SCHEMA = 'preceptoros.public-mini.talk/1';
const KEY = SCHEMA + '/local-guide/public-mini';
const MAX_TURNS = 18;
const LOCAL_READ_ONLY = new Set(['local_help', 'local_status']);
const publicGuide = Object.freeze({ profile: 'public_mini', agent: 'local-guide', context: 'public-mini' });
const fail = cause => ({ state: 'NO_DATA', cause });

function permitted(scope) {
  return scope.profile === publicGuide.profile && scope.agent === publicGuide.agent &&
    scope.context === publicGuide.context;
}

function view(scope, storage) {
  if (!permitted(scope)) return fail('direct_thread_not_available');
  try {
    const raw = storage.getItem(KEY);
    if (raw === null) return { state: 'LOCAL_ONLY', turns: [] };
    const source = JSON.parse(raw);
    if (!source || source.schema !== SCHEMA || !Array.isArray(source.turns) ||
        source.turns.length > MAX_TURNS) return fail('thread_format_unknown');
    return { state: 'LOCAL_ONLY', turns: source.turns };
  } catch {
    return fail('thread_unreadable');
  }
}

async function submit(scope, storage, lock, input, request) {
  if (!permitted(scope)) return fail('direct_thread_not_available');
  if (typeof lock?.request !== 'function') return fail('thread_writer_unavailable');
  if (typeof input !== 'string' || typeof request !== 'string' ||
      !/^mini-[0-9a-f]{32}$/.test(request)) return fail('local_request_invalid');
  const reply = mini.parse(input);
  if (!LOCAL_READ_ONLY.has(reply.cause)) return fail('use_integrated_talk');
  try {
    return await lock.request(KEY, () => {
      const current = view(scope, storage);
      if (current.state !== 'LOCAL_ONLY') return current;
      const previous = current.turns.find(t => t.request === request);
      if (previous) return previous.input === input ? { state: 'LOCAL_ONLY', duplicate: true }
        : fail('local_request_conflict');
      if (current.turns.length >= MAX_TURNS) return fail('thread_full');
      current.turns.push({ request, input, reply });
      storage.setItem(KEY, JSON.stringify({ schema: SCHEMA, turns: current.turns }));
      return { state: 'LOCAL_ONLY', duplicate: false };
    });
  } catch {
    return fail('local_write_unverified');
  }
}

function stateFixture() {
  const values = new Map(), writes = [];
  let tail = Promise.resolve();
  const storage = () => ({
    getItem: key => values.get(key) ?? null,
    setItem(key, value) { writes.push(key); values.set(key, value); },
  });
  const lock = { request(key, operation) {
    assert.equal(key, KEY);
    const next = tail.then(operation);
    tail = next.catch(() => {});
    return next;
  } };
  return { inline: storage(), detached: storage(), lock, writes, values };
}
const id = n => 'mini-' + String(n).padStart(32, '0');

test('two views read one thread and serialize concurrent guide turns', async () => {
  const f = stateFixture();
  const a = submit(publicGuide, f.inline, f.lock, 'help', id(1));
  const b = submit(publicGuide, f.detached, f.lock, 'status', id(2));
  assert.deepEqual((await Promise.all([a, b])).map(x => x.state), ['LOCAL_ONLY', 'LOCAL_ONLY']);
  const inline = view(publicGuide, f.inline);
  assert.deepEqual(inline, view(publicGuide, f.detached));
  assert.deepEqual(inline.turns.map(t => t.reply.cause), ['local_help', 'local_status']);
  assert.deepEqual(f.writes, [KEY, KEY]);
});

test('same request stays idempotent; different text cannot reuse it', async () => {
  const f = stateFixture();
  await submit(publicGuide, f.inline, f.lock, 'help', id(3));
  assert.equal((await submit(publicGuide, f.detached, f.lock, 'help', id(3))).duplicate, true);
  assert.equal((await submit(publicGuide, f.detached, f.lock, 'status', id(3))).cause, 'local_request_conflict');
  assert.equal(f.writes.length, 1);
});

test('owner profile, unknown agent and wrong context see no public thread', async () => {
  const f = stateFixture();
  const hostile = { getItem() { assert.fail('private or unknown thread must not read storage'); } };
  for (const scope of [{ ...publicGuide, profile: 'private_rack' },
    { ...publicGuide, agent: 'plan-placeholder' }, { ...publicGuide, context: 'other' }]) {
    assert.equal(view(scope, hostile).cause, 'direct_thread_not_available');
    assert.equal((await submit(scope, hostile, f.lock, 'help', id(4))).cause, 'direct_thread_not_available');
  }
  assert.equal(f.writes.length, 0);
});

test('blocked or unavailable write path never opens a new thread', async () => {
  const f = stateFixture();
  assert.equal((await submit(publicGuide, f.detached, null, 'help', id(5))).cause, 'thread_writer_unavailable');
  f.values.set(KEY, 'not-json');
  assert.equal((await submit(publicGuide, f.inline, f.lock, 'help', id(6))).cause, 'thread_unreadable');
  assert.equal(f.writes.length, 0);
  assert.equal(f.values.get(KEY), 'not-json');
});

test('navigation and requests without a read-only guide response stay in integrated Talk', async () => {
  const f = stateFixture();
  for (const input of ['open documents', 'unknown free wording']) {
    assert.equal((await submit(publicGuide, f.inline, f.lock, input, id(7))).cause, 'use_integrated_talk');
  }
  assert.equal(f.writes.length, 0);
});
