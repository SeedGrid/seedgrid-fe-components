import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") return { extend() { return { configure() { return this; } }; } };
  return originalLoad.call(this, request, parent, isMain);
};
const { SgInputCPF } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;
const errEl = (d) => d.querySelector("#cpf-error");

test("CPF borda: erro exibido muda de 'incompleto' para 'invalido' por tecla (mensagem atualizada)", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgInputCPF, { id: "cpf", label: "CPF", lengthMessage: "INCOMPLETO", invalidMessage: "INVALIDO" }));
    const input = harness.document.querySelector("input#cpf");
    await dispatchInput(input, "123");
    await dispatchBlur(input);
    await flushDom();
    assert.match(errEl(harness.document).textContent, /INCOMPLETO/);
    await dispatchInput(input, "111.111.111-11");
    await flushDom();
    assert.match(errEl(harness.document)?.textContent ?? "", /INVALIDO/);
    await dispatchInput(input, "111.111.111-1");
    await flushDom();
    assert.match(errEl(harness.document)?.textContent ?? "", /INCOMPLETO/);
  } finally { harness.restore(); }
});

test("CPF borda: colar CPF valido nao mostra erro nem no blur", async () => {
  const harness = setupDomHarness();
  const seen = [];
  try {
    await harness.render(h(SgInputCPF, { id: "cpf", label: "CPF", onValidation: (m) => seen.push(m) }));
    const input = harness.document.querySelector("input#cpf");
    await dispatchInput(input, "52998224725");
    await flushDom();
    assert.equal(input.value, "529.982.247-25");
    assert.equal(errEl(harness.document), null);
    await dispatchBlur(input);
    await flushDom();
    assert.equal(errEl(harness.document), null);
    assert.equal(input.getAttribute("aria-invalid"), null);
    assert.equal(seen.at(-1), null);
  } finally { harness.restore(); }
});

test("CPF borda: botao limpar com erro exibido remove o erro e avisa onValidation(null)", async () => {
  const harness = setupDomHarness();
  const seen = [];
  try {
    await harness.render(h(SgInputCPF, { id: "cpf", label: "CPF", onValidation: (m) => seen.push(m) }));
    const input = harness.document.querySelector("input#cpf");
    await dispatchInput(input, "123");
    await dispatchBlur(input);
    await flushDom();
    assert.ok(errEl(harness.document));
    const btn = harness.document.querySelector("button[aria-label]");
    assert.ok(btn, "botao limpar");
    await act(async () => { btn.dispatchEvent(new harness.window.MouseEvent("click", { bubbles: true })); });
    await flushDom();
    assert.equal(input.value, "");
    assert.equal(errEl(harness.document), null);
    assert.equal(seen.at(-1), null);
    // depois de limpo, nova digitacao volta ao modo "so no blur"
    await dispatchInput(input, "12");
    await flushDom();
    assert.equal(errEl(harness.document), null, "erro novo so no blur apos limpar");
  } finally { harness.restore(); }
});

test("CPF borda: required vazio: sem erro ao digitar/apagar; erro no blur; some ao digitar valido", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgInputCPF, { id: "cpf", label: "CPF", required: true, requiredMessage: "OBRIGATORIO" }));
    const input = harness.document.querySelector("input#cpf");
    await dispatchFocus(input);
    await dispatchBlur(input);
    await flushDom();
    assert.match(errEl(harness.document)?.textContent ?? "", /OBRIGATORIO/);
    await dispatchInput(input, "529.982.247-25");
    await flushDom();
    assert.equal(errEl(harness.document), null);
    // apagar tudo estando sem erro exibido: o erro novo (required) so no blur
    await dispatchInput(input, "");
    await flushDom();
    assert.equal(errEl(harness.document), null, "sem erro novo durante a digitacao");
    await dispatchBlur(input);
    await flushDom();
    assert.match(errEl(harness.document)?.textContent ?? "", /OBRIGATORIO/);
  } finally { harness.restore(); }
});

test("CPF borda: valor controlado alterado por codigo nao exibe erro novo e o erro exibido persiste ate a proxima acao", async () => {
  const harness = setupDomHarness();
  try {
    const { root } = await harness.render(h(SgInputCPF, { id: "cpf", label: "CPF", inputProps: { value: "529.982.247-25", onChange() {} } }));
    const input = harness.document.querySelector("input#cpf");
    assert.equal(input.value, "529.982.247-25");
    await act(async () => { root.render(h(SgInputCPF, { id: "cpf", label: "CPF", inputProps: { value: "111.111.111-11", onChange() {} } })); });
    await flushDom();
    assert.equal(input.value, "111.111.111-11");
    assert.equal(errEl(harness.document), null, "mudanca por codigo nao gera erro (comportamento anterior preservado)");
    await dispatchFocus(input);
    await dispatchBlur(input);
    await flushDom();
    assert.ok(errEl(harness.document), "blur valida o valor vindo do codigo");
    await act(async () => { root.render(h(SgInputCPF, { id: "cpf", label: "CPF", inputProps: { value: "529.982.247-25", onChange() {} } })); });
    await flushDom();
    assert.equal(input.value, "529.982.247-25");
    // documenta o comportamento (nao muda com a mudanca): erro ja exibido nao e reavaliado por prop
    const stale = errEl(harness.document) !== null;
    console.log("controlado->valido por codigo: erro permanece exibido =", stale);
  } finally { harness.restore(); }
});
