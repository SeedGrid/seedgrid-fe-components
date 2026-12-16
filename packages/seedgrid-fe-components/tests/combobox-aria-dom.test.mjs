import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchKeyboard } from "./dom-harness.mjs";

// P210.F3.T1 (grupo c) - SgCombobox (select simples) como combobox select-only (WAI-ARIA 1.2 / APG):
// input role=combobox com aria-haspopup=listbox, aria-expanded, aria-controls e aria-activedescendant;
// popup role=listbox; opcoes role=option com id estavel, aria-selected e aria-disabled;
// "carregando"/"vazio" em regiao aria-live. SgPeriodSelector e SgYearPartSelector herdam.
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

const ITEMS = [
  { id: 1, label: "Argentina", group: "Sul" },
  { id: 2, label: "Brasil", group: "Sul" },
  { id: 3, label: "Chile", group: "Sul", enabled: false },
  { id: 4, label: "Dinamarca", group: "Norte" }
];

const input = (h, id = "pais") => {
  const el = h.document.querySelector(`input#${id}`);
  assert.ok(el, "input renderizado");
  return el;
};
const options = (h) => Array.from(h.document.querySelectorAll('[role="option"]'));
async function key(el, k, init = {}) {
  const e = await dispatchKeyboard(el, "keydown", { key: k, ...init });
  await flushDom();
  return e;
}
async function withHarness(element, fn) {
  const h = setupDomHarness();
  try {
    await h.render(element);
    await flushDom();
    await fn(h);
  } finally {
    h.restore();
  }
}
// mapItem explicito: o mapeamento padrao do SgCombobox nao repassa `enabled` do item (comportamento anterior, fora do escopo).
const Combo = (props = {}) => React.createElement(S.SgCombobox, { id: "pais", label: "Pais", source: ITEMS, mapItem: (r) => r, ...props });

test("fechado: role=combobox, aria-haspopup=listbox, aria-expanded=false, sem controls/activedescendant", async () => {
  await withHarness(Combo(), (h) => {
    const el = input(h);
    assert.equal(el.getAttribute("role"), "combobox");
    assert.equal(el.getAttribute("aria-haspopup"), "listbox");
    assert.equal(el.getAttribute("aria-expanded"), "false");
    assert.equal(el.getAttribute("aria-controls"), null);
    assert.equal(el.getAttribute("aria-activedescendant"), null);
    assert.equal(h.document.querySelector('[role="listbox"]'), null);
  });
});

test("aberto: listbox com id estavel e nome, opcoes com id, aria-selected e aria-disabled", async () => {
  await withHarness(Combo(), async (h) => {
    const el = input(h);
    await act(async () => el.focus());
    await key(el, "ArrowDown");
    assert.equal(el.getAttribute("aria-expanded"), "true");
    assert.equal(el.getAttribute("aria-controls"), "pais-listbox");
    const lb = h.document.getElementById("pais-listbox");
    assert.ok(lb);
    assert.equal(lb.getAttribute("role"), "listbox");
    assert.equal(lb.getAttribute("aria-labelledby"), "pais-label", "listbox nomeado pelo rotulo visivel");
    const opts = options(h);
    assert.deepEqual(opts.map((o) => o.id), ["pais-option-0", "pais-option-1", "pais-option-2", "pais-option-3"]);
    assert.ok(opts.every((o) => lb.contains(o)));
    assert.equal(opts[2].getAttribute("aria-disabled"), "true");
    assert.ok([0, 1, 3].every((i) => opts[i].getAttribute("aria-disabled") === null));
    assert.equal(h.document.querySelectorAll('[role="group"]').length, 0, "sem grouped, sem grupos");
  });
});

test("setas, Home e End movem o aria-activedescendant; Enter seleciona e fecha; Esc fecha", async () => {
  const changes = [];
  await withHarness(Combo({ onValueChange: (v) => changes.push(v) }), async (h) => {
    const el = input(h);
    await act(async () => el.focus());
    await key(el, "ArrowDown");
    const active = () => el.getAttribute("aria-activedescendant");
    assert.equal(active(), "pais-option-0");
    assert.equal(h.document.getElementById("pais-option-0").getAttribute("aria-selected"), "true");
    assert.equal(h.document.getElementById("pais-option-1").getAttribute("aria-selected"), "false");
    await key(el, "ArrowDown");
    assert.equal(active(), "pais-option-1");
    await key(el, "End");
    assert.equal(active(), "pais-option-3");
    await key(el, "Home");
    assert.equal(active(), "pais-option-0");
    await key(el, "ArrowUp");
    assert.equal(active(), "pais-option-0", "nao passa do primeiro");
    await key(el, "ArrowDown");
    await key(el, "Enter");
    assert.deepEqual(changes, [2]);
    assert.equal(el.value, "Brasil");
    assert.equal(el.getAttribute("aria-expanded"), "false");
    assert.equal(el.getAttribute("aria-activedescendant"), null);
    assert.equal(h.document.querySelector('[role="listbox"]'), null);
    await key(el, "ArrowDown");
    assert.equal(el.getAttribute("aria-expanded"), "true");
    assert.equal(el.getAttribute("aria-activedescendant"), "pais-option-1", "abre na opcao selecionada");
    await key(el, "Escape");
    assert.equal(el.getAttribute("aria-expanded"), "false");
    assert.equal(el.value, "Brasil", "Esc mantem o valor");
  });
});

