// P233.F2.T3: SgInputNumber/SgInputCurrency certos ao LER o valor, ao COLAR e ao DIGITAR, em pt-BR e en-US.
// Antes: colar/autopreencher tratava o ultimo "." ou "," como decimal sem olhar o idioma (pt-BR: colar "1.234"
// dava 1 ou 1,23). Regras do dono (2026-12-10):
// - texto do usuario (colar, autopreencher, troca do texto inteiro): com os dois separadores, o ultimo e o
//   decimal; so o decimal do idioma = decimal; so o milhar do idioma = milhar se todo grupo depois da 1a
//   ocorrencia tem 3 digitos, senao decimal (ultima ocorrencia);
// - valor canonico das props (number ou string): o ponto e sempre decimal, sem milhar, em qualquer idioma;
// - digitar: sem mudanca (P233.F2.T1).
// A matriz abaixo (entrada -> texto exibido -> valor emitido) e a mesma que o Flutter usa.
import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { useForm } from "react-hook-form";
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

const COMPONENTS = [
  ["SgInputNumber", SgInputNumber, () => ({})],
  ["SgInputCurrency", SgInputCurrency, (locale) => ({ currency: locale === "pt-BR" ? "BRL" : "USD", locale, showCurrencySymbol: false })]
];

// Ler o valor (prop): entrada -> exibido por idioma/decimals -> valor que o form passa a guardar (entrada em texto).
// Ponto sempre decimal, sem milhar, nos dois idiomas.
const READ = [
  // [entrada, { "pt-BR:2": [exibido, valor], ... }]
  [1.234, { "pt-BR:2": ["1,23", 1.23], "pt-BR:0": ["1", 1], "en-US:2": ["1.23", 1.23], "en-US:0": ["1", 1] }],
  [1234.5, { "pt-BR:2": ["1.234,50", 1234.5], "pt-BR:0": ["1.234", 1234], "en-US:2": ["1,234.50", 1234.5], "en-US:0": ["1,234", 1234] }],
  [0.5, { "pt-BR:2": ["0,50", 0.5], "pt-BR:0": ["0", 0], "en-US:2": ["0.50", 0.5], "en-US:0": ["0", 0] }],
  [-1234.5, { "pt-BR:2": ["-1.234,50", -1234.5], "pt-BR:0": ["-1.234", -1234], "en-US:2": ["-1,234.50", -1234.5], "en-US:0": ["-1,234", -1234] }]
];

// Colar/autopreencher: entrada -> [exibido, valor emitido] com decimals 2 e 0.
const PASTE = {
  "pt-BR": [
    ["1.234", ["1.234,00", 1234], ["1.234", 1234]],
    ["1.234.567", ["1.234.567,00", 1234567], ["1.234.567", 1234567]],
    ["1.234,50", ["1.234,50", 1234.5], ["1.234", 1234]],
    ["12.5", ["12,50", 12.5], ["12", 12]],
    ["1234.56", ["1.234,56", 1234.56], ["1.234", 1234]],
    ["12,5", ["12,50", 12.5], ["12", 12]],
    ["-1.234,50", ["-1.234,50", -1234.5], ["-1.234", -1234]]
  ],
  "en-US": [
    ["1,234", ["1,234.00", 1234], ["1,234", 1234]],
    ["1,234,567", ["1,234,567.00", 1234567], ["1,234,567", 1234567]],
    ["1,234.50", ["1,234.50", 1234.5], ["1,234", 1234]],
    ["12,5", ["12.50", 12.5], ["12", 12]],
    ["1234,56", ["1,234.56", 1234.56], ["1,234", 1234]],
    ["12.5", ["12.50", 12.5], ["12", 12]],
    ["-1,234.50", ["-1,234.50", -1234.5], ["-1,234", -1234]]
  ]
};

// Digitar: teclas -> [exibido, valor emitido] com decimals 2 e 0 (sem mudanca do P233.F2.T1).
const TYPE = {
  "pt-BR": [
    ["1234,5", ["1.234,50", 1234.5], ["12.345", 12345]],
    ["1234.5", ["1.234,50", 1234.5], ["12.345", 12345]],
    ["1234,5⌫", ["1.234,00", 1234], ["1.234", 1234]]
  ],
  "en-US": [
    ["1234,5", ["1,234.50", 1234.5], ["12,345", 12345]],
    ["1234.5", ["1,234.50", 1234.5], ["12,345", 12345]],
    ["1234,5⌫", ["1,234.00", 1234], ["1,234", 1234]]
  ]
};

function reactProps(el) {
  return el[Object.keys(el).find((k) => k.startsWith("__reactProps"))];
}

function setNative(el, value) {
  const setter = Object.getOwnPropertyDescriptor(globalThis.HTMLInputElement.prototype, "value").set;
  const previous = el.value;
  setter.call(el, value);
  el._valueTracker?.setValue?.(previous);
}

async function paste(el, text) {
  await act(async () => {
    reactProps(el).onPaste({
      clipboardData: { getData: () => text },
      preventDefault() {},
      currentTarget: el,
      target: el
    });
  });
  await flushDom();
}

