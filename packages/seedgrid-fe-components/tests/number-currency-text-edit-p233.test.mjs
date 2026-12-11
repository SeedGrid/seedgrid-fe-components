// P233.F2.T3, decisao P233.D4 do dono (2026-12-10): EDICAO SOBRE O TEXTO EXIBIDO pelo proprio campo (1 caractere
// inserido ou apagado, ou trecho selecionado trocado por no maximo 1 caractere, em qualquer posicao que nao seja a
// tecla no fim) e lida ESTRITAMENTE pelo idioma: o separador de milhar do idioma e sempre milhar (sai) e o decimal
// do idioma e sempre decimal. A tecla no fim continua na maquina de teclas; colar/autopreencher (mais de 1
// caractere) continua com a regra dos grupos de 3; a leitura da prop nao muda.
// Antes (pt-BR, decimals 0): "1.234", apagar o "2" -> "1.34" era lido pela regra de colar (grupo "34" nao tem 3
// digitos -> "." decimal) e dava 1.
// A matriz abaixo (estado inicial -> edicao -> exibido -> valor) e a mesma que o Flutter espelha.
import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchKeyboard, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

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

// Currency com o simbolo exibido (padrao): o prefixo/sufixo nao pode atrapalhar a deteccao.
const COMPONENTS = [
  ["SgInputNumber", SgInputNumber, () => ({})],
  ["SgInputCurrency", SgInputCurrency, (locale) => ({ currency: locale === "pt-BR" ? "BRL" : "USD", locale })]
];

// [idioma, decimals, valor inicial (prop), texto inicial exibido, edicao, exibido, valor, emissoes de onChange]
// edicao: { start, end, insert } sobre o texto exibido (selecao [start, end) trocada por `insert`).
// hard: tecla equivalente no teclado fisico (selecao [start, end) + tecla).
// emissoes: quantas vezes o onChange e chamado. Edicao que nao muda o valor (apagar o milhar) nao emite.
const CASES = [
  ["pt-BR", 0, 1234, "1.234", "apagar o 2", { start: 2, end: 3, insert: "" }, { start: 3, end: 3, key: "Backspace" }, "134", 134, 1],
  ["pt-BR", 2, 1234.5, "1.234,50", "digitar 9 depois de 1.", { start: 2, end: 2, insert: "9" }, { start: 2, end: 2, key: "9" }, "19.234,50", 19234.5, 1],
  ["pt-BR", 2, 2.5, "2,50", "selecionar 50 e digitar 7", { start: 2, end: 4, insert: "7" }, { start: 2, end: 4, key: "7" }, "2,70", 2.7, 1],
  ["pt-BR", 2, 1234.5, "1.234,50", "apagar o .", { start: 1, end: 2, insert: "" }, { start: 2, end: 2, key: "Backspace" }, "1.234,50", 1234.5, 0],
  ["en-US", 0, 1234, "1,234", "apagar o 2", { start: 2, end: 3, insert: "" }, { start: 2, end: 2, key: "Delete" }, "134", 134, 1],
  ["en-US", 2, 1234.5, "1,234.50", "digitar 9 depois de 1,", { start: 2, end: 2, insert: "9" }, { start: 2, end: 2, key: "9" }, "19,234.50", 19234.5, 1],
  ["en-US", 2, 2.5, "2.50", "selecionar 50 e digitar 7", { start: 2, end: 4, insert: "7" }, { start: 2, end: 4, key: "7" }, "2.70", 2.7, 1],
  ["en-US", 2, 1234.5, "1,234.50", "apagar o ,", { start: 1, end: 2, insert: "" }, { start: 2, end: 2, key: "Backspace" }, "1,234.50", 1234.5, 0]
];

function setNative(el, value) {
  const setter = Object.getOwnPropertyDescriptor(globalThis.HTMLInputElement.prototype, "value").set;
  const previous = el.value;
  setter.call(el, value);
  el._valueTracker?.setValue?.(previous);
}

// Teclado virtual/IME: keydown "Unidentified", o texto ja vem alterado no input, com o caret depois da edicao.
async function softEdit(el, { start, end, insert }) {
  await act(async () => {
    el.dispatchEvent(new globalThis.KeyboardEvent("keydown", { key: "Unidentified", keyCode: 229, bubbles: true, cancelable: true }));
    const next = `${el.value.slice(0, start)}${insert}${el.value.slice(end)}`;
    setNative(el, next);
    const caret = start + insert.length;
    el.setSelectionRange(caret, caret);
    el.dispatchEvent(new globalThis.InputEvent("input", { bubbles: true }));
    el.dispatchEvent(new globalThis.KeyboardEvent("keyup", { key: "Unidentified", keyCode: 229, bubbles: true }));
  });
  await flushDom();
}

