import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { createRequire } from "node:module";
import React from "react";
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
const { SgInputCPF, SgInputOTP } = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const h = React.createElement;

// P210.K - achados do NVDA (Guidepup) de 2026-12-17.

// CPF: o NVDA nao falava "CPF invalido" ao sair com Tab porque o role=alert era inserido durante a digitacao
// (engolido pelo eco do caractere) e, no blur, o texto ja existia (nada novo a anunciar). Agora o erro NOVO
// so e inserido no blur; o role=alert nasce quando o usuario sai do campo (igual ao SgInputTextArea).
test("SgInputCPF: digitar CPF invalido nao insere o alerta; ele nasce ao sair do campo", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgInputCPF, { id: "cpf", label: "CPF" }));
    await flushDom();
    const input = harness.document.querySelector("input#cpf");
    await dispatchFocus(input);
    for (const partial of ["1", "111.111.111", "111.111.111-11"]) {
      await dispatchInput(input, partial);
      await flushDom();
      assert.ok(harness.document.querySelector("#cpf-error") === null, `sem alerta durante a digitacao (${partial})`);
      assert.equal(input.getAttribute("aria-invalid"), null);
    }
    await dispatchBlur(input);
    await flushDom();
    const alert = harness.document.querySelector("#cpf-error");
    assert.ok(alert, "alerta inserido no blur");
    assert.equal(alert.getAttribute("role"), "alert");
    assert.match(alert.textContent, /\S/);
    assert.equal(input.getAttribute("aria-invalid"), "true");
  } finally {
    harness.restore();
  }
});

test("SgInputCPF: com erro ja exibido, digitar atualiza/limpa o erro na hora; onValidation continua a cada tecla", async () => {
  const harness = setupDomHarness();
  const seen = [];
  try {
    await harness.render(h(SgInputCPF, { id: "cpf", label: "CPF", onValidation: (m) => seen.push(m) }));
    await flushDom();
    const input = harness.document.querySelector("input#cpf");
    await dispatchInput(input, "123");
    await flushDom();
    assert.ok(seen.at(-1), "onValidation recebe a mensagem mesmo sem exibir");
    assert.ok(harness.document.querySelector("#cpf-error") === null);
    await dispatchBlur(input);
    await flushDom();
    assert.ok(harness.document.querySelector("#cpf-error"), "erro exibido no blur");
    await dispatchInput(input, "529.982.247-25");
    await flushDom();
    assert.ok(harness.document.querySelector("#cpf-error") === null, "CPF valido limpa o erro ja exibido");
    assert.equal(seen.at(-1), null);
  } finally {
    harness.restore();
  }
});

test("SgInputCPF: validateOnBlur=false mantem o erro durante a digitacao", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgInputCPF, { id: "cpf", label: "CPF", validateOnBlur: false, lengthMessage: "CPF incompleto" }));
    await flushDom();
    await dispatchInput(harness.document.querySelector("input#cpf"), "123");
    await flushDom();
    assert.match(harness.document.querySelector("#cpf-error")?.textContent ?? "", /CPF incompleto/);
  } finally {
    harness.restore();
  }
});

// OTP: a regiao de status ja esta no DOM desde a montagem e o MESMO elemento muda de texto (regiao criada
// junto com o texto e ignorada por leitores). Guarda do padrao; fala nao provada com NVDA.
test("SgInputOTP: a regiao status e o mesmo no inicial e depois; so o texto muda", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(h(SgInputOTP, { id: "otp", label: "Codigo", mask: "999" }));
    await flushDom();
    const region = harness.document.querySelector('[role="status"][aria-live="polite"]');
    assert.ok(region, "regiao presente desde a montagem");
    assert.equal(region.textContent, "");
    await dispatchInput(harness.document.querySelector("#otp-slot-0"), "1");
    await flushDom();
    assert.ok(harness.document.querySelector('[role="status"][aria-live="polite"]') === region, "mesmo elemento (nao remontado)");
    assert.match(region.textContent, /2/);
  } finally {
    harness.restore();
  }
});

// Stepper: exemplos do showcase sem nome (o campo era falado como "botao de rotacao" sem rotulo).
test("showcase SgStepperInput: exemplos somente leitura, desabilitado e com erro tem ariaLabel", () => {
  const src = fs.readFileSync(new URL("../../../apps/showcase/src/app/components/sg-stepper-input/page.tsx", import.meta.url), "utf8");
  for (const id of ["stepper-readonly", "stepper-disabled", "stepper-error"]) {
    const line = src.split(/\r?\n/).find((l) => l.includes(`<SgStepperInput id="${id}" `) && l.startsWith("            <SgStepperInput")); // so os exemplos da pagina (nao o texto do playground);
    assert.ok(line, `exemplo ${id} encontrado`);
    assert.match(line, /ariaLabel=/, `${id} com ariaLabel`);
  }
});

// Duplicidade ao sair do CPF: o alerta nasce UMA vez no blur (mesma estrutura do SgInputTextArea) e o
// consumidor recebe onValidation UMA vez com a mensagem (antes: null do SgInputText e depois a mensagem).
test("SgInputCPF: no blur ha uma unica insercao de role=alert e onValidation vem uma vez, sem null antes", async () => {
  const harness = setupDomHarness();
  const seen = [];
  try {
    await harness.render(h(SgInputCPF, { id: "cpf", label: "CPF", onValidation: (m) => seen.push(m) }));
    await flushDom();
    const input = harness.document.querySelector("input#cpf");
    await dispatchFocus(input);
    await dispatchInput(input, "111.111.111-11");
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
    const alerts = added.filter((n) => n.getAttribute("role") === "alert");
    assert.ok(alerts.length === 1, "uma insercao de role=alert no blur, houve " + alerts.length);
    assert.ok(harness.document.querySelectorAll("[role=alert]").length === 1, "um unico role=alert no documento");
    assert.deepEqual(seen.map((m) => (m === null ? null : "msg")), ["msg"], "onValidation uma vez, com a mensagem");
  } finally {
    harness.restore();
  }
});

// R3: chaves do showcase do Stepper nos 5 idiomas e o .sample sincronizado com o snippet do playground.
test("showcase SgStepperInput: chaves ariaLabel* nos 5 idiomas e .sample igual ao snippet do page.tsx", () => {
  const base = new URL("../../../apps/showcase/src/", import.meta.url);
  for (const lang of ["en-US", "es", "fr", "pt-BR", "pt-PT"]) {
    const json = JSON.parse(fs.readFileSync(new URL(`i18n/${lang}.json`, base), "utf8").replace(/^\uFEFF/, ""));
    for (const key of ["ariaLabelReadonly", "ariaLabelDisabled", "ariaLabelError"]) {
      const v = json[`showcase.component.stepperInput.${key}`];
      assert.ok(typeof v === "string" && v.trim().length > 0, `${lang}: ${key}`);
    }
  }
  const page = fs.readFileSync(new URL("app/components/sg-stepper-input/page.tsx", base), "utf8");
  const sample = fs.readFileSync(new URL("app/components/sg-stepper-input/samples/read-only-e-disabled.tsx.sample", base), "utf8");
  for (const id of ["stepper-readonly", "stepper-disabled"]) {
    const re = new RegExp(`id="${id}" ariaLabel="([^"]+)"`);
    const fromPage = page.match(re)?.[1];
    const fromSample = sample.match(re)?.[1];
    assert.ok(fromPage && fromPage === fromSample, `${id}: snippet e .sample com o mesmo ariaLabel`);
  }
  assert.match(sample, /id="stepper-error" ariaLabel="[^"]+"/);
});