test("grouped: grupos com role=group nomeados pelo cabecalho", async () => {
  await withHarness(Combo({ grouped: true }), async (h) => {
    const el = input(h);
    await act(async () => el.focus());
    await key(el, "ArrowDown");
    const groups = Array.from(h.document.querySelectorAll('[role="group"]'));
    assert.equal(groups.length, 2);
    const lb = h.document.getElementById("pais-listbox");
    assert.ok(groups.every((g) => lb.contains(g)));
    const label = h.document.getElementById(groups[0].getAttribute("aria-labelledby"));
    assert.equal(label.textContent, "Sul");
    assert.equal(options(h).length, 4);
  });
});

test("vazio: regiao aria-live anuncia, texto visual aria-hidden, listbox sem filhos", async () => {
  await withHarness(Combo({ source: [], emptyText: "Nada aqui" }), async (h) => {
    const el = input(h);
    await act(async () => el.focus());
    await key(el, "ArrowDown");
    const live = h.document.querySelector('[aria-live="polite"]');
    assert.equal(live.textContent, "Nada aqui");
    assert.equal(h.document.getElementById("pais-listbox").children.length, 0);
    assert.equal(options(h).length, 0);
    assert.equal(el.getAttribute("aria-activedescendant"), null);
  });
});

test("desabilitado: nunca expande", async () => {
  await withHarness(Combo({ enabled: false }), async (h) => {
    const el = input(h);
    await key(el, "ArrowDown");
    assert.equal(el.getAttribute("aria-expanded"), "false");
    assert.equal(h.document.querySelector('[role="listbox"]'), null);
  });
});

test("openOnFocus continua abrindo ao focar, ja com aria-expanded=true", async () => {
  await withHarness(Combo({ openOnFocus: true }), async (h) => {
    const el = input(h);
    await act(async () => el.focus());
    await flushDom();
    assert.equal(el.getAttribute("aria-expanded"), "true");
    assert.ok(h.document.getElementById("pais-listbox"));
  });
});

test("erro: aria-invalid e aria-describedby continuam ligados ao role=alert", async () => {
  await withHarness(Combo({ error: "Obrigatorio" }), (h) => {
    const el = input(h);
    assert.equal(el.getAttribute("aria-invalid"), "true");
    assert.equal(el.getAttribute("aria-describedby"), "pais-error");
    assert.equal(h.document.getElementById("pais-error").getAttribute("role"), "alert");
  });
});

test("SgPeriodSelector herda: combobox/listbox/option com ids do seletor", async () => {
  await withHarness(React.createElement(S.SgPeriodSelector, { id: "per", label: "Periodo" }), async (h) => {
    const el = input(h, "per");
    assert.equal(el.getAttribute("role"), "combobox");
    await act(async () => el.focus());
    await flushDom();
    assert.equal(el.getAttribute("aria-expanded"), "true");
    const lb = h.document.getElementById("per-listbox");
    assert.equal(lb.getAttribute("role"), "listbox");
    assert.ok(options(h).length > 3);
    assert.ok(options(h).every((o) => /^per-option-\d+$/.test(o.id)));
    assert.ok(h.document.querySelectorAll('[role="group"]').length >= 1, "presets agrupados");
  });
});

test("SgYearPartSelector herda: tres comboboxes com ids proprios", async () => {
  await withHarness(React.createElement(S.SgYearPartSelector, { id: "yp" }), async (h) => {
    for (const part of ["year", "kind", "part"]) {
      const el = input(h, `yp-${part}`);
      assert.equal(el.getAttribute("role"), "combobox", part);
      assert.equal(el.getAttribute("aria-expanded"), "false", part);
    }
    const year = input(h, "yp-year");
    await act(async () => year.focus());
    await flushDom();
    assert.equal(year.getAttribute("aria-controls"), "yp-year-listbox");
    assert.ok(options(h).every((o) => /^yp-year-option-\d+$/.test(o.id)));
  });
});
