import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") return { extend() { return { configure() { return this; } }; } };
  return originalLoad.call(this, request, parent, isMain);
};
const { SgInputCPFCNPJ, SgInputCNPJ, SgInputPhone, SgInputPostalCode, SgInputEmail } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;

// P210.L - variante candidata: mesmo padrao do SgInputCPF (P210.K) nos demais campos validados.
// partials: digitacao que produz erro; valid: valor valido que limpa o erro ja exibido.
const CASES = [
  { name: "SgInputCPFCNPJ", Comp: SgInputCPFCNPJ, id: "doc", partials: ["1", "529.982.247", "111.111.111-11"], valid: "529.982.247-25" },
  { name: "SgInputCNPJ", Comp: SgInputCNPJ, id: "cnpj", partials: ["1", "11.111.111/0001-1", "11.111.111/0001-11"], valid: "11.222.333/0001-81" },
  { name: "SgInputPhone", Comp: SgInputPhone, id: "phone", partials: ["1", "(11) 9"], valid: "(11) 91234-5678" },
  { name: "SgInputPostalCode", Comp: SgInputPostalCode, id: "cep", partials: ["1", "0100"], valid: "01001-000" },
  { name: "SgInputEmail", Comp: SgInputEmail, id: "mail", partials: ["a", "a@", "a@b"], valid: "ana@empresa.com.br" }
];

for (const { name, Comp, id, partials, valid } of CASES) {
  const err = (d) => d.querySelector(`#${id}-error`);

  test(`${name}: digitar valor invalido nao insere o alerta; ele nasce ao sair do campo`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(h(Comp, { id, label: "Campo" }));
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await dispatchFocus(input);
      for (const p of partials) {
        await dispatchInput(input, p);
        await flushDom();
        assert.ok(err(harness.document) === null, `sem alerta durante a digitacao (${p})`);
        assert.ok(input.getAttribute("aria-invalid") === null);
      }
      await dispatchBlur(input);
      await flushDom();
      const alert = err(harness.document);
      assert.ok(alert, "alerta inserido no blur");
      assert.equal(alert.getAttribute("role"), "alert");
      assert.equal(input.getAttribute("aria-invalid"), "true");
    } finally { harness.restore(); }
  });

  test(`${name}: com erro ja exibido, digitar valor valido limpa na hora; onValidation segue a cada tecla`, async () => {
    const harness = setupDomHarness();
    const seen = [];
    try {
      await harness.render(h(Comp, { id, label: "Campo", onValidation: (m) => seen.push(m) }));
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await dispatchInput(input, partials[0]);
      await flushDom();
      assert.ok(seen.at(-1), "onValidation recebe a mensagem mesmo sem exibir");
      assert.ok(err(harness.document) === null);
      await dispatchBlur(input);
      await flushDom();
      assert.ok(err(harness.document), "erro exibido no blur");
      await dispatchInput(input, valid);
      await flushDom();
      assert.ok(err(harness.document) === null, "valor valido limpa o erro ja exibido");
      assert.ok(seen.at(-1) === null);
    } finally { harness.restore(); }
  });

  test(`${name}: validateOnBlur=false mantem o erro durante a digitacao`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(h(Comp, { id, label: "Campo", validateOnBlur: false }));
      await flushDom();
      await dispatchInput(harness.document.querySelector(`input#${id}`), partials[0]);
      await flushDom();
      assert.ok(err(harness.document), "erro a cada tecla com validateOnBlur=false");
    } finally { harness.restore(); }
  });

  test(`${name}: no blur ha uma unica insercao de role=alert e onValidation vem uma vez, sem null antes`, async () => {
    const harness = setupDomHarness();
    const seen = [];
    try {
      await harness.render(h(Comp, { id, label: "Campo", onValidation: (m) => seen.push(m) }));
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await dispatchFocus(input);
      await dispatchInput(input, partials.at(-1));
      await flushDom();
      seen.length = 0;
      const added = [];
      const mo = new harness.window.MutationObserver((records) => {
        for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) added.push(n);
      });
      mo.observe(harness.document.body, { subtree: true, childList: true });
      await dispatchBlur(input);
      await flushDom();
      mo.disconnect();
      assert.equal(added.filter((n) => n.getAttribute("role") === "alert").length, 1, "uma insercao de role=alert");
      assert.equal(harness.document.querySelectorAll("[role=alert]").length, 1, "um unico role=alert no documento");
      assert.deepEqual(seen.map((m) => (m === null ? null : "msg")), ["msg"], "onValidation uma vez, com a mensagem");
    } finally { harness.restore(); }
  });
}
