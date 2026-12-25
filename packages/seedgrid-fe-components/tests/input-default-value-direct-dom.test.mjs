import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchKeyboard } from "./dom-harness.mjs";

// P243.F4.T26 (D16): `defaultValue` DIRETO (mesmo nome do Flutter) nos 14 campos de texto. Ele e a fonte do antigo
// `inputProps.defaultValue` (`textareaProps.defaultValue` no TextArea): preenche no 1o render, preenche TARDIO enquanto
// o campo esta intocado, nao sobrescreve o digitado, nao dispara onChange, perde para `inputProps.defaultValue` quando
// os dois vem e perde para `value` controlado. A referencia do que se espera e o proprio componente montado pelo caminho
// antigo (`inputProps.defaultValue`), o que evita adivinhar a formatacao de cada mascara.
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

async function setNative(el, value) {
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
const keyTouch = async (h) => { await dispatchKeyboard(q(h), "keydown", { key: "7" }); await flushDom(); };

function textLike(name, C, A, B, typed, extra = {}, sel = "#x", key = "inputProps") {
  return { name, C, A, B, extra, key, valueOf: (v) => v, read: readValue(sel), touch: typeInto(typed, sel), controllable: true };
}

const ENTRIES = [
  textLike("SgInputText", S.SgInputText, "Alfa", "Beta", "Gama"),
  textLike("SgInputTextArea", S.SgInputTextArea, "Alfa", "Beta", "Gama", {}, "textarea#x", "textareaProps"),
  textLike("SgInputEmail", S.SgInputEmail, "a@x.com", "b@x.com", "c@x.com"),
  textLike("SgInputPassword", S.SgInputPassword, "senha1", "senha2", "senha3"),
  { ...textLike("SgInputTextSearch", S.SgInputTextSearch, "busca1", "busca2", "busca3", { onSearchChange: () => {} }), controllable: false },
  textLike("SgInputCPF", S.SgInputCPF, "52998224725", "11144477735", "123"),
  textLike("SgInputCNPJ", S.SgInputCNPJ, "11222333000181", "11444777000161", "123"),
  textLike("SgInputCPFCNPJ", S.SgInputCPFCNPJ, "52998224725", "11144477735", "123"),
  textLike("SgInputPhone", S.SgInputPhone, "11987654321", "21987654321", "119"),
  textLike("SgInputPostalCode", S.SgInputPostalCode, "01001000", "20040020", "123"),
  textLike("SgInputDate", S.SgInputDate, "2024-05-10", "2025-06-11", "2026-07-12"),
  textLike("SgInputBirthDate", S.SgInputBirthDate, "1990-05-10", "1991-06-11", "1992-07-12"),
  { name: "SgInputNumber", C: S.SgInputNumber, extra: {}, key: "inputProps", A: "90", B: "45", read: readValue(), touch: keyTouch, controllable: true },
  {
    name: "SgInputCurrency", C: S.SgInputCurrency, extra: { currency: "BRL", locale: "pt-BR", showCurrencySymbol: false },
    key: "inputProps", A: "90", B: "45", read: readValue(), touch: keyTouch, controllable: true
  }
];

// `direct`: defaultValue direto; `ip`: defaultValue dentro de inputProps/textareaProps; `more`: demais chaves do objeto aninhado.
function make(e, { direct, ip, more } = {}, spy = () => {}) {
  const nested = ip !== undefined || more ? { [e.key]: { ...(ip === undefined ? {} : { defaultValue: ip }), ...more } } : {};
  return React.createElement(e.C, {
    id: "x", label: "Rotulo", ...e.extra, onChange: spy,
    ...(direct === undefined ? {} : { defaultValue: direct }), ...nested
  });
}

// Captura console.error: nenhum aviso do React ("both value and defaultValue", "controlled and uncontrolled") pode sair.
// Obs.: o React avisa UMA vez por processo; por isso as mutacoes sao provadas uma por componente.
async function noReactWarnings(fn) {
  const original = console.error;
  const seen = [];
  console.error = (...args) => { seen.push(args.map(String).join(" ")); };
  try { await fn(); } finally { console.error = original; }
  assert.deepEqual(seen.filter((m) => /both value and defaultValue|controlled and uncontrolled|uncontrolled input|controlled input/i.test(m)), []);
}

async function mount(e, cfg) {
  const h = setupDomHarness();
  const calls = [];
  const spy = (...args) => { calls.push(args); };
  const handle = await h.render(make(e, cfg, spy));
  await flushDom();
  const rerender = async (next) => { await act(async () => { handle.root.render(make(e, next, spy)); }); await flushDom(); };
  return { h, calls, rerender };
}

async function readOf(e, cfg) {
  const m = await mount(e, cfg);
  try { return e.read(m.h); } finally { m.h.restore(); }
}

for (const e of ENTRIES) {
  // referencia = caminho antigo (inputProps/textareaProps.defaultValue)
  const refA = () => readOf(e, { ip: e.A });
  const refB = () => readOf(e, { ip: e.B });
  const none = () => readOf(e, {});

  test(`${e.name} a: defaultValue direto preenche no 1o render (igual ao caminho aninhado)`, async () => {
    const expected = await refA();
    assert.notEqual(expected, await none(), "a referencia tem de diferir do campo sem default");
    assert.equal(await readOf(e, { direct: e.A }), expected);
  });

  test(`${e.name} b1: defaultValue direto tardio (campo vazio) preenche`, async () => {
    const expected = await refB();
    const m = await mount(e, {});
    try {
      await m.rerender({ direct: e.B });
      assert.equal(e.read(m.h), expected);
    } finally { m.h.restore(); }
  });

  test(`${e.name} b2: defaultValue direto que muda (A -> B) com o campo intocado preenche`, async () => {
    const expected = await refB();
    const m = await mount(e, { direct: e.A });
    try {
      await m.rerender({ direct: e.B });
      assert.equal(e.read(m.h), expected);
    } finally { m.h.restore(); }
  });

  test(`${e.name} c: defaultValue direto tardio nao sobrescreve o digitado (montado vazio e montado com A)`, async () => {
    for (const first of [undefined, e.A]) {
      const m = await mount(e, first === undefined ? {} : { direct: first });
      try {
        await e.touch(m.h);
        const touched = e.read(m.h);
        assert.notEqual(touched, await refB(), "o toque tem de diferir do valor tardio");
        await m.rerender({ direct: e.B });
        assert.equal(e.read(m.h), touched);
      } finally { m.h.restore(); }
    }
  });

  test(`${e.name} d: defaultValue direto (imediato e tardio) nao dispara onChange`, async () => {
    const m = await mount(e, { direct: e.A });
    try {
      assert.equal(m.calls.length, 0, "imediato");
      await m.rerender({ direct: e.B });
      assert.equal(m.calls.length, 0, "tardio");
    } finally { m.h.restore(); }
  });

  test(`${e.name} e: com os dois, o de ${e.key}.defaultValue vence (montado e tardio)`, async () => {
    const a = await refA();
    const b = await refB();
    assert.notEqual(a, b);
    // B no aninhado, A no direto: vale B.
    assert.equal(await readOf(e, { direct: e.A, ip: e.B }), b);
    const m = await mount(e, { direct: e.A });
    try {
      await m.rerender({ direct: e.A, ip: e.B });
      assert.equal(e.read(m.h), b, "o aninhado que chega depois vence");
    } finally { m.h.restore(); }
  });

  if (e.controllable) {
    test(`${e.name} g: ${e.key}.value controlado + defaultValue direto nao gera aviso do React`, async () => {
      await noReactWarnings(async () => {
        const m = await mount(e, { direct: e.A, more: { value: e.B, onChange: () => {} } });
        try { await m.rerender({ direct: e.B, more: { value: e.B, onChange: () => {} } }); } finally { m.h.restore(); }
      });
    });

    test(`${e.name} f: ${e.key}.value controlado vence o defaultValue direto`, async () => {
      const noDefault = await readOf(e, { more: { value: e.B, onChange: () => {} } });
      assert.equal(await readOf(e, { direct: e.A, more: { value: e.B, onChange: () => {} } }), noDefault);
      const m = await mount(e, { more: { value: e.B, onChange: () => {} } });
      try {
        await m.rerender({ direct: e.A, more: { value: e.B, onChange: () => {} } });
        assert.equal(e.read(m.h), noDefault);
      } finally { m.h.restore(); }
    });
  }
}

test("RHF register: o formulario manda sobre o defaultValue direto (sem aviso do React)", () => noReactWarnings(async () => {
  const { useForm } = require("react-hook-form");
  const h = setupDomHarness();
  try {
    function Form({ dv }) {
      const { register } = useForm({ defaultValues: { campo: "DoForm" } });
      return React.createElement(S.SgInputText, { id: "x", label: "R", name: "campo", register, defaultValue: dv });
    }
    const handle = await h.render(React.createElement(Form, { dv: "Direto" }));
    await flushDom();
    assert.equal(q(h).value, "DoForm");
    await act(async () => { handle.root.render(React.createElement(Form, { dv: "Tardio" })); });
    await flushDom();
    assert.equal(q(h).value, "DoForm");
  } finally { h.restore(); }
}));

test("RHF control: o formulario manda sobre o defaultValue direto (Text e Number, sem aviso do React)", () => noReactWarnings(async () => {
  const { useForm } = require("react-hook-form");
  const h = setupDomHarness();
  try {
    function Form({ dv }) {
      const { control } = useForm({ defaultValues: { t: "DoForm", n: 12 } });
      return React.createElement("div", null,
        React.createElement(S.SgInputText, { id: "x", label: "R", name: "t", control, defaultValue: dv }),
        React.createElement(S.SgInputNumber, { id: "y", label: "N", name: "n", control, defaultValue: dv === "Direto" ? "99" : "77" }));
    }
    const handle = await h.render(React.createElement(Form, { dv: "Direto" }));
    await flushDom();
    assert.equal(q(h).value, "DoForm");
    const num = q(h, "#y").value;
    assert.notEqual(num, "");
    await act(async () => { handle.root.render(React.createElement(Form, { dv: "Tardio" })); });
    await flushDom();
    assert.equal(q(h).value, "DoForm");
    assert.equal(q(h, "#y").value, num);
  } finally { h.restore(); }
}));

for (const [name, C, extra, props, sel, key] of [
  ["SgInputTextArea", S.SgInputTextArea, {}, "textareaProps", "textarea#x"],
  ["SgInputCurrency", S.SgInputCurrency, { currency: "BRL", locale: "pt-BR", showCurrencySymbol: false }, "inputProps", "#x"]
].map((r) => [r[0], r[1], r[2], r[3], r[4]])) {
  test(`${name} + RHF control/register: o formulario manda sobre o defaultValue direto (sem aviso do React)`, () => noReactWarnings(async () => {
    const { useForm } = require("react-hook-form");
    const numeric = name === "SgInputCurrency";
    for (const mode of ["control", "register"]) {
      const h = setupDomHarness();
      try {
        function Form({ dv }) {
          const { control, register } = useForm({ defaultValues: { campo: numeric ? 12 : "DoForm" } });
          const via = mode === "control" ? { control } : { register };
          return React.createElement(C, { id: "x", label: "R", name: "campo", ...extra, ...via, defaultValue: dv });
        }
        const handle = await h.render(React.createElement(Form, { dv: numeric ? "99" : "Direto" }));
        await flushDom();
        const before = q(h, sel).value;
        await act(async () => { handle.root.render(React.createElement(Form, { dv: numeric ? "77" : "Tardio" })); });
        await flushDom();
        assert.equal(q(h, sel).value, before, `${mode}: o formulario manda`);
        void props;
      } finally { h.restore(); }
    }
  }));
}

test("SgInputNumber/SgInputCurrency + RHF register com defaultValue direto: sem aviso do React", () => noReactWarnings(async () => {
  const { useForm } = require("react-hook-form");
  const h = setupDomHarness();
  try {
    function Form() {
      const { register } = useForm({ defaultValues: { n: 12 } });
      return React.createElement(S.SgInputNumber, { id: "x", label: "N", name: "n", register, defaultValue: 99 });
    }
    await h.render(React.createElement(Form));
    await flushDom();
  } finally { h.restore(); }
}));

test("SgInputNumber/SgInputCurrency: defaultValue direto aceita number e null (null = vazio)", async () => {
  for (const C of [S.SgInputNumber, S.SgInputCurrency]) {
    const extra = C === S.SgInputCurrency ? { currency: "BRL", locale: "pt-BR", showCurrencySymbol: false } : {};
    const read = async (props) => {
      const h = setupDomHarness();
      try {
        await h.render(React.createElement(C, { id: "x", label: "R", ...extra, ...props }));
        await flushDom();
        return q(h).value;
      } finally { h.restore(); }
    };
    assert.equal(await read({ defaultValue: 90 }), await read({ inputProps: { defaultValue: "90" } }));
    assert.notEqual(await read({ defaultValue: 90 }), await read({}));
    assert.equal(await read({ defaultValue: null }), await read({}));
    // `!= null` (nao `!== undefined`): null nao pode virar o texto "null" nem entrar como valor.
    assert.equal(await read({ defaultValue: null, inputProps: { defaultValue: "45" } }), await read({ inputProps: { defaultValue: "45" } }));
  }
});

test("SgInputTextSearch: defaultValue direto nao gera aviso do React ", () => noReactWarnings(async () => {
  const h = setupDomHarness();
  try {
    const handle = await h.render(React.createElement(S.SgInputTextSearch, { id: "x", label: "R", onSearchChange: () => {}, defaultValue: "busca1" }));
    await flushDom();
    assert.equal(q(h).value, "busca1");
    await act(async () => { handle.root.render(React.createElement(S.SgInputTextSearch, { id: "x", label: "R", onSearchChange: () => {}, defaultValue: "busca2" })); });
    await flushDom();
    assert.equal(q(h).value, "busca2");
  } finally { h.restore(); }
}));

// Com `control` e SEM valor no formulario, o formulario continua mandando: o defaultValue direto nao entra
// (mesmo resultado de montar sem defaultValue). Mata a mutacao "aplicar tambem com control".
for (const [name, C, extra, direct, sel] of [
  ["SgInputText", S.SgInputText, {}, "Direto", "#x"],
  ["SgInputTextArea", S.SgInputTextArea, {}, "Direto", "textarea#x"],
  ["SgInputNumber", S.SgInputNumber, {}, "99", "#x"],
  ["SgInputCurrency", S.SgInputCurrency, { currency: "BRL", locale: "pt-BR", showCurrencySymbol: false }, "99", "#x"]
]) {
  test(`${name} + RHF control sem valor no formulario: defaultValue direto nao entra (o formulario manda)`, () => noReactWarnings(async () => {
    const { useForm } = require("react-hook-form");
    const read = async (dv) => {
      const h = setupDomHarness();
      try {
        function Form() {
          const { control } = useForm();
          return React.createElement(C, { id: "x", label: "R", name: "campo", control, ...extra, ...(dv === undefined ? {} : { defaultValue: dv }) });
        }
        await h.render(React.createElement(Form));
        await flushDom();
        return q(h, sel).value;
      } finally { h.restore(); }
    };
    assert.equal(await read(direct), await read(undefined));
  }));
}
