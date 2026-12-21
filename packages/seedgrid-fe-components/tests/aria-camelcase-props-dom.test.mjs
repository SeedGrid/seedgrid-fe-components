import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import React from "react";
import { setupDomHarness, flushDom } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const { SgBadge, SgMultiSelect } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

// P243.F4.T23 (emenda da D11): props de acessibilidade em camelCase (`ariaLabel`, `ariaDescribedBy`),
// sem alias do nome com hifen. O atributo DOM renderizado continua com o nome real (aria-label, aria-describedby).
const OPTIONS = [
  { label: "Alfa", value: "a" },
  { label: "Gama", value: "g" }
];

async function withRender(element, fn) {
  const harness = setupDomHarness();
  try {
    await harness.render(element);
    await flushDom();
    await fn(harness);
  } finally {
    harness.restore();
  }
}

test("SgBadge: ariaLabel chega ao atributo aria-label (selo comum e ponto)", async () => {
  await withRender(React.createElement(SgBadge, { value: "3", ariaLabel: "3 mensagens" }), async (h) => {
    assert.equal(h.document.querySelector('[aria-label="3 mensagens"]')?.textContent, "3");
  });
  await withRender(React.createElement(SgBadge, { dot: true, ariaLabel: "Online" }), async (h) => {
    assert.ok(h.document.querySelector('span[aria-label="Online"]'));
  });
});

test("SgBadge: o nome antigo `aria-label` deixou de ser prop (nao e mais repassado)", async () => {
  await withRender(React.createElement(SgBadge, { value: "3", "aria-label": "antigo" }), async (h) => {
    assert.equal(h.document.querySelector('[aria-label="antigo"]'), null);
  });
});

test("SgMultiSelect: ariaDescribedBy chega ao campo, mesclado com o id do erro", async () => {
  await withRender(
    React.createElement(SgMultiSelect, { id: "ms", label: "Itens", options: OPTIONS, error: "E", ariaDescribedBy: "dica" }),
    async (h) => {
      const ids = (h.document.querySelector("#ms").getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
      assert.ok(ids.includes("dica"));
      assert.ok(ids.includes("ms-error"));
    }
  );
});

test("SgMultiSelect: o nome antigo `aria-describedby` deixou de ser prop", async () => {
  await withRender(
    React.createElement(SgMultiSelect, { id: "ms", label: "Itens", options: OPTIONS, "aria-describedby": "antigo" }),
    async (h) => {
      const ids = (h.document.querySelector("#ms").getAttribute("aria-describedby") ?? "").split(/\s+/);
      assert.ok(!ids.includes("antigo"));
    }
  );
});

test("manifesto de props geradas: nenhuma prop de primeiro nivel com hifen; os nomes camelCase existem", () => {
  const manifest = JSON.parse(readFileSync(new URL("../src/ai-meta/generated-props.json", import.meta.url), "utf8"));
  const hyphenated = [];
  for (const [component, props] of Object.entries(manifest)) {
    for (const p of props) if (p.name.includes("-")) hyphenated.push(`${component}.${p.name}`);
  }
  assert.deepEqual(hyphenated, []);
  const names = (c) => (manifest[c] ?? []).map((p) => p.name);
  assert.ok(names("SgBadge").includes("ariaLabel"));
  assert.ok(names("SgMultiSelect").includes("ariaDescribedBy"));
});
