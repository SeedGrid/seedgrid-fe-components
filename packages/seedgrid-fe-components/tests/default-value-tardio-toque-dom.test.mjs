import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom } from "./dom-harness.mjs";

// P243.F4.T10 (rodada de correcao): todo caminho de EDICAO do usuario conta como toque. Depois dele o default tardio
// (o pai reenvia outro defaultValue) nao sobrescreve. Aqui: X de limpar e escolher item; igualdade estrutural
// (lista/Date recriados a cada render do pai); formulario (RHF) e `value` mandam; StrictMode aplica uma vez.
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

const q = (h, sel = "#x") => h.document.querySelector(sel);
const CLEAR = 'button[aria-label="Clear"], button[aria-label="Limpar"]';
const click = async (h, el) => {
  await act(async () => { el.dispatchEvent(new h.window.MouseEvent("click", { bubbles: true })); });
  await flushDom();
};

async function mountWith(make, wrap = (el) => el) {
  const h = setupDomHarness();
  const handle = await h.render(wrap(make("A")));
  await flushDom();
  const rerender = async (arg) => { await act(async () => { handle.root.render(wrap(make(arg))); }); await flushDom(); };
  return { h, rerender };
}

// --- 1. X de limpar e escolher item contam como toque: default A -> usuario age -> pai reenvia B ------------------------

const CLEARS = [
  {
    name: "SgInputDateTime",
    make: (dv) => React.createElement(S.SgInputDateTime, { id: "x", label: "R", defaultValue: dv === "A" ? "2024-05-10T08:30" : "2025-06-11T09:45" })
  },
  {
    name: "SgInputText",
    make: (dv) => React.createElement(S.SgInputText, { id: "x", label: "R", inputProps: { defaultValue: dv === "A" ? "Alfa" : "Beta" } })
  },
  {
    name: "SgInputTextArea",
    make: (dv) => React.createElement(S.SgInputTextArea, { id: "x", label: "R", textareaProps: { defaultValue: dv === "A" ? "Alfa" : "Beta" } }),
    sel: "textarea#x"
  },
  {
    name: "SgAutocomplete",
    make: (dv) => React.createElement(S.SgAutocomplete, {
      id: "x", label: "R", source: () => [], minLengthForSearch: 1, delay: 0, cacheEnabled: false, allowCustomValue: true,
      inputProps: { defaultValue: dv === "A" ? "Alfa" : "Beta" }
    })
  }
];

for (const e of CLEARS) {
  test(`${e.name}: o X de limpar conta como toque (default A -> limpar -> pai reenvia B nao volta)`, async () => {
    const m = await mountWith(e.make);
    try {
      const sel = e.sel ?? "#x";
      assert.notEqual(q(m.h, sel).value, "", "o default A aparece");
      const clear = m.h.document.querySelector(CLEAR);
      assert.ok(clear, "botao de limpar presente");
      await click(m.h, clear);
      assert.equal(q(m.h, sel).value, "", "o X limpou o campo");
      await m.rerender("B");
      assert.equal(q(m.h, sel).value, "", "o default B nao sobrescreve o campo que o usuario limpou");
    } finally { m.h.restore(); }
  });
}

test("SgAutocomplete: escolher um item da lista (selectItem) conta como toque (default A -> escolher -> pai reenvia B)", async () => {
  const items = [{ id: 1, label: "Um" }, { id: 2, label: "Dois" }];
  const make = (dv) => React.createElement(S.SgAutocomplete, {
    id: "x", label: "R", source: () => items, minLengthForSearch: 1, delay: 0, cacheEnabled: false, showDropDownButton: true,
    inputProps: { defaultValue: dv === "A" ? "Alfa" : "Beta" }
  });
  const m = await mountWith(make);
  try {
    assert.equal(q(m.h).value, "Alfa");
    const drop = m.h.document.querySelector('button[aria-label="Open list"], button[aria-label="Abrir lista"]');
    assert.ok(drop, "botao que abre a lista");
    await click(m.h, drop);
    await flushDom();
    const options = Array.from(m.h.document.querySelectorAll('[role="option"]'));
    assert.equal(options.length, 2, "a lista abriu");
    await click(m.h, options[0]);
    assert.equal(q(m.h).value, "Um", "o item escolhido preencheu o campo");
    await m.rerender("B");
    assert.equal(q(m.h).value, "Um", "o default B nao sobrescreve a escolha do usuario");
  } finally { m.h.restore(); }
});

// --- 2. Igualdade estrutural: lista/Date recriados a cada render do pai nao reaplicam nem desfazem a edicao -------------