// Teclado fisico: caret/selecao no meio do texto + tecla.
async function hardEdit(el, { start, end, key }) {
  el.setSelectionRange(start, end);
  el._valueTracker?.setValue?.(el.value);
  await dispatchKeyboard(el, "keydown", { key });
  await dispatchKeyboard(el, "keyup", { key });
  await flushDom();
}

for (const [name, Comp, extraOf] of COMPONENTS) {
  for (const [locale, decimals, initial, initialText, label, soft, hard, display, value, emits] of CASES) {
    const tag = `${name} ${locale} decimals ${decimals}`;
    for (const [how, run, edit] of [["teclado virtual", softEdit, soft], ["teclado", hardEdit, hard]]) {
      test(`${tag}: ${initialText}, ${label} (${how}) -> ${display} (${value}, ${emits} onChange)`, async () => {
        const harness = setupDomHarness();
        try {
          const changes = [];
          await harness.render(
            h(SgComponentsI18nProvider, { locale },
              h(Comp, {
                id: "f",
                label: "V",
                decimals,
                ...extraOf(locale),
                inputProps: { defaultValue: initial },
                onChange: (v) => changes.push(v)
              }))
          );
          await flushDom();
          const el = harness.document.querySelector("input#f");
          await dispatchFocus(el);
          assert.equal(el.value, initialText, "texto inicial");
          await run(el, edit);
          assert.equal(el.value, display);
          assert.equal(changes.length, emits, "emissoes de onChange");
          if (emits > 0) assert.equal(changes.at(-1), value);
        } finally {
          harness.restore();
        }
      });
    }
  }
}

// Monta o campo (decimals 2, valor inicial 1234.5) e devolve o input, as emissoes de onChange e as de onValidation.
// validateOnBlur false: o blur so valida se o campo foi marcado como interagido (hasInteracted); maxValue 100
// faz a validacao acusar erro, entao qualquer onValidation prova que o campo foi marcado.
async function mountField(harness, Comp, extra, locale, more = {}) {
  const changes = [];
  const validations = [];
  await harness.render(
    h(SgComponentsI18nProvider, { locale },
      h(Comp, {
        id: "f",
        label: "V",
        decimals: 2,
        ...extra,
        validateOnBlur: false,
        maxValue: 100,
        inputProps: { defaultValue: 1234.5 },
        ...more,
        onChange: (v) => changes.push(v),
        onValidation: (m) => validations.push(m)
      }))
  );
  await flushDom();
  const el = harness.document.querySelector("input#f");
  await dispatchFocus(el);
  return { el, changes, validations };
}

const TEXT_OF = { "pt-BR": "1.234,50", "en-US": "1,234.50" };

// Ressalva do revisor (P233.D4, "a tecla entra na posicao do cursor"): tecla que nao edita nada no cursor nao faz
// nada, como no Flutter. Antes, Backspace no inicio e Delete no fim caiam na maquina de teclas e apagavam o ultimo
// digito. A tecla no fim (Backspace) continua na maquina de teclas.
const NOOP_KEYS = [
  ["Backspace com o cursor no inicio", (len) => ({ start: 0, end: 0, key: "Backspace" })],
  ["Delete com o cursor no fim", (len) => ({ start: len, end: len, key: "Delete" })]
];

// Tecla que nao e numero (nem separador decimal) com o cursor no meio: o valor nao muda, entao nao emite,
// nao chama onValidation e nao marca o campo como interagido (antes do P233 essas teclas eram ignoradas).
// O `_` nao entra aqui: ele troca o sinal (abaixo).
const NON_NUMERIC_KEYS = {
  "pt-BR": ["a", " ", "."],
  "en-US": ["a", " ", ","]
};

// Decisao do dono (2026-12-11, item 4 da revisao): `_` com o cursor no meio (ou trecho selecionado) troca o sinal,
// como antes do P233 (maquina de teclas), respeitando allowNegative; nao entra no texto.
const NEG_TEXT_OF = { "pt-BR": "-1.234,50", "en-US": "-1,234.50" };
const UNDERSCORE_EDITS = [
  ["teclado, cursor no meio", hardEdit, { start: 2, end: 2, key: "_" }],
  ["teclado, trecho selecionado", hardEdit, { start: 2, end: 4, key: "_" }],
  ["teclado virtual, cursor no meio", softEdit, { start: 2, end: 2, insert: "_" }]
];

