// QA P210.L: rejeicao de rede libera o ref; resposta antiga; bordas CPF<->CNPJ.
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
  { name: "SgInputCNPJ", Comp: SgInputCNPJ, id: "cnpj", value: "11.222.333/0001-81", other: "1", fetchProp: "publicaCnpjFetch", flag: { validateWithPublicaCnpj: true }, notFound: null },
  { name: "SgInputCPFCNPJ", Comp: SgInputCPFCNPJ, id: "doc", value: "11.222.333/0001-81", other: "1", fetchProp: "publicaCnpjFetch", flag: { validateWithPublicaCnpj: true }, notFound: null },
  { name: "SgInputPostalCode", Comp: SgInputPostalCode, id: "cep", value: "01001-000", other: "1", fetchProp: "viaCepFetch", flag: { validateWithViaCep: true }, notFound: { erro: true } }
];
for (const { name, Comp, id, value, other, fetchProp, flag, notFound } of CASES) {
  test(`${name}: fetch rejeitado nao deixa preso; 2o blur consulta de novo`, async () => {
    const harness = setupDomHarness();
    let calls = 0; let rejectFetch;
    try {
      const fetcher = () => { calls += 1; return new Promise((_, rej) => { rejectFetch = rej; }); };
      await harness.render(h(Comp, { id, label: "C", [fetchProp]: fetcher, ...flag }));
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await dispatchFocus(input); await dispatchInput(input, value); await dispatchBlur(input);
      await flushDom();
      assert.equal(calls, 1, "pendente: blur nao duplica");
      rejectFetch(new Error("net"));
      await flushDom(); await flushDom();
      await dispatchFocus(input); await dispatchBlur(input);
      await flushDom(); await flushDom();
      assert.equal(calls, 2, "segundo blur deve consultar de novo apos falha de rede");
    } finally { harness.restore(); }
  });

  test(`${name}: resposta de valor antigo nao sobrescreve estado do valor atual`, async () => {
    const harness = setupDomHarness();
    const seen = [];
    let resolveFetch;
    try {
      const fetcher = () => new Promise((r) => { resolveFetch = r; });
      await harness.render(h(Comp, { id, label: "C", onValidation: (m) => seen.push(m), [fetchProp]: fetcher, ...flag }));
      await flushDom();
      const input = harness.document.querySelector(`input#${id}`);
      await dispatchFocus(input); await dispatchInput(input, value); await dispatchBlur(input);
      await flushDom();
      // usuario troca para outro valor (incompleto), sai do campo: erro do valor atual
      await dispatchFocus(input); await dispatchInput(input, other); await dispatchBlur(input);
      await flushDom();
      const before = harness.document.querySelector(`#${id}-error`)?.textContent ?? "";
      seen.length = 0;
      resolveFetch(notFound);
      await flushDom(); await flushDom();
      const after = harness.document.querySelector(`#${id}-error`)?.textContent ?? "";
      assert.equal(after, before, "mensagem do valor atual preservada");
      assert.deepEqual(seen, [], "sem onValidation do valor antigo");
    } finally { harness.restore(); }
  });
}

const D = (p) => async (fn) => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgInputCPFCNPJ, { id: "doc", label: "D", ...p }));
    await flushDom();
    await fn(harness, harness.document.querySelector("input#doc"));
  } finally { harness.restore(); }
};
const err = (hn) => hn.document.querySelector("#doc-error")?.textContent ?? null;

test("CPFCNPJ: CPF valido (11) sem erro; 12o digito vira CNPJ incompleto: erro so no blur, depois acompanha", async () => {
  await D({})(async (hn, input) => {
    await dispatchFocus(input);
    await dispatchInput(input, "52998224725"); await dispatchBlur(input); await flushDom();
    assert.equal(err(hn), null);
    await dispatchFocus(input);
    await dispatchInput(input, "529982247251"); await flushDom();
    assert.equal(err(hn), null, "sem alerta durante digitacao");
    await dispatchBlur(input); await flushDom();
    assert.match(err(hn), /CNPJ must have 14/);
    assert.equal(hn.document.querySelectorAll("[role=alert]").length, 1);
    await dispatchInput(input, "52998224725"); await flushDom();
    assert.equal(err(hn), null, "volta a CPF valido: limpa na hora");
  });
});
test("CPFCNPJ: CNPJ valido colado e CPF invalido completo", async () => {
  const seen = [];
  await D({ onValidation: (m) => seen.push(m) })(async (hn, input) => {
    await dispatchFocus(input);
    await dispatchInput(input, "11222333000181"); await dispatchBlur(input); await flushDom();
    assert.equal(err(hn), null); assert.equal(seen.at(-1), null);
    await dispatchInput(input, "11111111111"); await dispatchBlur(input); await flushDom();
    assert.match(err(hn), /CPF.*invalid|invalid/i);
    await dispatchInput(input, "1111111111"); await flushDom();
    assert.match(err(hn), /CPF must have 11/, "mensagem por tecla com erro exibido");
  });
});
test("CPFCNPJ: erro externo prevalece e validateOnBlur=false mostra por tecla", async () => {
  await D({ error: "Servidor" })(async (hn, input) => {
    await dispatchInput(input, "1"); await dispatchBlur(input); await flushDom();
    assert.match(err(hn), /Servidor/);
  });
  await D({ validateOnBlur: false })(async (hn, input) => {
    await dispatchInput(input, "1"); await flushDom();
    assert.match(err(hn), /CPF must have 11/);
    await dispatchInput(input, "529.982.247-25"); await flushDom();
    assert.equal(err(hn), null);
  });
});
test("CPFCNPJ: required vazio", async () => {
  await D({ required: true, requiredMessage: "OBR" })(async (hn, input) => {
    await dispatchFocus(input); await dispatchBlur(input); await flushDom();
    assert.match(err(hn), /OBR/);
    await dispatchFocus(input); await dispatchInput(input, "5"); await flushDom();
    assert.match(err(hn), /CPF must have 11/);
  });
});
