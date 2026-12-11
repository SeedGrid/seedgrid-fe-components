// P233: SgInputNumber/SgInputCurrency no teclado virtual (Android/Gboard). O Gboard manda o digito como tecla
// de verdade, mas a virgula/ponto chega como keydown "Unidentified" (keyCode 229) e o texto ja vem alterado
// no input. Antes: "12,00" + "," virava "1.200,00" e a casa decimal travava ("1.200,50" e nao saia do lugar).
// Reproduzido no Chrome Android do emulador antes da correcao (relatorio do P233).
import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchKeyboard, dispatchFocus } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgInputNumber, SgInputCurrency, SgComponentsI18nProvider } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

const h = React.createElement;

function fireInput(el, init) {
  el.dispatchEvent(new globalThis.InputEvent("input", { bubbles: true, ...init }));
}

// No harness o React percebe o input pelo polyfill (keyup), entao o onKeyUp rodaria ANTES do onChange,
// ordem que o navegador nao tem (input vem antes do keyup). Onde a ordem importa, chama o onChange do React
// direto (props do no), na ordem do navegador.
async function reactOnChange(el) {
  const propsKey = Object.keys(el).find((k) => k.startsWith("__reactProps"));
  await act(async () => {
    el[propsKey].onChange({ currentTarget: el, target: el });
  });
  await flushDom();
}

function setNative(el, value) {
  const setter = Object.getOwnPropertyDescriptor(globalThis.HTMLInputElement.prototype, "value").set;
  const previous = el.value;
  setter.call(el, value);
  el._valueTracker?.setValue?.(previous);
}

// Tecla do teclado virtual: keydown "Unidentified" (nao da para impedir), o navegador insere o caractere
// no caret (fim do campo) e dispara input; keyup no fim.
async function softKey(el, ch) {
  await act(async () => {
    el.dispatchEvent(new globalThis.KeyboardEvent("keydown", { key: "Unidentified", keyCode: 229, bubbles: true, cancelable: true }));
    setNative(el, `${el.value}${ch}`);
    fireInput(el, { data: ch, inputType: "insertText" });
    el.dispatchEvent(new globalThis.KeyboardEvent("keyup", { key: "Unidentified", keyCode: 229, bubbles: true }));
  });
  await flushDom();
}

// Apagar no teclado virtual: keydown "Unidentified" e o ultimo caractere some.
async function softBackspace(el) {
  await act(async () => {
    el.dispatchEvent(new globalThis.KeyboardEvent("keydown", { key: "Unidentified", keyCode: 229, bubbles: true, cancelable: true }));
    setNative(el, el.value.slice(0, -1));
    fireInput(el, { inputType: "deleteContentBackward" });
    el.dispatchEvent(new globalThis.KeyboardEvent("keyup", { key: "Unidentified", keyCode: 229, bubbles: true }));
  });
  await flushDom();
}

// Digito do Gboard: keydown com a tecla real (o componente trata e da preventDefault); um teclado que ignore o
// preventDefault ainda insere o caractere antes do keyup. A tecla nao pode valer duas vezes.
async function hardKeyThatStillInserts(el, ch) {
  await act(async () => {
    el._valueTracker?.setValue?.(el.value);
    el.dispatchEvent(new globalThis.KeyboardEvent("keydown", { key: ch, bubbles: true, cancelable: true }));
  });
  await flushDom();
  setNative(el, `${el.value}${ch}`);
  await reactOnChange(el);
  await act(async () => {
    el.dispatchEvent(new globalThis.KeyboardEvent("keyup", { key: ch, bubbles: true }));
  });
  await flushDom();
}

async function hardKey(el, key) {
  el._valueTracker?.setValue?.(el.value);
  await dispatchKeyboard(el, "keydown", { key });
  await dispatchKeyboard(el, "keyup", { key });
  await flushDom();
}

const cases = [
  ["SgInputNumber", SgInputNumber, { decimals: 2 }],
  ["SgInputCurrency", SgInputCurrency, { currency: "BRL", locale: "pt-BR", showCurrencySymbol: false }]
];

