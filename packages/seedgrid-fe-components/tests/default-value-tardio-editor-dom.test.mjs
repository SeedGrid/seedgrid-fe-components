import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom } from "./dom-harness.mjs";

// P243.F4.T10 (D15 + D17) - SgTextEditor: `defaultValueHtml` imediato ou tardio.
// LIMITACAO: o tiptap real nao carrega sob require() neste harness (veja text-editor-aria-dom.test.mjs), entao o editor e um
// falso que guarda o conteudo (`content` inicial e cada `setContent`) e deixa o teste simular a edicao do usuario (onUpdate).
// O que se prova e o contrato do componente com o editor (quando reaplicar e quando nao); o tiptap real fica para o
// Playwright da P243.F4.T11.
const require = createRequire(import.meta.url);
const ReactForMock = require("react");
const TIPTAP_EXTENSIONS = new Set([
  "@tiptap/starter-kit", "@tiptap/extension-underline", "@tiptap/extension-link", "@tiptap/extension-image",
  "@tiptap/extension-text-align", "@tiptap/extension-text-style", "@tiptap/extension-color",
  "@tiptap/extension-highlight", "@tiptap/extension-subscript", "@tiptap/extension-superscript",
  "@tiptap/extension-font-family"
]);
const extensionStub = { configure() { return this; }, extend() { return this; } };
const state = { editor: null, setContentCalls: [], options: null };
function fakeUseEditor(options) {
  state.options = options;
  const ref = ReactForMock.useRef(null);
  if (!ref.current) {
    const chain = () => new Proxy({}, { get: (_, prop) => (prop === "run" ? () => true : () => chain()) });
    const editor = {
      html: options.content ?? "",
      isActive: () => false,
      chain,
      can: () => ({ chain }),
      getHTML: () => editor.html,
      getAttributes: () => ({}),
      commands: new Proxy({}, {
        get: (_, prop) => prop === "setContent"
          ? (html, emit) => { editor.html = html; state.setContentCalls.push([html, emit]); return true; }
          : () => true
      })
    };
    ref.current = editor;
    state.editor = editor;
  }
  return ref.current;
}
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (TIPTAP_EXTENSIONS.has(request)) return extensionStub;
  if (request === "@tiptap/react") return { useEditor: fakeUseEditor, EditorContent: () => null };
  return originalLoad.call(this, request, parent, isMain);
};
const { SgTextEditor } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

async function mount(html) {
  state.setContentCalls = [];
  const h = setupDomHarness();
  const changes = [];
  const make = (v) => React.createElement(SgTextEditor, { id: "ed", ...(v === undefined ? {} : { defaultValueHtml: v }), onChangeHtml: (x) => changes.push(x) });
  const handle = await h.render(make(html));
  await flushDom();
  const rerender = async (v) => { await act(async () => { handle.root.render(make(v)); }); await flushDom(); };
  const userEdits = async (to) => {
    await act(async () => { state.editor.html = to; state.options.onUpdate({ editor: state.editor }); });
    await flushDom();
  };
  return { h, changes, rerender, userEdits };
}

test("SgTextEditor a: defaultValueHtml imediato vira o conteudo inicial", async () => {
  const m = await mount("<p>A</p>");
  try {
    assert.equal(state.options.content, "<p>A</p>");
  } finally { m.h.restore(); }
});

test("SgTextEditor b1: defaultValueHtml tardio (campo vazio) preenche o editor sem emitir update", async () => {
  const m = await mount(undefined);
  try {
    await m.rerender("<p>B</p>");
    assert.deepEqual(state.setContentCalls, [["<p>B</p>", false]]);
    assert.deepEqual(m.changes, []);
  } finally { m.h.restore(); }
});

test("SgTextEditor b2: defaultValueHtml que muda (A -> B) com o editor intocado preenche", async () => {
  const m = await mount("<p>A</p>");
  try {
    await m.rerender("<p>B</p>");
    assert.deepEqual(state.setContentCalls, [["<p>B</p>", false]]);
  } finally { m.h.restore(); }
});

test("SgTextEditor c: defaultValueHtml tardio NAO sobrescreve o que o usuario editou", async () => {
  for (const initial of [undefined, "<p>A</p>"]) {
    const m = await mount(initial);
    try {
      await m.userEdits("<p>digitado</p>");
      await m.rerender("<p>B</p>");
      assert.deepEqual(state.setContentCalls, []);
      assert.equal(state.editor.html, "<p>digitado</p>");
    } finally { m.h.restore(); }
  }
});

test("SgTextEditor d: o mesmo defaultValueHtml reenviado nao refaz o conteudo", async () => {
  const m = await mount("<p>A</p>");
  try {
    await m.rerender("<p>A</p>");
    assert.deepEqual(state.setContentCalls, []);
  } finally { m.h.restore(); }
});

test("SgTextEditor c2: carregar um arquivo HTML (botao Carregar) conta como edicao: o defaultValueHtml tardio nao sobrescreve", async () => {
  const m = await mount("<p>A</p>");
  const hadParser = "DOMParser" in globalThis;
  globalThis.DOMParser = m.h.window.DOMParser;
  try {
    const input = m.h.document.querySelector('input[type="file"]');
    assert.ok(input, "input de arquivo do botao Carregar");
    const file = { text: async () => "<html><body><p>do arquivo</p></body></html>" };
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    await act(async () => { input.dispatchEvent(new m.h.window.Event("change", { bubbles: true })); });
    await flushDom(); await flushDom();
    assert.equal(state.setContentCalls.length, 1, "o arquivo foi carregado no editor");
    const loaded = state.editor.html;
    await m.rerender("<p>B</p>");
    assert.equal(state.setContentCalls.length, 1, "o default B nao reaplicou");
    assert.equal(state.editor.html, loaded);
  } finally { if (!hadParser) delete globalThis.DOMParser; m.h.restore(); }
});
