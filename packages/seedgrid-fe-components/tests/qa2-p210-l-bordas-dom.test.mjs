// QA2 P210.L: ordem invertida, catch tardio, clear durante fetch + mesmo valor, desmontagem.
import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") return { extend() { return { configure() { return this; } }; } };
  return originalLoad.call(this, request, parent, isMain);
};
const { SgInputCPFCNPJ, SgInputCNPJ, SgInputPostalCode } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;
const CASES = [
  { name: "SgInputCNPJ", Comp: SgInputCNPJ, id: "cnpj", v1: "11.222.333/0001-81", v2: "11.444.777/0001-61", fetchProp: "publicaCnpjFetch", res: "onPublicaCnpjResult", errp: "onPublicaCnpjError", flag: { validateWithPublicaCnpj: true } },
  { name: "SgInputCPFCNPJ", Comp: SgInputCPFCNPJ, id: "doc", v1: "11.222.333/0001-81", v2: "11.444.777/0001-61", fetchProp: "publicaCnpjFetch", res: "onPublicaCnpjResult", errp: "onPublicaCnpjError", flag: { validateWithPublicaCnpj: true } },
  { name: "SgInputPostalCode", Comp: SgInputPostalCode, id: "cep", v1: "01001-000", v2: "20040-020", fetchProp: "viaCepFetch", res: "onViaCepResult", errp: "onViaCepError", flag: { validateWithViaCep: true } }
];
async function typeBlur(input, v) { await dispatchFocus(input); await dispatchInput(input, v); await dispatchBlur(input); await flushDom(); }
for (const c of CASES) {
  const { name, Comp, id, v1, v2, fetchProp, res, errp, flag } = c;
  const mk = (harness, extra) => harness.render(h(Comp, { id, label: "C", ...flag, ...extra }));
  test(`${name}: ordem invertida (antiga chega depois da nova) so entrega a nova`, async () => {
    const harness = setupDomHarness(); const results = []; const resolvers = [];
    try {
      await mk(harness, { [fetchProp]: () => new Promise((r) => { resolvers.push(r); }), [res]: (d) => results.push(d) });
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await typeBlur(input, v1);
      await typeBlur(input, v2);
      assert.equal(resolvers.length, 2, "duas consultas");
      resolvers[1]({ tag: "nova" }); await flushDom(); await flushDom();
      resolvers[0]({ tag: "antiga" }); await flushDom(); await flushDom();
      assert.deepEqual(results.map((r) => r.tag), ["nova"]);
    } finally { harness.restore(); }
  });
  test(`${name}: rejeicao tardia de valor antigo nao chama onError`, async () => {
    const harness = setupDomHarness(); const errs = []; let rej;
    try {
      let n = 0;
      await mk(harness, { [fetchProp]: () => new Promise((r, j) => { if (n++ === 0) rej = j; }), [errp]: (e) => errs.push(e) });
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await typeBlur(input, v1);
      await typeBlur(input, v2);
      rej(new Error("old")); await flushDom(); await flushDom();
      assert.equal(errs.length, 0);
    } finally { harness.restore(); }
  });
  test(`${name}: clear durante fetch e digitar o mesmo valor consulta de novo e descarta a antiga`, async () => {
    const harness = setupDomHarness(); const results = []; const resolvers = [];
    try {
      await mk(harness, { [fetchProp]: () => new Promise((r) => { resolvers.push(r); }), [res]: (d) => results.push(d) });
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await typeBlur(input, v1);
      const btn = harness.document.querySelector(`button[aria-label="Limpar"], button[aria-label="Clear"], button[tabindex="-1"]`);
      assert.ok(btn, "botao limpar");
      await harness.act?.(async () => {}); 
      btn.dispatchEvent(new harness.window.MouseEvent("click", { bubbles: true })); await flushDom();
      await typeBlur(input, v1);
      assert.equal(resolvers.length, 2, "segunda consulta disparada");
      resolvers[0]({ tag: "antiga" }); await flushDom(); await flushDom();
      assert.deepEqual(results, [], "antiga descartada");
      resolvers[1]({ tag: "nova" }); await flushDom(); await flushDom();
      assert.deepEqual(results.map((r) => r.tag), ["nova"]);
    } finally { harness.restore(); }
  });
  test(`${name}: desmontar antes da resposta nao lanca nem quebra`, async () => {
    const harness = setupDomHarness(); const errors = []; let resolve;
    const onErr = (e) => errors.push(e);
    process.on("unhandledRejection", onErr); process.on("uncaughtException", onErr);
    try {
      await mk(harness, { [fetchProp]: () => new Promise((r) => { resolve = r; }) });
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await typeBlur(input, v1);
      await harness.render(h("div", null));
      await flushDom();
      resolve({ tag: "x" }); await flushDom(); await flushDom();
      await new Promise((r) => setTimeout(r, 20));
      assert.deepEqual(errors, []);
    } finally { process.off("unhandledRejection", onErr); process.off("uncaughtException", onErr); harness.restore(); }
  });
}
