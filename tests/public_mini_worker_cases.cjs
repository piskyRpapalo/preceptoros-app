"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

(async () => {
  const origin = "https://example.test";
  const scope = origin + "/app/";
  const prior = "preceptoros-public-mini-ba3802be6db9";
  const legacy = "preceptoros-public-mini-recover-v1";
  const parent = "preceptoros-web-root";
  const unrelated = "preceptoros-public-mini-user-cache";
  const current = process.argv[3];
  const shell = scope + "index.html", missing = scope + "not-preloaded.js";
  const entries = new Map([
    [prior, new Map([[shell, "stale-mini"], [missing, "stale-only"]])],
    [legacy, new Map([[shell, "stale-recovery"]])],
    [parent, new Map([[shell, "parent-copy"], [missing, "parent-only"]])],
    [unrelated, new Map([[shell, "unrelated-copy"]])],
  ]);
  const handlers = {}, network = [], deleted = [];
  let claims = 0, skip = 0;
  const caches = {
    async open(name) {
      if (!entries.has(name)) entries.set(name, new Map());
      const data = entries.get(name);
      return {
        async match(request) { return data.get(request.url); },
        async addAll(assets) {
          for (const asset of assets) data.set(new URL(asset, scope).href, "fresh-build");
        },
      };
    },
    async match(request) {
      // Model origin-wide lookup with the old cache inserted before the new one.
      for (const data of entries.values()) if (data.has(request.url)) return data.get(request.url);
    },
    async keys() { return [...entries.keys()]; },
    async delete(name) { deleted.push(name); return entries.delete(name); },
  };
  vm.runInNewContext(fs.readFileSync(process.argv[2], "utf8"), {
    URL, caches,
    fetch: async request => { network.push(request.url); return "network"; },
    self: {
      registration: { scope }, location: { origin },
      addEventListener: (type, f) => { handlers[type] = f; },
      skipWaiting: () => { skip++; },
      clients: { claim: () => { claims++; } },
    },
  });
  const lifecycle = async type => {
    let promise;
    handlers[type]({ waitUntil: p => { promise = p; } });
    assert.ok(promise);
    await promise;
  };
  const response = (url, method = "GET") => {
    let promised;
    handlers.fetch({ request: { url, method }, respondWith: p => { promised = p; } });
    return promised;
  };
  await lifecycle("install");
  assert.equal(skip, 1);
  assert.equal(entries.get(current).get(shell), "fresh-build");
  assert.equal(await caches.match({ url: shell }), "stale-mini");
  assert.equal(await response(shell), "fresh-build");
  assert.equal(await response(missing), "network");
  assert.deepEqual(network, [missing]);

  await lifecycle("activate");
  assert.equal(claims, 1);
  assert.deepEqual(deleted, [prior, legacy]);
  assert.equal(entries.get(parent).get(shell), "parent-copy");
  assert.equal(entries.get(unrelated).get(shell), "unrelated-copy");
  assert.equal(await response(shell), "fresh-build");
  assert.equal(await response(missing), "network");
  assert.deepEqual(network, [missing, missing]);
  for (const [url, method] of [
    [scope + "api/demo", "GET"], [origin + "/api/demo", "GET"],
    [origin + "/application/index.html", "GET"], [origin + "/index.html", "GET"],
    ["https://other.test/app/index.html", "GET"], [shell, "POST"],
  ]) assert.equal(response(url, method), undefined);
  assert.deepEqual(network, [missing, missing]);
})().catch(err => { console.error(err); process.exitCode = 1; });