// Autopreenchimento: o navegador troca o texto inteiro e dispara input (sem keydown).
async function replaceAll(el, text) {
  setNative(el, text);
  await act(async () => {
    reactProps(el).onChange({ currentTarget: el, target: el });
  });
  await flushDom();
}

async function hardKey(el, key) {
  el._valueTracker?.setValue?.(el.value);
  await dispatchKeyboard(el, "keydown", { key });
  await dispatchKeyboard(el, "keyup", { key });
  await flushDom();
}

async function softKey(el, ch) {
  await act(async () => {
    el.dispatchEvent(new globalThis.KeyboardEvent("keydown", { key: "Unidentified", keyCode: 229, bubbles: true, cancelable: true }));
    if (ch === "Backspace") setNative(el, el.value.slice(0, -1));
    else setNative(el, `${el.value}${ch}`);
    el.dispatchEvent(new globalThis.InputEvent("input", { bubbles: true }));
    el.dispatchEvent(new globalThis.KeyboardEvent("keyup", { key: "Unidentified", keyCode: 229, bubbles: true }));
  });
  await flushDom();
}

const keysOf = (seq) => [...seq].map((c) => (c === "⌫" ? "Backspace" : c));

for (const [name, Comp, extraOf] of COMPONENTS) {
  for (const locale of ["pt-BR", "en-US"]) {
    for (const decimals of [2, 0]) {
      const tag = `${name} ${locale} decimals ${decimals}`;
      const di = decimals === 2 ? 1 : 2;

      async function mount(harness, props = {}) {
        const changes = [];
        await harness.render(
          h(SgComponentsI18nProvider, { locale },
            h(Comp, { id: "f", label: "V", decimals, ...extraOf(locale), ...props, onChange: (v) => changes.push(v) }))
        );
        await flushDom();
        const el = harness.document.querySelector("input#f");
        return { el, changes };
      }

      for (const [input, expected] of READ) {
        const [display, value] = expected[`${locale}:${decimals}`];
        for (const asText of [false, true]) {
          const raw = asText ? String(input) : input;
          const shown = JSON.stringify(raw);

          test(`${tag}: ler inputProps.value ${shown} -> ${display}`, async () => {
            const harness = setupDomHarness();
            try {
              const { el } = await mount(harness, { inputProps: { value: raw } });
              assert.equal(el.value, display);
            } finally {
              harness.restore();
            }
          });

          test(`${tag}: ler inputProps.defaultValue ${shown} -> ${display}`, async () => {
            const harness = setupDomHarness();
            try {
              const { el } = await mount(harness, { inputProps: { defaultValue: raw } });
              assert.equal(el.value, display);
            } finally {
              harness.restore();
            }
          });

          test(`${tag}: ler defaultValues/setValue do form ${shown} -> ${display}`, async () => {
            const harness = setupDomHarness();
            const ref = {};
            function Host() {
              const form = useForm({ defaultValues: { f: raw } });
              ref.form = form;
              return h(SgComponentsI18nProvider, { locale },
                h(Comp, { id: "f", label: "V", name: "f", control: form.control, decimals, ...extraOf(locale) }));
            }
            try {
              await harness.render(h(Host));
              await flushDom();
              const el = harness.document.querySelector("input#f");
              assert.equal(el.value, display, "defaultValues");
              if (asText) assert.equal(ref.form.getValues("f"), value, "texto vira numero no form");
              await act(async () => { ref.form.setValue("f", 7); });
              await flushDom();
              await act(async () => { ref.form.setValue("f", raw); });
              await flushDom();
              assert.equal(el.value, display, "setValue");
              if (asText) assert.equal(ref.form.getValues("f"), value, "setValue em texto vira numero no form");
            } finally {
              harness.restore();
            }
          });
        }
      }

      for (const row of PASTE[locale]) {
        const [input] = row;
        const [display, value] = row[di];
        for (const [how, act_] of [["colar", paste], ["autopreencher", replaceAll]]) {
          test(`${tag}: ${how} ${JSON.stringify(input)} -> ${display} (${value})`, async () => {
            const harness = setupDomHarness();
            try {
              const { el, changes } = await mount(harness);
              await dispatchFocus(el);
              await act_(el, input);
              assert.equal(el.value, display);
              assert.equal(changes.at(-1), value);
            } finally {
              harness.restore();
            }
          });
        }
      }

      for (const row of TYPE[locale]) {
        const [seq] = row;
        const [display, value] = row[di];
        for (const [how, press] of [["teclado", hardKey], ["teclado virtual", softKey]]) {
          test(`${tag}: digitar (${how}) ${seq} -> ${display} (${value})`, async () => {
            const harness = setupDomHarness();
            try {
              const { el, changes } = await mount(harness);
              await dispatchFocus(el);
              for (const k of keysOf(seq)) await press(el, k);
              assert.equal(el.value, display);
              assert.equal(changes.at(-1), value);
            } finally {
              harness.restore();
            }
          });
        }
      }
    }
  }
}