test("SgFileUpload: lista nova de mesmo conteudo a cada render do pai NAO reaplica o default (sem render extra)", async () => {
  let builds = 0;
  const make = () => React.createElement(S.SgFileUpload, {
    id: "x", label: "R", defaultValue: [{ name: "a.pdf", url: "/f/a.pdf" }],
    thumbnailBuilder: () => { builds += 1; return null; }
  });
  const m = await mountWith(make);
  try {
    await m.rerender();
    const before = builds;
    await m.rerender();
    // Um unico render do componente por render do pai: reaplicar o default (setInner com lista nova) renderia outra vez.
    assert.equal(builds - before, 1, "o default estruturalmente igual nao e reaplicado");
  } finally { m.h.restore(); }
});

test("SgFileUpload: lista nova de mesmo conteudo nao desfaz a edicao do usuario", async () => {
  const make = () => React.createElement(S.SgFileUpload, { id: "x", label: "R", defaultValue: [{ name: "a.pdf", url: "/f/a.pdf" }] });
  const h = setupDomHarness();
  globalThis.File = h.window.File;
  globalThis.FileReader = h.window.FileReader;
  try {
    const handle = await h.render(make());
    await flushDom();
    const input = h.document.querySelector('input[type="file"]');
    const f = new h.window.File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31])], "digitado.pdf", { type: "application/pdf" });
    Object.defineProperty(input, "files", { configurable: true, value: [f] });
    await act(async () => { input.dispatchEvent(new h.window.Event("change", { bubbles: true })); });
    await flushDom(); await flushDom();
    const read = () => Array.from(h.document.querySelectorAll('[data-sg^="sg-file-item-"]')).map((el) => el.textContent).join("|");
    const touched = read();
    assert.match(touched, /digitado\.pdf/);
    for (let i = 0; i < 3; i += 1) { await act(async () => { handle.root.render(make()); }); await flushDom(); }
    assert.equal(read(), touched);
  } finally { h.restore(); }
});

test("SgInputDateTime: `new Date(mesmoTempo)` a cada render do pai nao reaplica o default (compara por tempo) nem desfaz a edicao", async () => {
  const MS = Date.UTC(2024, 4, 10, 8, 30);
  const instances = [];
  class SpyDate extends Date {
    constructor(...args) { super(...args); this.reads = 0; instances.push(this); }
    getTime() { this.reads += 1; return super.getTime(); }
  }
  const make = () => React.createElement(S.SgInputDateTime, { id: "x", label: "R", defaultValue: new SpyDate(MS), timeZone: "UTC" });
  const m = await mountWith(make);
  try {
    const shown = q(m.h).value;
    assert.equal(shown, "2024-05-10T08:30");
    const previous = instances[instances.length - 1];
    const readsBefore = previous.reads;
    await m.rerender();
    // `same` le o tempo das duas instancias para comparar; sem comparacao estrutural (a === b) o default seria reaplicado.
    assert.ok(previous.reads > readsBefore, "o default anterior foi comparado por tempo com o novo");
    assert.equal(q(m.h).value, shown);
    // Usuario altera; o pai segue mandando um Date novo do mesmo tempo: a edicao fica.
    const { dispatchInput } = await import("./dom-harness.mjs");
    await dispatchInput(q(m.h), "2026-07-12T10:00");
    await flushDom();
    assert.equal(q(m.h).value, "2026-07-12T10:00");
    await m.rerender();
    await m.rerender();
    assert.equal(q(m.h).value, "2026-07-12T10:00");
  } finally { m.h.restore(); }
});

// --- 3. Formulario (RHF) manda: o default tardio nao e aplicado ----------------------------------------------------------

test("SgInputCurrency + RHF (control): o formulario manda, o default tardio nao reescreve o valor", async () => {
  const { useForm } = require("react-hook-form");
  function Form({ dv }) {
    const { control } = useForm({ defaultValues: { n: 12 } });
    return React.createElement(S.SgInputCurrency, {
      id: "x", label: "R", name: "n", control, currency: "BRL", locale: "pt-BR", showCurrencySymbol: false,
      inputProps: { defaultValue: dv }
    });
  }
  const h = setupDomHarness();
  try {
    const handle = await h.render(React.createElement(Form, { dv: undefined }));
    await flushDom();
    const before = q(h).value;
    assert.notEqual(before, "", "o valor do formulario aparece");
    await act(async () => { handle.root.render(React.createElement(Form, { dv: "99" })); });
    await flushDom();
    assert.equal(q(h).value, before);
  } finally { h.restore(); }
});

