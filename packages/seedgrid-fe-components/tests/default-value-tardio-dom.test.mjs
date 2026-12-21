import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchKeyboard } from "./dom-harness.mjs";

// P243.F4.T10 (D15 + D17): `defaultValue` preenche o campo SEMPRE que a tela abre, com valor imediato ou que chega
// TARDIO (rerender com a prop nova depois da montagem), em todos os inputs e herdeiros. So NAO sobrescreve o que o
// usuario ja digitou/alterou (campo "tocado"). Nunca dispara onChange por causa do default.
//
// Para cada componente do inventario, cinco medidas (a referencia do que se espera e o proprio componente montado com o
// valor ja na primeira renderizacao, o que evita adivinhar a formatacao de cada mascara):
//   a  - default imediato aparece;
//   b1 - default tardio com o campo vazio (undefined -> B) aparece;
//   b2 - default que MUDA depois da montagem (A -> B) com o campo intocado aparece;
//   c1 - default tardio NAO sobrescreve depois de o usuario alterar o campo (montado com A);
//   c2 - idem, montado sem default (o caso do ReportParamForm);
//   d  - o mesmo valor reenviado (rerender sem mudanca) nao muda nada nem dispara onChange;
//   e  - o default tardio nao dispara onChange.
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

const ITEMS = [{ id: 1, label: "Um" }, { id: 2, label: "Dois" }];

