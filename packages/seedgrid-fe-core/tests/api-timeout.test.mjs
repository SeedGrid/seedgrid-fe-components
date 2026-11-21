import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

// O dist e ESM sem extensao nos imports relativos (bundler resolve; o Node puro nao): este hook acrescenta ".js"
// so neste processo de teste, para importar o cliente HTTP buildado de verdade.
register(
  "data:text/javascript," +
    encodeURIComponent(
      "export async function resolve(s,c,n){try{return await n(s,c)}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.'))return n(s+'.js',c);throw e}}",
    ),
);

const { createApiClient, ApiTimeoutError, ApiClientError, DEFAULT_API_TIMEOUT_MS, REQUEST_TIMEOUT_CODE } = await import(
  "../dist/http/api-client.js"
);
const { extractApiErrorMessage } = await import("../dist/http/api-errors.js");

// fetch que nunca responde mas respeita o AbortSignal, como o de verdade.
function hangingFetch(calls) {
  return (url, init) =>
    new Promise((_resolve, reject) => {
      calls.push({ url, init });
      init.signal?.addEventListener("abort", () => reject(new DOMException("The operation was aborted.", "AbortError")), { once: true });
    });
}

const okFetch = (calls) => async (url, init) => {
  calls.push({ url, init });
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json" } });
};

async function withFetch(fn, impl) {
  const real = globalThis.fetch;
  globalThis.fetch = impl;
  try {
    return await fn();
  } finally {
    globalThis.fetch = real;
  }
}

test("padrao de 60 s: estourou, lanca ApiTimeoutError com code e mensagem fixos (timers falsos)", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const calls = [];
  try {
    await withFetch(async () => {
      const client = createApiClient({ baseUrl: "http://x", captureExceptions: false });
      const pending = client.get("/lento", { requireAuth: false, captureExceptions: false });
      const settled = pending.then(() => null, (error) => error);
      await Promise.resolve();
      mock.timers.tick(DEFAULT_API_TIMEOUT_MS - 1);
      await Promise.resolve();
      mock.timers.tick(1);
      const error = await settled;
      assert.ok(error instanceof ApiTimeoutError, String(error));
      assert.ok(error instanceof ApiClientError);
      assert.equal(error.code, REQUEST_TIMEOUT_CODE);
      assert.equal(error.status, 504);
      assert.equal(error.message, "A operação demorou mais de 1 minuto e foi interrompida. Confira se ela foi concluída antes de repetir.");
      assert.equal(extractApiErrorMessage(error), error.message);
    }, hangingFetch(calls));
  } finally {
    mock.timers.reset();
  }
  assert.equal(calls.length, 1, "tempo limite nao faz retry");
});

test("options.timeoutMs vence o do config; mensagem em segundos quando nao e minuto cheio", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    await withFetch(async () => {
      const client = createApiClient({ baseUrl: "http://x", timeoutMs: 120_000 });
      const settled = client.get("/x", { requireAuth: false, captureExceptions: false, timeoutMs: 30_000 }).then(() => null, (e) => e);
      await Promise.resolve();
      mock.timers.tick(30_000);
      const error = await settled;
      assert.ok(error instanceof ApiTimeoutError);
      assert.equal(error.timeoutMs, 30_000);
      assert.match(error.message, /mais de 30 segundos/);
    }, hangingFetch([]));
  } finally {
    mock.timers.reset();
  }
});

test("timeoutMs 0 = sem limite: nao arma timer nem passa signal proprio", async () => {
  const calls = [];
  await withFetch(async () => {
    const client = createApiClient({ baseUrl: "http://x", timeoutMs: 0 });
    assert.deepEqual(await client.get("/x", { requireAuth: false, captureExceptions: false }), { ok: true });
  }, okFetch(calls));
  assert.equal(calls[0].init.signal, undefined);
});

test("resposta dentro do prazo funciona, limpa o timer e passa um signal", async () => {
  const calls = [];
  await withFetch(async () => {
    const client = createApiClient({ baseUrl: "http://x" });
    assert.deepEqual(await client.get("/x", { requireAuth: false, captureExceptions: false }), { ok: true });
  }, okFetch(calls));
  assert.ok(calls[0].init.signal instanceof AbortSignal);
});

test("se o chamador aborta, a requisicao aborta e NAO vira ApiTimeoutError", async () => {
  const caller = new AbortController();
  const calls = [];
  const error = await withFetch(async () => {
    const client = createApiClient({ baseUrl: "http://x" });
    const settled = client.get("/x", { requireAuth: false, captureExceptions: false, signal: caller.signal }).then(() => null, (e) => e);
    await Promise.resolve();
    caller.abort();
    return settled;
  }, hangingFetch(calls));
  assert.ok(error);
  assert.ok(!(error instanceof ApiTimeoutError));
  assert.equal(error.name, "AbortError");
});