test("SgInputCurrency + RHF (register): o formulario manda, o default tardio nao reescreve o valor", async () => {
  const { useForm } = require("react-hook-form");
  function Form({ dv }) {
    const { register } = useForm({ defaultValues: { n: 12 } });
    return React.createElement(S.SgInputCurrency, {
      id: "x", label: "R", name: "n", register, currency: "BRL", locale: "pt-BR", showCurrencySymbol: false,
      inputProps: { defaultValue: dv }
    });
  }
  const h = setupDomHarness();
  try {
    const handle = await h.render(React.createElement(Form, { dv: undefined }));
    await flushDom();
    const before = q(h).value;
    await act(async () => { handle.root.render(React.createElement(Form, { dv: "99" })); });
    await flushDom();
    assert.equal(q(h).value, before);
  } finally { h.restore(); }
});

// --- 4. `value` controlado manda --------------------------------------------------------------------------------------------

test("SgInputText com `value` controlado: o default tardio nao e aplicado", async () => {
  const make = (dv) => React.createElement(S.SgInputText, {
    id: "x", label: "R", inputProps: { value: "Controlado", onChange: () => {}, ...(dv === undefined ? {} : { defaultValue: dv }) }
  });
  const h = setupDomHarness();
  try {
    const handle = await h.render(make(undefined));
    await flushDom();
    assert.equal(q(h).value, "Controlado");
    // Conta toda escrita de "Tardio" no DOM: o React pode re-sincronizar o valor controlado depois, mas o default nao pode ser escrito.
    const node = q(h);
    const proto = Object.getOwnPropertyDescriptor(h.window.HTMLInputElement.prototype, "value");
    const writes = [];
    Object.defineProperty(node, "value", {
      configurable: true,
      get() { return proto.get.call(this); },
      set(v) { writes.push(v); proto.set.call(this, v); }
    });
    await act(async () => { handle.root.render(make("Tardio")); });
    await flushDom();
    assert.equal(q(h).value, "Controlado");
    assert.ok(!writes.includes("Tardio"), "o default tardio nao foi escrito no campo controlado");
  } finally { h.restore(); }
});

// --- 5. StrictMode: o default tardio aplica UMA vez e nao emite onChange --------------------------------------------------

test("StrictMode: o default tardio e aplicado uma unica vez (conta a escrita em `checked`) e sem onChange", async () => {
  const changes = [];
  const make = (dv) => React.createElement(S.SgToggleSwitch, { id: "x", label: "R", defaultChecked: dv, onChange: (v) => changes.push(v) });
  const wrap = (el) => React.createElement(React.StrictMode, null, el);
  const h = setupDomHarness();
  try {
    const handle = await h.render(wrap(make(false)));
    await flushDom();
    assert.equal(q(h).checked, false);
    assert.deepEqual(changes, [], "montar com o default imediato nao emite onChange");
    const node = q(h);
    const proto = Object.getOwnPropertyDescriptor(h.window.HTMLInputElement.prototype, "checked");
    let writesTrue = 0;
    Object.defineProperty(node, "checked", {
      configurable: true,
      get() { return proto.get.call(this); },
      set(v) { if (v === true) writesTrue += 1; proto.set.call(this, v); }
    });
    await act(async () => { handle.root.render(wrap(make(true))); });
    await flushDom();
    assert.equal(q(h).checked, true, "o default tardio foi aplicado");
    assert.equal(writesTrue, 1, "aplicado uma unica vez");
    assert.deepEqual(changes, [], "0 onChange");
    await act(async () => { handle.root.render(wrap(make(true))); });
    await flushDom();
    assert.equal(writesTrue, 1, "reenviar o mesmo default nao reaplica");
  } finally { h.restore(); }
});

test("StrictMode: SgInputText com default tardio mostra o valor, 0 onChange, e o usuario depois altera sem o default voltar", async () => {
  const changes = [];
  const make = (dv) => React.createElement(S.SgInputText, {
    id: "x", label: "R", inputProps: { ...(dv === undefined ? {} : { defaultValue: dv }), onChange: (v) => changes.push(v) }
  });
  const wrap = (el) => React.createElement(React.StrictMode, null, el);
  const h = setupDomHarness();
  try {
    const handle = await h.render(wrap(make(undefined)));
    await flushDom();
    await act(async () => { handle.root.render(wrap(make("Tardio"))); });
    await flushDom();
    assert.equal(q(h).value, "Tardio");
    assert.deepEqual(changes, []);
    const { dispatchInput } = await import("./dom-harness.mjs");
    await dispatchInput(q(h), "Digitado");
    await flushDom();
    await act(async () => { handle.root.render(wrap(make("Outro"))); });
    await flushDom();
    assert.equal(q(h).value, "Digitado");
  } finally { h.restore(); }
});
