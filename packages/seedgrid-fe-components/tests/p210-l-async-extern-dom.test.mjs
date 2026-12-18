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

// P210.L - consulta externa (fetch injetado): digitar o ultimo caractere, sair ANTES da resposta, resposta chega.
// Exige 1 consulta, 1 role=alert e 1 onValidation (sem consulta duplicada pelo blur).
const ASYNC_CASES = [
  { name: "SgInputCNPJ", Comp: SgInputCNPJ, id: "cnpj", value: "11.222.333/0001-81", fetchProp: "publicaCnpjFetch", flag: { validateWithPublicaCnpj: true }, notFound: null },
  { name: "SgInputCPFCNPJ", Comp: SgInputCPFCNPJ, id: "doc", value: "11.222.333/0001-81", fetchProp: "publicaCnpjFetch", flag: { validateWithPublicaCnpj: true }, notFound: null },
  { name: "SgInputPostalCode", Comp: SgInputPostalCode, id: "cep", value: "01001-000", fetchProp: "viaCepFetch", flag: { validateWithViaCep: true }, notFound: { erro: true } }
];

for (const { name, Comp, id, value, fetchProp, flag, notFound } of ASYNC_CASES) {
  test(`${name}: blur antes da resposta da consulta nao duplica fetch; um role=alert e um onValidation`, async () => {
    const harness = setupDomHarness();
    const seen = [];
    let calls = 0;
    let resolveFetch;
    const fetcher = () => { calls += 1; return new Promise((r) => { resolveFetch = r; }); };
    try {
      await harness.render(h(Comp, { id, label: "Campo", onValidation: (m) => seen.push(m), [fetchProp]: fetcher, ...flag }));
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await dispatchFocus(input);
      await dispatchInput(input, value);
      await flushDom();
      await dispatchBlur(input);
      await flushDom();
      seen.length = 0;
      resolveFetch(notFound);
      await flushDom();
      await flushDom();
      assert.ok(calls === 1, `uma unica consulta, houve ${calls}`);
      assert.ok(harness.document.querySelectorAll("[role=alert]").length === 1, "um unico role=alert");
      assert.ok(harness.document.querySelector(`#${id}-error`) !== null);
      assert.deepEqual(seen.map((m) => (m === null ? null : "msg")), ["msg"], "onValidation uma vez");
    } finally { harness.restore(); }
  });

  test(`${name}: consulta sem blur antes da resposta nao exibe erro durante a digitacao`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(h(Comp, { id, label: "Campo", [fetchProp]: async () => notFound, ...flag }));
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await dispatchFocus(input);
      await dispatchInput(input, value);
      await flushDom();
      await flushDom();
      assert.ok(harness.document.querySelector(`#${id}-error`) === null, "sem alerta ate sair do campo");
      await dispatchBlur(input);
      await flushDom();
      assert.ok(harness.document.querySelectorAll("[role=alert]").length === 1, "alerta ao sair");
    } finally { harness.restore(); }
  });
}

// Erro externo (prop error): o campo mostra o externo; o precedente difere entre os campos (so documentado, nao alterado).
const EXTERN = [
  { name: "SgInputCPFCNPJ", Comp: SgInputCPFCNPJ, id: "doc" },
  { name: "SgInputCNPJ", Comp: SgInputCNPJ, id: "cnpj" },
  { name: "SgInputPhone", Comp: SgInputPhone, id: "phone" },
  { name: "SgInputPostalCode", Comp: SgInputPostalCode, id: "cep" },
  { name: "SgInputEmail", Comp: SgInputEmail, id: "mail" }
];
for (const { name, Comp, id } of EXTERN) {
  test(`${name}: erro externo (prop error) aparece sem interacao, com um unico role=alert`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(h(Comp, { id, label: "Campo", error: "Erro do servidor" }));
      await flushDom();
      assert.match(harness.document.querySelector(`#${id}-error`)?.textContent ?? "", /Erro do servidor/);
      assert.ok(harness.document.querySelectorAll("[role=alert]").length === 1);
    } finally { harness.restore(); }
  });

  test(`${name}: erro externo continua visivel apos digitar e sair do campo (sem alerta duplicado)`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(h(Comp, { id, label: "Campo", error: "Erro do servidor" }));
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await dispatchFocus(input);
      await dispatchInput(input, "1");
      await dispatchBlur(input);
      await flushDom();
      assert.ok(harness.document.querySelector(`#${id}-error`) !== null, "ha erro visivel");
      assert.ok(harness.document.querySelectorAll("[role=alert]").length === 1, "um unico alerta");
    } finally { harness.restore(); }
  });
}

// Erro antigo exibido + valor valido com consulta pendente: o erro antigo some na hora (nao fica mentindo ate a resposta).
for (const { name, Comp, id, value, fetchProp, flag } of ASYNC_CASES) {
  test(`${name}: com erro antigo exibido, valor valido com consulta pendente limpa o erro antigo`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(h(Comp, { id, label: "Campo", [fetchProp]: () => new Promise(() => {}), ...flag }));
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await dispatchFocus(input);
      await dispatchInput(input, "1");
      await dispatchBlur(input);
      await flushDom();
      assert.ok(harness.document.querySelector(`#${id}-error`) !== null, "erro antigo exibido");
      await dispatchFocus(input);
      await dispatchInput(input, value);
      await flushDom();
      assert.ok(harness.document.querySelector(`#${id}-error`) === null, "erro antigo some com a consulta pendente");
      await dispatchInput(input, value);
      await flushDom();
      assert.ok(harness.document.querySelector(`#${id}-error`) === null, "redigitar o mesmo valor tambem");
    } finally { harness.restore(); }
  });
}