async function setNative(el, value) {
  // textarea: mesmo caminho de eventos de tests/inputs-value-contract-dom.test.mjs (o React do harness usa o keyup).
  const setter = Object.getOwnPropertyDescriptor(globalThis.window.HTMLTextAreaElement.prototype, "value").set;
  await act(async () => {
    el.focus();
    el.dispatchEvent(new globalThis.KeyboardEvent("keydown", { bubbles: true, cancelable: true }));
    const previous = el.value;
    setter.call(el, value);
    el._valueTracker?.setValue?.(previous);
    el.dispatchEvent(new globalThis.InputEvent("input", { bubbles: true, cancelable: true, data: value }));
    el.dispatchEvent(new globalThis.Event("change", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new globalThis.KeyboardEvent("keyup", { bubbles: true, cancelable: true }));
  });
}

const q = (h, sel = "#x") => h.document.querySelector(sel);
const readValue = (sel = "#x") => (h) => q(h, sel)?.value ?? "<sem elemento>";
const typeInto = (text, sel = "#x") => async (h) => {
  const el = q(h, sel);
  if (el.tagName === "TEXTAREA") await setNative(el, text);
  else await dispatchInput(el, text);
  await flushDom();
};

// Entrada do inventario.
//  name, C, extra (props fixas), via(dv, spy) -> props com o default, A/B (defaults), Bc (late do cenario c),
//  read(h) -> estado exibido, touch(h) -> o usuario altera o campo.
function textLike(name, C, A, B, typed, extra = {}, sel = "#x", propsKey = "inputProps") {
  return {
    name, C, extra, A, B, typed,
    via: (dv, spy) => ({ [propsKey]: { ...(dv === undefined ? {} : { defaultValue: dv }), onChange: spy } }),
    read: readValue(sel),
    touch: typeInto(typed, sel)
  };
}

const ENTRIES = [
  textLike("SgInputText", S.SgInputText, "Alfa", "Beta", "Gama"),
  textLike("SgInputTextArea", S.SgInputTextArea, "Alfa", "Beta", "Gama", {}, "textarea#x", "textareaProps"),
  textLike("SgInputEmail", S.SgInputEmail, "a@x.com", "b@x.com", "c@x.com"),
  textLike("SgInputPassword", S.SgInputPassword, "senha1", "senha2", "senha3"),
  textLike("SgInputTextSearch", S.SgInputTextSearch, "busca1", "busca2", "busca3", { onChange: () => {} }),
  textLike("SgInputCPF", S.SgInputCPF, "52998224725", "11144477735", "123"),
  textLike("SgInputCNPJ", S.SgInputCNPJ, "11222333000181", "11444777000161", "123"),
  textLike("SgInputCPFCNPJ", S.SgInputCPFCNPJ, "52998224725", "11144477735", "123"),
  textLike("SgInputPhone", S.SgInputPhone, "11987654321", "21987654321", "119"),
  textLike("SgInputPostalCode", S.SgInputPostalCode, "01001000", "20040020", "123"),
  textLike("SgInputDate", S.SgInputDate, "2024-05-10", "2025-06-11", "2026-07-12"),
  textLike("SgInputBirthDate", S.SgInputBirthDate, "1990-05-10", "1991-06-11", "1992-07-12"),
  {
    name: "SgInputDateTime (defaultValue proprio)", C: S.SgInputDateTime, extra: {}, A: "2024-05-10T08:30", B: "2025-06-11T09:45",
    via: (dv, spy) => ({ ...(dv === undefined ? {} : { defaultValue: dv }), onChange: spy }),
    read: readValue(), touch: typeInto("2026-07-12T10:00")
  },
  {
    name: "SgInputNumber", C: S.SgInputNumber, extra: {}, A: "90", B: "45",
    via: (dv, spy) => ({ inputProps: dv === undefined ? {} : { defaultValue: dv }, onChange: spy }),
    read: readValue(),
    touch: async (h) => { await dispatchKeyboard(q(h), "keydown", { key: "7" }); await flushDom(); }
  },
  {
    name: "SgInputCurrency", C: S.SgInputCurrency, extra: { currency: "BRL", locale: "pt-BR", showCurrencySymbol: false }, A: "90", B: "45",
    via: (dv, spy) => ({ inputProps: dv === undefined ? {} : { defaultValue: dv }, onChange: spy }),
    read: readValue(),
    touch: async (h) => { await dispatchKeyboard(q(h), "keydown", { key: "7" }); await flushDom(); }
  },
  {
    name: "SgInputOTP", C: S.SgInputOTP, extra: { mask: "9999" }, A: "1234", B: "5678",
    via: (dv, spy) => ({ ...(dv === undefined ? {} : { defaultValue: dv }), onChange: spy }),
    read: (h) => Array.from(h.document.querySelectorAll("input")).map((i) => i.value).join("|"),
    touch: async (h) => { const slot = h.document.querySelectorAll("input")[0]; await dispatchInput(slot, "9"); await flushDom(); }
  },
  {
    name: "SgSlider", C: S.SgSlider, extra: { minValue: 0, maxValue: 100 }, A: 20, B: 70,
    via: (dv, spy) => ({ ...(dv === undefined ? {} : { defaultValue: dv }), onChange: spy }),
    read: readValue(), touch: typeInto("55")
  },
  {
    name: "SgStepperInput", C: S.SgStepperInput, extra: { minValue: 0, maxValue: 100 }, A: 20, B: 70,
    via: (dv, spy) => ({ ...(dv === undefined ? {} : { defaultValue: dv }), onChange: spy }),
    read: readValue(), touch: typeInto("55")
  },
  {
    name: "SgAutocomplete", C: S.SgAutocomplete, extra: { source: () => [], minLengthForSearch: 1, delay: 0, cacheEnabled: false, allowCustomValue: true },
    A: "Alfa", B: "Beta", typed: "Gama",
    via: (dv, spy) => ({ inputProps: dv === undefined ? {} : { defaultValue: dv }, onChange: spy }),
    read: readValue(), touch: typeInto("Gama")
  },
  {
    name: "SgToggleSwitch (defaultChecked)", C: S.SgToggleSwitch, extra: {}, A: true, B: true, Bc: false, cSeq: [true, false],
    via: (dv, spy) => ({ ...(dv === undefined ? {} : { defaultChecked: dv }), onChange: spy }),
    read: (h) => String(q(h).checked),
    touch: async (h) => { await act(async () => { q(h).click(); }); await flushDom(); },
    lateOnly: true
  }
];

function filesEntry() {
  const mk = (name) => ({ name, url: `/f/${name}` });
  return {
    name: "SgFileUpload", C: S.SgFileUpload, extra: {}, A: [mk("a.pdf")], B: [mk("b.pdf")],
    via: (dv, spy) => ({ ...(dv === undefined ? {} : { defaultValue: dv }), onChange: spy }),
    read: (h) => Array.from(h.document.querySelectorAll('[data-sg^="sg-file-item-"]')).map((e) => e.textContent).join("|"),
    touch: async (h) => {
      const input = h.document.querySelector('input[type="file"]');
      const f = new h.window.File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31])], "digitado.pdf", { type: "application/pdf" });
      Object.defineProperty(input, "files", { configurable: true, value: [f] });
      await act(async () => { input.dispatchEvent(new h.window.Event("change", { bubbles: true })); });
      await flushDom(); await flushDom();
    },
    prepare: (h) => { globalThis.File = h.window.File; globalThis.FileReader = h.window.FileReader; }
  };
}
ENTRIES.push(filesEntry());