for (const [name, Comp, extra] of cases) {
  async function mount(harness, props = {}) {
    const changes = [];
    await harness.render(
      h(SgComponentsI18nProvider, { locale: "pt-BR" },
        h(Comp, { id: "f", label: "V", ...extra, ...props, onChange: (v) => changes.push(v) }))
    );
    await flushDom();
    const el = harness.document.querySelector("input#f");
    await dispatchFocus(el);
    return { el, changes };
  }

  test(`${name}: Gboard 1 2 , 5 0 da 12,50 (antes: 1.200,50 travado)`, async () => {
    const harness = setupDomHarness();
    try {
      const { el, changes } = await mount(harness);
      const seen = [];
      await hardKey(el, "1"); seen.push(el.value);
      await hardKey(el, "2"); seen.push(el.value);
      await softKey(el, ","); seen.push(el.value);
      await hardKey(el, "5"); seen.push(el.value);
      await hardKey(el, "0"); seen.push(el.value);
      assert.deepEqual(seen, ["1,00", "12,00", "12,00", "12,50", "12,50"]);
      assert.equal(changes.at(-1), 12.5);
    } finally {
      harness.restore();
    }
  });

  test(`${name}: tudo pelo teclado virtual (digitos e separador Unidentified)`, async () => {
    const harness = setupDomHarness();
    try {
      const { el, changes } = await mount(harness);
      const seen = [];
      for (const ch of ["5", ",", "7", "5"]) {
        await softKey(el, ch);
        seen.push(el.value);
      }
      assert.deepEqual(seen, ["5,00", "5,00", "5,70", "5,75"]);
      assert.equal(changes.at(-1), 5.75);
    } finally {
      harness.restore();
    }
  });

  test(`${name}: ponto no teclado virtual em pt-BR tambem e o separador decimal`, async () => {
    const harness = setupDomHarness();
    try {
      const { el, changes } = await mount(harness);
      for (const ch of ["1", "2", "3", "4", ".", "5"]) await softKey(el, ch);
      assert.equal(el.value, "1.234,50");
      assert.equal(changes.at(-1), 1234.5);
    } finally {
      harness.restore();
    }
  });

  test(`${name}: apagar no teclado virtual tira o ultimo digito (decimal, depois inteiro)`, async () => {
    const harness = setupDomHarness();
    try {
      const { el, changes } = await mount(harness);
      for (const ch of ["1", "2", ",", "3", "4"]) await softKey(el, ch);
      assert.equal(el.value, "12,34");
      await softBackspace(el);
      assert.equal(el.value, "12,30");
      await softBackspace(el);
      await softBackspace(el);
      await softBackspace(el);
      assert.equal(el.value, "1,00");
      assert.equal(changes.at(-1), 1);
    } finally {
      harness.restore();
    }
  });

  test(`${name}: letra no teclado virtual e ignorada e nao fica na tela`, async () => {
    const harness = setupDomHarness();
    try {
      const { el } = await mount(harness);
      await softKey(el, "5");
      await softKey(el, "a");
      assert.equal(el.value, "5,00");
    } finally {
      harness.restore();
    }
  });

  test(`${name}: tecla tratada no keydown nao vale duas vezes se o teclado inserir mesmo assim`, async () => {
    const harness = setupDomHarness();
    try {
      const { el, changes } = await mount(harness);
      await hardKeyThatStillInserts(el, "1");
      await hardKeyThatStillInserts(el, ",");
      await hardKeyThatStillInserts(el, "2");
      assert.equal(el.value, "1,20");
      assert.equal(changes.at(-1), 1.2);
    } finally {
      harness.restore();
    }
  });

  test(`${name}: troca do texto inteiro (autopreenchimento) continua lendo o texto`, async () => {
    const harness = setupDomHarness();
    try {
      const { el, changes } = await mount(harness);
      await softKey(el, "9");
      setNative(el, "1.234,56");
      await reactOnChange(el);
      assert.equal(el.value, "1.234,56");
      assert.equal(changes.at(-1), 1234.56);
    } finally {
      harness.restore();
    }
  });
}
