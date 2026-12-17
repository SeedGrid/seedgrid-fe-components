import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchMouse } from "./dom-harness.mjs";

// P210.F3.T1 - SgTextEditor: barra role=toolbar com nome acessivel; botoes de alternancia (negrito, italico,
// lista, alinhamento...) escrevem aria-pressed conforme o estado do tiptap; botoes de acao nao.
const require = createRequire(import.meta.url);
// O bundle do sandbox nao carrega o tiptap real sob require() (o StarterKit chega sem .configure), entao o tiptap e
// substituido por um editor falso: este teste cobre o mapeamento barra -> ARIA (role, aria-pressed), nao o tiptap.
// O editor falso guarda quais marcas estao ativas e o toggleX do chain as liga e desliga, como o isActive real.
const ReactForMock = require("react");
const TIPTAP_EXTENSIONS = new Set([
  "@tiptap/starter-kit", "@tiptap/extension-underline", "@tiptap/extension-link", "@tiptap/extension-image",
  "@tiptap/extension-text-align", "@tiptap/extension-text-style", "@tiptap/extension-color",
  "@tiptap/extension-highlight", "@tiptap/extension-subscript", "@tiptap/extension-superscript",
  "@tiptap/extension-font-family"
]);
// LIMITACAO: o tiptap real nao e exercitado. isActive aqui le um conjunto de marcas (com chave `nome:JSON(attrs)` quando
// ha atributos) que o teste liga/desliga via setMark; o que se prova e o mapeamento estado -> aria-pressed do componente.
let lastEditor = null;
const extensionStub = { configure() { return this; }, extend() { return this; } };
function fakeUseEditor() {
  const [, force] = ReactForMock.useReducer((n) => n + 1, 0);
  const ref = ReactForMock.useRef(null);
  if (!ref.current) {
    const active = new Set();
    const makeChain = (real) => {
      const toggles = [];
      const proxy = new Proxy({}, {
        get(_, prop) {
          if (prop === "run") {
            return () => {
              if (real) {
                for (const name of toggles) {
                  if (active.has(name)) active.delete(name); else active.add(name);
                }
                force();
              }
              return true;
            };
          }
          return (...args) => {
            if (typeof prop === "string" && prop.startsWith("toggle") && prop !== "toggleHeading" && prop !== "toggleHighlight") {
              const raw = prop.slice(6);
              toggles.push(raw.charAt(0).toLowerCase() + raw.slice(1));
            }
            return proxy;
          };
        }
      });
      return proxy;
    };
    ref.current = {
      isActive: (name, attrs) => active.has(attrs ? `${name}:${JSON.stringify(attrs)}` : name),
      setMark: (key, on) => { if (on) active.add(key); else active.delete(key); force(); },
      chain: () => makeChain(true),
      can: () => ({ chain: () => makeChain(false) }),
      getHTML: () => "<p></p>",
      getAttributes: () => ({}),
      commands: new Proxy({}, { get: () => () => true })
    };
  }
  lastEditor = ref.current;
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

const TOGGLES = ["Bold", "Italic", "Underline", "Strike", "Subscript", "Superscript", "Bullets", "Numbered", "Align left", "Align center", "Align right", "Justify"];

function buttonByLabel(document, label) {
  return Array.from(document.querySelectorAll("button")).find((b) => b.getAttribute("aria-label") === label);
}

async function renderEditor(harness, props = {}) {
  await harness.render(React.createElement(SgTextEditor, { id: "ed", defaultValueHtml: "<p>texto</p>", ...props }));
  await flushDom();
  await flushDom();
}

test("SgTextEditor: barra de ferramentas com role=toolbar e aria-label", async () => {
  const harness = setupDomHarness();
  try {
    await renderEditor(harness);
    const toolbar = harness.document.querySelector('[role="toolbar"]');
    assert.ok(toolbar, "role=toolbar");
    assert.ok((toolbar.getAttribute("aria-label") ?? "").trim().length > 0, "toolbar com aria-label");
    assert.ok(toolbar.querySelectorAll("button").length > 5, "botoes dentro da toolbar");
  } finally {
    harness.restore();
  }
});

test("SgTextEditor: botoes de alternancia tem aria-pressed=false e botoes de acao nao tem", async () => {
  const harness = setupDomHarness();
  try {
    await renderEditor(harness);
    const labels = Array.from(harness.document.querySelectorAll('[role="toolbar"] button')).map((b) => b.getAttribute("aria-label"));
    for (const label of TOGGLES) {
      const btn = buttonByLabel(harness.document, label);
      assert.ok(btn, `botao ${label} existe (labels: ${labels.join(", ")})`);
      assert.equal(btn.getAttribute("aria-pressed"), "false", `${label}: aria-pressed=false`);
    }
    for (const label of ["Link", "Image", "Clear", "Indent", "Outdent"]) {
      const btn = buttonByLabel(harness.document, label);
      assert.ok(btn, `botao de acao ${label} existe (labels: ${labels.join(", ")})`);
      assert.equal(btn.getAttribute("aria-pressed"), null, `${label}: acao, sem aria-pressed`);
    }
  } finally {
    harness.restore();
  }
});

test("SgTextEditor: aria-pressed acompanha o estado ativo (clicar em Negrito liga e desliga)", async () => {
  const harness = setupDomHarness();
  try {
    await renderEditor(harness);
    const bold = buttonByLabel(harness.document, "Bold");
    assert.equal(bold.getAttribute("aria-pressed"), "false");
    await dispatchMouse(bold, "click");
    await flushDom();
    assert.equal(buttonByLabel(harness.document, "Bold").getAttribute("aria-pressed"), "true", "ligado depois do clique");
    await dispatchMouse(buttonByLabel(harness.document, "Bold"), "click");
    await flushDom();
    assert.equal(buttonByLabel(harness.document, "Bold").getAttribute("aria-pressed"), "false", "desligado no segundo clique");
  } finally {
    harness.restore();
  }
});

const ALIGN = { "Align left": "left", "Align center": "center", "Align right": "right", Justify: "justify" };
const MARKS = { Bold: "bold", Italic: "italic", Underline: "underline", Strike: "strike", Subscript: "subscript", Superscript: "superscript", Bullets: "bulletList", Numbered: "orderedList" };

test("SgTextEditor: cada botao de alternancia mostra aria-pressed=true e volta a false conforme o estado do editor", async () => {
  const harness = setupDomHarness();
  try {
    await renderEditor(harness);
    assert.ok(lastEditor, "editor falso criado");
    const pressed = (label) => buttonByLabel(harness.document, label).getAttribute("aria-pressed");
    const set = async (key, on) => { await act(async () => { lastEditor.setMark(key, on); }); await flushDom(); };
    for (const [label, key] of Object.entries(MARKS)) {
      assert.equal(pressed(label), "false", `${label}: inicia false`);
      await set(key, true);
      assert.equal(pressed(label), "true", `${label}: true quando ativo`);
      for (const other of TOGGLES) if (other !== label) assert.equal(pressed(other), "false", `${other}: nao muda com ${label}`);
      await set(key, false);
      assert.equal(pressed(label), "false", `${label}: false ao desativar`);
    }
    for (const [label, align] of Object.entries(ALIGN)) {
      const key = `paragraph:${JSON.stringify({ textAlign: align })}`;
      await set(key, true);
      assert.equal(pressed(label), "true", `${label}: true quando ativo`);
      for (const other of Object.keys(ALIGN)) if (other !== label) assert.equal(pressed(other), "false", `${other}: inativo com ${label} ativo`);
      await set(key, false);
      assert.equal(pressed(label), "false", `${label}: false ao desativar`);
    }
  } finally {
    harness.restore();
  }
});