function make(e, dv, spy) {
  return React.createElement(e.C, { id: "x", label: "Rotulo", ...e.extra, ...e.via(dv, spy) });
}

async function mount(e, dv) {
  const h = setupDomHarness();
  e.prepare?.(h);
  const calls = [];
  const spy = (...args) => { calls.push(args); };
  const handle = await h.render(make(e, dv, spy));
  await flushDom();
  const rerender = async (next) => { await act(async () => { handle.root.render(make(e, next, spy)); }); await flushDom(); };
  return { h, calls, rerender };
}

async function readOf(e, dv) {
  const m = await mount(e, dv);
  try { return e.read(m.h); } finally { m.h.restore(); }
}

for (const e of ENTRIES) {
  const late = e.B;
  const lateC = e.Bc ?? e.B;
  const refs = {};
  const ref = async (key, dv) => (refs[key] ??= await readOf(e, dv));

  test(`${e.name} a: defaultValue imediato aparece`, async () => {
    const none = await ref("none", undefined);
    const a = await ref("A", e.A);
    assert.notEqual(a, none, "a referencia (com default) tem de diferir do campo sem default");
  });

  test(`${e.name} b1: defaultValue tardio (campo vazio) aparece`, async () => {
    const expected = await ref("B", late);
    const none = await ref("none", undefined);
    assert.notEqual(expected, none, "o valor tardio tem de ser distinguivel do vazio");
    const m = await mount(e, undefined);
    try {
      await m.rerender(late);
      assert.equal(e.read(m.h), expected);
    } finally { m.h.restore(); }
  });

  if (!e.lateOnly) {
    test(`${e.name} b2: defaultValue que muda (A -> B) com o campo intocado aparece`, async () => {
      const expected = await ref("B", late);
      const m = await mount(e, e.A);
      try {
        await m.rerender(late);
        assert.equal(e.read(m.h), expected);
      } finally { m.h.restore(); }
    });
  }

  test(`${e.name} c1: defaultValue tardio nao sobrescreve o que o usuario alterou (montado com A)`, async () => {
    const m = await mount(e, e.lateOnly ? undefined : e.A);
    try {
      await e.touch(m.h);
      const touched = e.read(m.h);
      assert.notEqual(touched, await ref("B2", lateC), "o toque do usuario tem de diferir do valor tardio");
      // Booleano (interruptor): um unico valor tardio coincide com o toque; a sequencia [true, false] faz o ultimo valor divergir.
      for (const v of e.cSeq ?? [lateC]) await m.rerender(v);
      assert.equal(e.read(m.h), touched);
    } finally { m.h.restore(); }
  });

  test(`${e.name} c2: defaultValue tardio nao sobrescreve o que o usuario alterou (montado vazio)`, async () => {
    const m = await mount(e, undefined);
    try {
      await e.touch(m.h);
      const touched = e.read(m.h);
      assert.notEqual(touched, await ref("B2", lateC), "o toque do usuario tem de diferir do valor tardio");
      // Booleano (interruptor): um unico valor tardio coincide com o toque; a sequencia [true, false] faz o ultimo valor divergir.
      for (const v of e.cSeq ?? [lateC]) await m.rerender(v);
      assert.equal(e.read(m.h), touched);
    } finally { m.h.restore(); }
  });

  test(`${e.name} d: o mesmo valor reenviado nao muda nada nem dispara onChange`, async () => {
    const m = await mount(e, e.A);
    try {
      const before = e.read(m.h);
      const n = m.calls.length;
      await m.rerender(e.A);
      assert.equal(e.read(m.h), before);
      assert.equal(m.calls.length, n);
    } finally { m.h.restore(); }
  });

  test(`${e.name} d2: reenviar o mesmo valor NAO desfaz o que o usuario alterou`, async () => {
    const m = await mount(e, e.lateOnly ? undefined : e.A);
    try {
      await e.touch(m.h);
      const touched = e.read(m.h);
      await m.rerender(e.lateOnly ? undefined : e.A);
      assert.equal(e.read(m.h), touched);
    } finally { m.h.restore(); }
  });

  test(`${e.name} e: defaultValue tardio nao dispara onChange`, async () => {
    const m = await mount(e, undefined);
    try {
      const n = m.calls.length;
      await m.rerender(late);
      assert.equal(m.calls.length, n);
    } finally { m.h.restore(); }
  });
}