for (const [name, Comp, extraOf] of COMPONENTS) {
  for (const locale of ["pt-BR", "en-US"]) {
    const tag = `${name} ${locale} decimals 2`;
    const text = TEXT_OF[locale];

    for (const [label, editOf] of NOOP_KEYS) {
      test(`${tag}: ${text}, ${label} (teclado) nao faz nada`, async () => {
        const harness = setupDomHarness();
        try {
          const { el, changes, validations } = await mountField(harness, Comp, extraOf(locale), locale);
          assert.equal(el.value, text, "texto inicial");
          const before = validations.length;
          await hardEdit(el, editOf(el.value.length));
          assert.equal(el.value, text);
          assert.equal(changes.length, 0, "emissoes de onChange");
          await dispatchBlur(el);
          assert.equal(validations.length, before, "onValidation (campo marcado como interagido)");
        } finally {
          harness.restore();
        }
      });
    }

    test(`${tag}: ${text}, Backspace com o cursor no fim (teclado) segue na maquina de teclas`, async () => {
      const harness = setupDomHarness();
      try {
        const { el, changes } = await mountField(harness, Comp, extraOf(locale), locale);
        await hardEdit(el, { start: el.value.length, end: el.value.length, key: "Backspace" });
        assert.equal(el.value, locale === "pt-BR" ? "1.234,00" : "1,234.00");
        assert.deepEqual(changes, [1234]);
      } finally {
        harness.restore();
      }
    });

    for (const key of NON_NUMERIC_KEYS[locale]) {
      for (const [how, run, edit] of [
        ["teclado", hardEdit, { start: 2, end: 2, key }],
        ["teclado virtual", softEdit, { start: 2, end: 2, insert: key }]
      ]) {
        test(`${tag}: ${text}, tecla ${JSON.stringify(key)} no meio (${how}) nao emite`, async () => {
          const harness = setupDomHarness();
          try {
            const { el, changes, validations } = await mountField(harness, Comp, extraOf(locale), locale);
            assert.equal(el.value, text, "texto inicial");
            const before = validations.length;
            await run(el, edit);
            assert.equal(el.value, text);
            assert.equal(changes.length, 0, "emissoes de onChange");
            await dispatchBlur(el);
            assert.equal(validations.length, before, "onValidation (campo marcado como interagido)");
          } finally {
            harness.restore();
          }
        });
      }
    }
  }
}

for (const [name, Comp, extraOf] of COMPONENTS) {
  for (const locale of ["pt-BR", "en-US"]) {
    const tag = `${name} ${locale} decimals 2`;
    const text = TEXT_OF[locale];
    for (const [how, run, edit] of UNDERSCORE_EDITS) {
      test(`${tag}: ${text}, tecla "_" (${how}) troca o sinal e volta`, async () => {
        const harness = setupDomHarness();
        try {
          const { el, changes } = await mountField(harness, Comp, extraOf(locale), locale);
          assert.equal(el.value, text, "texto inicial");
          await run(el, edit);
          assert.equal(el.value, NEG_TEXT_OF[locale]);
          assert.deepEqual(changes, [-1234.5]);
          // De novo, sobre o texto negativo (o "-" desloca 1 posicao): troca de volta.
          await run(el, { ...edit, start: edit.start + 1, end: edit.end + 1 });
          assert.equal(el.value, text);
          assert.deepEqual(changes, [-1234.5, 1234.5]);
        } finally {
          harness.restore();
        }
      });

      test(`${tag}: ${text}, tecla "_" (${how}) com allowNegative=false nao faz nada`, async () => {
        const harness = setupDomHarness();
        try {
          const { el, changes, validations } = await mountField(harness, Comp, extraOf(locale), locale, { allowNegative: false });
          assert.equal(el.value, text, "texto inicial");
          const before = validations.length;
          await run(el, edit);
          assert.equal(el.value, text);
          assert.equal(changes.length, 0, "emissoes de onChange");
          await dispatchBlur(el);
          assert.equal(validations.length, before, "onValidation (campo marcado como interagido)");
        } finally {
          harness.restore();
        }
      });
    }
  }
}
