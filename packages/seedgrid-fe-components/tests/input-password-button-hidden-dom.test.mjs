import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchMouse } from "./dom-harness.mjs";

// Guardiao (P243.F4.T9, D18): o botao "mostrar senha" do SgInputPassword fica FORA do Tab e escondido do leitor de tela
// (tabindex=-1 e aria-hidden=true); a senha nunca e anunciada. Continua funcionando por clique.
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const S = require("../dist/sandbox.cjs");
Module._load = originalLoad;

async function mount(fn) {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(S.SgInputPassword, { id: "pw", label: "Senha" }));
    await flushDom();
    const input = harness.document.querySelector("input#pw");
    assert.ok(input, "input renderizado");
    await fn(harness, input);
  } finally {
    harness.restore();
  }
}

test("SgInputPassword: botao mostrar senha tem tabindex=-1 e aria-hidden=true", async () => {
  await mount(async (harness) => {
    const button = harness.document.querySelector('button[aria-label="Show password"]');
    assert.ok(button, "botao presente");
    assert.equal(button.getAttribute("tabindex"), "-1", "fora do Tab");
    assert.equal(button.getAttribute("aria-hidden"), "true", "escondido do leitor de tela");
    assert.equal(button.getAttribute("aria-pressed"), null, "sem aria-pressed");
  });
});

test("SgInputPassword: o clique alterna password/text e o rotulo troca, mantendo tabindex e aria-hidden", async () => {
  await mount(async (harness, input) => {
    const doc = harness.document;
    assert.equal(input.type, "password");
    await dispatchMouse(doc.querySelector('button[aria-label="Show password"]'), "click");
    await flushDom();
    assert.equal(input.type, "text");
    const hide = doc.querySelector('button[aria-label="Hide password"]');
    assert.ok(hide, "rotulo trocou para ocultar");
    assert.equal(hide.getAttribute("tabindex"), "-1");
    assert.equal(hide.getAttribute("aria-hidden"), "true");
    assert.equal(hide.getAttribute("aria-pressed"), null);
    await dispatchMouse(hide, "click");
    await flushDom();
    assert.equal(input.type, "password");
    assert.ok(doc.querySelector('button[aria-label="Show password"]'));
  });
});

test("SgInputPassword: nenhuma regiao anuncia a senha (sem aria-live/role=status com o valor)", async () => {
  await mount(async (harness, input) => {
    const doc = harness.document;
    input.value = "Segredo123";
    await dispatchMouse(doc.querySelector('button[aria-label="Show password"]'), "click");
    await flushDom();
    for (const el of doc.querySelectorAll("[aria-live], [role=status], [role=alert]")) {
      assert.ok(!(el.textContent ?? "").includes("Segredo123"), "a senha nao aparece em regiao anunciada");
    }
  });
});