// SgCombobox e SgMultiSelect NAO tem `defaultValue`: o valor deles e `value` (id do item / lista de ids) e o texto do campo
// vem do item escolhido (o <input> do combobox e somente leitura). `inputProps.defaultValue` (texto) nao tem o que
// preencher: retrato do estado atual; criar um `defaultValue` por id seria prop nova (fora do P0), pergunta ao dono no relatorio.
test("SgCombobox: inputProps.defaultValue (texto) nao preenche o campo, que so mostra o item de `value` (sem prop defaultValue)", async () => {
  const h = setupDomHarness();
  try {
    await h.render(React.createElement(S.SgCombobox, { id: "x", label: "R", source: ITEMS, inputProps: { defaultValue: "Texto" } }));
    await flushDom();
    assert.equal(q(h).value, "");
  } finally { h.restore(); }
});

test("SgCombobox: `value` (id) preenche o campo imediato e tardio (o caminho que o componente oferece)", async () => {
  const mk = (v) => React.createElement(S.SgCombobox, { id: "x", label: "R", source: ITEMS, value: v, onValueChange: () => {} });
  const h = setupDomHarness();
  try {
    const handle = await h.render(mk(undefined));
    await flushDom();
    assert.equal(q(h).value, "");
    await act(async () => { handle.root.render(mk(2)); });
    await flushDom();
    assert.equal(q(h).value, "Dois");
  } finally { h.restore(); }
});

// --- Complementos: formulario manda, rotulo/limpar acompanham, eco do Autocomplete ---------------------------------------

test("SgInputText: o default tardio atualiza o estado 'preenchido' (botao de limpar aparece) sem digitar", async () => {
  const mk = (dv) => React.createElement(S.SgInputText, { id: "x", label: "R", inputProps: dv === undefined ? {} : { defaultValue: dv } });
  const h = setupDomHarness();
  try {
    const handle = await h.render(mk(undefined));
    await flushDom();
    const clearButtons = () => h.document.querySelectorAll('button[aria-label="Clear"], button[aria-label="Limpar"]').length;
    assert.equal(clearButtons(), 0);
    await act(async () => { handle.root.render(mk("Tardio")); });
    await flushDom();
    assert.equal(q(h).value, "Tardio");
    assert.equal(clearButtons(), 1, "o X de limpar aparece: o campo conta como preenchido");
  } finally { h.restore(); }
});

