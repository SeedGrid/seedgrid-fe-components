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
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const { SgInputOTP } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

// P210.F3.T1 - SgInputOTP: o grupo aponta (aria-describedby) para o erro (id + role=alert) e para a dica;
// regiao aria-live polite anuncia quantos digitos faltam, sem anunciar no carregamento.
function slots(harness) {
  return Array.from(harness.document.querySelectorAll('input[id^="otp-slot-"]'));
}
function group(harness) {
  return harness.document.querySelector('[role="group"]');
}
function live(harness) {
  return Array.from(harness.document.querySelectorAll('[aria-live="polite"]')).map((n) => n.textContent ?? "").join("|");
}

test("erro de validacao: grupo com aria-describedby apontando para o texto com id e role=alert", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgInputOTP, { id: "otp", label: "Codigo", error: "Codigo invalido", hintText: "6 digitos" }));
    await flushDom();
    const g = group(harness);
    assert.equal(g.getAttribute("aria-invalid"), "true");
    const ids = (g.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
    const error = harness.document.getElementById("otp-error");
    assert.ok(error, "texto de erro com id estavel");
    assert.equal(error.getAttribute("role"), "alert");
    assert.match(error.textContent, /Codigo invalido/);
    assert.ok(ids.includes("otp-error"), "describedby inclui o erro");
    assert.ok(ids.includes("otp-hint") && harness.document.getElementById("otp-hint"), "describedby inclui a dica");
  } finally {
    harness.restore();
  }
});

test("sem erro nem dica: sem aria-describedby e sem aria-invalid", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgInputOTP, { id: "otp", label: "Codigo" }));
    await flushDom();
    const g = group(harness);
    assert.equal(g.getAttribute("aria-describedby"), null);
    assert.equal(g.getAttribute("aria-invalid"), null);
    assert.equal(harness.document.getElementById("otp-error"), null);
  } finally {
    harness.restore();
  }
});

test("anuncio nao verboso: nada a cada tecla; 'completo' ao fim; 'faltam N' na 1a interacao e ao sair incompleto", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgInputOTP, { id: "otp", label: "Codigo", mask: "9999" }));
    await flushDom();
    assert.ok(harness.document.querySelector('[role="status"][aria-live="polite"]'), "regiao de status existe");
    assert.equal(live(harness).replace(/\|/g, ""), "", "nada anunciado ao carregar");

    const type = async (index, char) => {
      await dispatchInput(slots(harness)[index], char);
      await flushDom();
    };
    await dispatchFocus(slots(harness)[0]);
    await flushDom();
    assert.equal(live(harness).replace(/\|/g, ""), "", "foco sozinho nao anuncia");

    await type(0, "1");
    assert.match(live(harness), /3/, "primeira interacao: faltam 3");
    await type(1, "2");
    assert.equal(live(harness).replace(/\|/g, ""), "", "segundo digito: nada anunciado");
    await type(2, "3");
    assert.equal(live(harness).replace(/\|/g, ""), "", "terceiro digito: nada anunciado");

    await dispatchBlur(harness.document.activeElement);
    await flushDom();
    assert.match(live(harness), /1/, "saiu incompleto: faltam 1");

    await dispatchFocus(slots(harness)[3]);
    await type(3, "4");
    assert.doesNotMatch(live(harness), /\d/, "completo: sem numero de faltantes");
    assert.ok(live(harness).replace(/\|/g, "").length > 0, "mensagem de completo");
  } finally {
    harness.restore();
  }
});

test("sair com o codigo completo nao anuncia faltantes; sair sem ter interagido nao anuncia", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgInputOTP, { id: "otp", label: "Codigo", mask: "99" }));
    await flushDom();
    await dispatchFocus(slots(harness)[0]);
    await dispatchBlur(slots(harness)[0]);
    await flushDom();
    assert.equal(live(harness).replace(/\|/g, ""), "", "sem interacao, nada");
    await dispatchInput(slots(harness)[0], "1");
    await dispatchInput(slots(harness)[1], "2");
    await flushDom();
    await dispatchBlur(harness.document.activeElement);
    await flushDom();
    assert.doesNotMatch(live(harness), /\d/, "completo permanece 'completo'");
  } finally {
    harness.restore();
  }
});

// P210.N - autoFocus: foca o 1o slot vazio ao montar; padrao false nao rouba o foco.
test("autoFocus: ao montar o foco vai para o slot 0; sem autoFocus o foco nao muda", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgInputOTP, { id: "otp", label: "Codigo", autoFocus: true }));
    await flushDom();
    assert.ok(slots(harness).indexOf(harness.document.activeElement) === 0, "slot 0 focado");
  } finally {
    harness.restore();
  }
  const h2 = setupDomHarness();
  try {
    await h2.render(React.createElement(SgInputOTP, { id: "otp", label: "Codigo" }));
    await flushDom();
    assert.ok(slots(h2).indexOf(h2.document.activeElement) === -1, "padrao nao foca nenhum slot");
  } finally {
    h2.restore();
  }
});

test("autoFocus com digitos: foca o primeiro slot vazio; desabilitado nao foca", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(SgInputOTP, { id: "otp", label: "Codigo", autoFocus: true, defaultValue: "12" }));
    await flushDom();
    assert.ok(slots(harness).indexOf(harness.document.activeElement) === 2, "foca o primeiro slot vazio (indice 2)");
  } finally {
    harness.restore();
  }
  const h2 = setupDomHarness();
  try {
    await h2.render(React.createElement(SgInputOTP, { id: "otp", label: "Codigo", autoFocus: true, enabled: false }));
    await flushDom();
    assert.ok(slots(h2).indexOf(h2.document.activeElement) === -1, "desabilitado nao foca nenhum slot");
  } finally {
    h2.restore();
  }
});
