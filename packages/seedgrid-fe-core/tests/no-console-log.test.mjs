import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { register } from "node:module";

// O dist e ESM sem extensao nos imports relativos (bundler resolve; o Node puro nao): este hook acrescenta ".js"
// so neste processo de teste, para importar o cliente HTTP buildado de verdade.
register(
  "data:text/javascript," +
    encodeURIComponent(
      "export async function resolve(s,c,n){try{return await n(s,c)}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.'))return n(s+'.js',c);throw e}}",
    ),
);

// P193: o cliente HTTP imprimia no console de TODO app a requisicao inteira (curl com Authorization, corpo com senha,
// cabecalhos) e a resposta. Esta guarda reprova console.log/debug/info em src/ do fe-core: depuracao nao entra no pacote.
const SRC = new URL("../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

function sources(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sources(full));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

test("src/ do fe-core nao tem console.log, console.debug nem console.info", () => {
  const offenders = [];
  for (const file of sources(SRC)) {
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, i) => {
        const code = line.trim();
        if (code.startsWith("//") || code.startsWith("*") || code.startsWith("/*")) return;
        if (/\bconsole\.(log|debug|info)\s*\(/.test(line)) offenders.push(`${file.slice(SRC.length)}:${i + 1}: ${code}`);
      });
  }
  assert.deepEqual(offenders, []);
});

test("o cliente HTTP nao imprime nada ao fazer uma requisicao (nem corpo, nem cabecalhos, nem resposta)", async () => {
  const { createApiClient } = await import("../dist/http/api-client.js");
  const seen = [];
  const original = { log: console.log, info: console.info, debug: console.debug, warn: console.warn, error: console.error };
  for (const key of Object.keys(original)) console[key] = (...args) => seen.push([key, args]);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json" } });
  try {
    const client = createApiClient({ baseUrl: "http://localhost", getAccessToken: () => "TOKEN-SECRETO" });
    const result = await client.post("/login", { body: { password: "SENHA-SECRETA" } });
    assert.deepEqual(result, { ok: true });
  } finally {
    globalThis.fetch = realFetch;
    Object.assign(console, original);
  }
  assert.deepEqual(seen, []);
});

test("formatCurlCommand mascara Authorization, Cookie e x-api-key", async () => {
  const { formatCurlCommand } = await import("../dist/http/api-client.js");
  const curl = formatCurlCommand("http://localhost/x", {
    method: "GET",
    headers: { Authorization: "Bearer TOKEN-SECRETO", Cookie: "s=1", "X-Api-Key": "KEY", Accept: "application/json" },
  });
  assert.ok(!curl.includes("TOKEN-SECRETO") && !curl.includes("s=1") && !curl.includes("KEY"), curl);
  assert.match(curl, /authorization: \[REDACTED\]/i);
  assert.match(curl, /accept: application\/json/i);
});