test("SgInputText + RHF (register): o formulario manda, o default tardio nao reescreve o valor do formulario", async () => {
  const { useForm } = require("react-hook-form");
  const h = setupDomHarness();
  try {
    const api = {};
    function Form({ dv }) {
      const { register } = useForm({ defaultValues: { campo: "DoForm" } });
      api.ok = true;
      return React.createElement(S.SgInputText, { id: "x", label: "R", name: "campo", register, inputProps: { defaultValue: dv } });
    }
    const handle = await h.render(React.createElement(Form, { dv: undefined }));
    await flushDom();
    assert.equal(q(h).value, "DoForm");
    await act(async () => { handle.root.render(React.createElement(Form, { dv: "Tardio" })); });
    await flushDom();
    assert.equal(q(h).value, "DoForm");
  } finally { h.restore(); }
});

test("SgInputNumber + RHF (control): o formulario manda, o default tardio nao reescreve o valor do formulario", async () => {
  const { useForm } = require("react-hook-form");
  const h = setupDomHarness();
  try {
    function Form({ dv }) {
      const { control } = useForm({ defaultValues: { n: 12 } });
      return React.createElement(S.SgInputNumber, { id: "x", label: "R", name: "n", control, inputProps: { defaultValue: dv } });
    }
    const handle = await h.render(React.createElement(Form, { dv: undefined }));
    await flushDom();
    const before = q(h).value;
    assert.notEqual(before, "", "valor do formulario aparece");
    await act(async () => { handle.root.render(React.createElement(Form, { dv: "99" })); });
    await flushDom();
    assert.equal(q(h).value, before);
  } finally { h.restore(); }
});

test("SgAutocomplete: o default tardio vira o 'ultimo valido' (primeiro blur nao limpa) e nao entra no registro de eco", async () => {
  const mk = (dv) => React.createElement(S.SgAutocomplete, { id: "x", label: "R", source: () => [], minLengthForSearch: 1, delay: 0, cacheEnabled: false, onChange: (v) => calls.push(v), inputProps: dv === undefined ? {} : { defaultValue: dv } });
  const calls = [];
  const h = setupDomHarness();
  try {
    const handle = await h.render(mk(undefined));
    await flushDom();
    await act(async () => { handle.root.render(mk("Tardio")); });
    await flushDom();
    assert.equal(q(h).value, "Tardio");
    await act(async () => { q(h).focus(); });
    await act(async () => { q(h).blur(); });
    await flushDom();
    assert.equal(q(h).value, "Tardio", "o blur sem edicao nao limpa o default tardio");
    assert.deepEqual(calls, [], "nenhum onChange por causa do default");
  } finally { h.restore(); }
});

test("SgAutocomplete: com `value` controlado o default tardio nao interfere (value manda)", async () => {
  const mk = (dv) => React.createElement(S.SgAutocomplete, { id: "x", label: "R", source: () => [], minLengthForSearch: 1, delay: 0, cacheEnabled: false, value: "Controlado", onChange: () => {}, inputProps: dv === undefined ? {} : { defaultValue: dv } });
  const h = setupDomHarness();
  try {
    const handle = await h.render(mk(undefined));
    await flushDom();
    await act(async () => { handle.root.render(mk("Tardio")); });
    await flushDom();
    assert.equal(q(h).value, "Controlado");
  } finally { h.restore(); }
});

test("SgInputNumber: limpar (X) conta como toque: o default tardio nao volta", async () => {
  const mk = (dv) => React.createElement(S.SgInputNumber, { id: "x", label: "R", inputProps: dv === undefined ? {} : { defaultValue: dv } });
  const h = setupDomHarness();
  try {
    const handle = await h.render(mk("90"));
    await flushDom();
    const clear = h.document.querySelector('button[aria-label="Clear"], button[aria-label="Limpar"]');
    assert.ok(clear, "botao limpar");
    await act(async () => { clear.dispatchEvent(new h.window.MouseEvent("click", { bubbles: true })); });
    await flushDom();
    const cleared = q(h).value;
    await act(async () => { handle.root.render(mk("45")); });
    await flushDom();
    assert.equal(q(h).value, cleared);
  } finally { h.restore(); }
});
