import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

// Guardiao (P243.F4.T22): `required` em todo campo de texto chega ao DOM como aria-required="true" no input,
// com asterisco no rotulo, sem atributo `required` nativo (a validacao e do componente, nao do navegador).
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

// SgInputTextArea: o container de props e `textareaProps` e ele nao desenha asterisco (achado relatado em P243.F4.T22).
const fields = [
  "SgInputText", "SgInputEmail", "SgInputPhone", "SgInputTextArea", "SgInputCPF", "SgInputCNPJ", "SgInputCPFCNPJ",
  "SgInputPostalCode", "SgInputBirthDate", "SgInputDate", "SgInputDateTime", "SgInputPassword"
];

for (const name of fields) {
  const isTextArea = name === "SgInputTextArea";
  const passthrough = isTextArea ? "textareaProps" : "inputProps";
  const Component = S[name];
  async function mount(props, fn) {
    const harness = setupDomHarness();
    try {
      await harness.render(React.createElement(Component, { id: "x", label: "Campo", ...props }));
      await flushDom();
      const el = harness.document.querySelector("input#x, textarea#x");
      assert.ok(el, `${name}: campo renderizado`);
      await fn(harness, el);
    } finally {
      harness.restore();
    }
  }

  test(`${name}: required => aria-required="true", asterisco, sem required nativo`, async () => {
    await mount({ required: true }, async (harness, el) => {
      assert.equal(el.getAttribute("aria-required"), "true");
      assert.equal(el.hasAttribute("required"), false);
      if (!isTextArea) assert.ok(harness.document.body.textContent.includes("*"), "asterisco no rotulo");
    });
  });

  test(`${name}: required vence o aria-required do consumidor`, async () => {
    await mount({ required: true, [passthrough]: { "aria-required": "false" } }, async (_h, el) => {
      assert.equal(el.getAttribute("aria-required"), "true");
    });
  });

  test(`${name}: sem required nada muda e o aria-required do consumidor e preservado`, async () => {
    await mount({}, async (harness, el) => {
      assert.equal(el.hasAttribute("aria-required"), false);
      assert.equal(el.hasAttribute("required"), false);
      assert.equal(harness.document.body.textContent.includes("*"), false);
    });
    await mount({ required: false, [passthrough]: { "aria-required": "true" } }, async (_h, el) => {
      assert.equal(el.getAttribute("aria-required"), "true");
    });
  });
}

// P243.F4.T22: o erro de "obrigatorio" do SgInputText sai ao digitar; so ele (a cadeia de validacao segue ao sair do campo (onExit)).
const valid = { SgInputText: "abc", SgInputEmail: "a@b.com", SgInputPhone: "(11) 91234-5678", SgInputCPF: "529.982.247-25" };
for (const [name, val] of Object.entries(valid)) {
  test(`${name}: erro de obrigatorio some ao digitar valor valido`, async () => {
    const hr = setupDomHarness();
    try {
      await hr.render(React.createElement(S[name], { id: "x", label: "L", required: true, requiredMessage: "OBRIG" }));
      const el = hr.document.querySelector("#x");
      await dispatchFocus(el); await dispatchBlur(el); await flushDom();
      assert.match(hr.document.body.textContent, /OBRIG/);
      await dispatchInput(el, val); await flushDom();
      assert.doesNotMatch(hr.document.body.textContent, /OBRIG/);
    } finally { hr.restore(); }
  });
}

test("SgInputText: required + minLength: digitar apos o erro de obrigatorio limpa sem trocar por 'minimo' nem rodar validation a cada tecla (so ao sair do campo, onExit)", async () => {
  const hr = setupDomHarness();
  let calls = 0;
  try {
    await hr.render(React.createElement(S.SgInputText, {
      id: "x", label: "L", required: true, requiredMessage: "OBRIG", minLength: 5, minLengthMessage: "MINIMO",
      validation: () => { calls++; return null; }
    }));
    const el = hr.document.querySelector("#x");
    await dispatchFocus(el); await dispatchBlur(el); await flushDom();
    assert.match(hr.document.body.textContent, /OBRIG/);
    const before = calls;
    await dispatchInput(el, "a"); await flushDom();
    assert.doesNotMatch(hr.document.body.textContent, /OBRIG|MINIMO/);
    await dispatchInput(el, "ab"); await flushDom();
    assert.equal(calls, before, "validation custom nao roda a cada tecla");
    await dispatchBlur(el); await flushDom();
    assert.match(hr.document.body.textContent, /MINIMO/, "a cadeia roda ao sair do campo (onExit)");
  } finally { hr.restore(); }
});

test("SgInputText: so o erro de obrigatorio some ao digitar; erro de validation custom permanece ate sair do campo (onExit)", async () => {
  const hr = setupDomHarness();
  try {
    await hr.render(React.createElement(S.SgInputText, {
      id: "x", label: "L", required: true, requiredMessage: "OBRIG", validation: (v) => (v === "ruim" ? "CUSTOM" : null)
    }));
    const el = hr.document.querySelector("#x");
    await dispatchInput(el, "ruim"); await dispatchFocus(el); await dispatchBlur(el); await flushDom();
    assert.match(hr.document.body.textContent, /CUSTOM/);
    await dispatchInput(el, "outro"); await flushDom();
    assert.match(hr.document.body.textContent, /CUSTOM/, "erro que nao e o de obrigatorio permanece ate sair do campo");
  } finally { hr.restore(); }
});

test("SgInputText: erro de obrigatorio nao some com valor vazio (apagar o campo)", async () => {
  const hr = setupDomHarness();
  try {
    // validation devolve a mesma mensagem de obrigatorio com valor preenchido: o erro existe com o campo cheio e some so se o gatilho ignorar o vazio.
    await hr.render(React.createElement(S.SgInputText, {
      id: "x", label: "L", required: true, requiredMessage: "OBRIG", validation: (v) => (v === "x" ? "OBRIG" : null)
    }));
    const el = hr.document.querySelector("#x");
    await dispatchInput(el, "x"); await dispatchFocus(el); await dispatchBlur(el); await flushDom();
    assert.match(hr.document.body.textContent, /OBRIG/);
    await dispatchInput(el, ""); await flushDom();
    assert.match(hr.document.body.textContent, /OBRIG/, "valor vazio nao limpa o erro");
  } finally { hr.restore(); }
});

test("SgInputText: onValidation(null) ao digitar o primeiro caractere apos o erro de obrigatorio", async () => {
  const hr = setupDomHarness();
  const calls = [];
  try {
    await hr.render(React.createElement(S.SgInputText, {
      id: "x", label: "L", required: true, requiredMessage: "OBRIG", onValidation: (m) => calls.push(m)
    }));
    const el = hr.document.querySelector("#x");
    await dispatchFocus(el); await dispatchBlur(el); await flushDom();
    assert.equal(calls.at(-1), "OBRIG");
    await dispatchInput(el, "a"); await flushDom();
    assert.equal(calls.at(-1), null);
  } finally { hr.restore(); }
});
