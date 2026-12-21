import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchKeyboard, dispatchMouse } from "./dom-harness.mjs";

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const COMPONENTS = require("../dist/sandbox.cjs");
Module._load = originalLoad;
const { SgMultiSelect, SgMultiSelectChips, SgDatatable, SgPickList, SgInputPassword, SgInputPhone, SgInputPostalCode } = COMPONENTS;
const h = React.createElement;

// P210.F3.T1 (grupo h) - decisoes do dono de 2026-12-17: D9 (nome acessivel dos listbox de MultiSelect/MultiSelectChips/
// Datatable em cartoes), D10 (SgPickList), D12 (CEP sem placeholder visivel), D13 (dica do telefone: celular e fixo),
// D15 (botao mostrar/ocultar senha alcancavel por teclado).
async function withDom(element, fn) {
  const harness = setupDomHarness();
  try {
    await harness.render(element);
    await flushDom();
    await fn(harness.document, harness);
  } finally {
    harness.restore();
  }
}

const OPTIONS = [{ label: "Alfa", value: "a" }, { label: "Gama", value: "g" }];

// ---- D9: MultiSelect / MultiSelectChips ----------------------------------------------------------------------------

for (const [name, Component, selector] of [["SgMultiSelect", SgMultiSelect, "input#ms"], ["SgMultiSelectChips", SgMultiSelectChips, "#ms"]]) {
  test(`D9 ${name}: o listbox e nomeado pelo rotulo do campo (aria-labelledby)`, async () => {
    await withDom(h(Component, { id: "ms", label: "Itens", options: OPTIONS }), async (doc) => {
      const field = doc.querySelector(selector);
      await act(async () => field.focus());
      await dispatchKeyboard(field, "keydown", { key: "ArrowDown" });
      await flushDom();
      const listbox = doc.querySelector('[role="listbox"]');
      assert.ok(listbox, "listbox aberto");
      assert.equal(listbox.getAttribute("aria-labelledby"), "ms-label");
      assert.equal(doc.getElementById("ms-label")?.textContent.replace("*", "").trim(), "Itens");
      assert.equal(listbox.getAttribute("aria-label"), null, "sem aria-label duplicado");
    });
  });

  test(`D9 ${name}: sem rotulo, o listbox usa o placeholder como aria-label`, async () => {
    await withDom(h(Component, { id: "ms", placeholder: "Escolha itens", options: OPTIONS }), async (doc) => {
      const field = doc.querySelector(selector);
      await act(async () => field.focus());
      await dispatchKeyboard(field, "keydown", { key: "ArrowDown" });
      await flushDom();
      const listbox = doc.querySelector('[role="listbox"]');
      assert.ok(listbox, "listbox aberto");
      assert.equal(listbox.getAttribute("aria-label"), "Escolha itens");
      assert.equal(listbox.getAttribute("aria-labelledby"), null);
    });
  });
}

// ---- D9: Datatable em cartoes -----------------------------------------------------------------------------------------

const ROWS = [{ id: 1, name: "Carlos" }, { id: 2, name: "Ana" }];
const COLUMNS = [{ field: "id", header: "Id", cardHidden: true }, { field: "name", header: "Nome", cardTitle: true }];
const tableProps = (extra) => ({ value: ROWS, columns: COLUMNS, dataKey: "id", mobileMode: "cards", selectionMode: "multiple", ...extra });
const cardsList = (doc) => doc.querySelector("[data-sg-datatable-cards] ul");

test("D9 SgDatatable em cartoes: prop ariaLabel nomeia o listbox", async () => {
  await withDom(h(SgDatatable, tableProps({ ariaLabel: "Clientes", title: "Outro" })), (doc) => {
    assert.equal(cardsList(doc).getAttribute("role"), "listbox");
    assert.equal(cardsList(doc).getAttribute("aria-label"), "Clientes");
  });
});

test("D9 SgDatatable em cartoes: sem ariaLabel cai no titulo da tabela; sem titulo fica sem nome", async () => {
  await withDom(h(SgDatatable, tableProps({ title: "Clientes ativos" })), (doc) => {
    assert.equal(cardsList(doc).getAttribute("aria-label"), "Clientes ativos");
  });
  await withDom(h(SgDatatable, tableProps({})), (doc) => {
    assert.equal(cardsList(doc).getAttribute("aria-label"), null);
  });
});

test("D9 SgDatatable em cartoes sem selecao: lista simples nao ganha aria-label", async () => {
  await withDom(h(SgDatatable, tableProps({ selectionMode: undefined, ariaLabel: "Clientes" })), (doc) => {
    assert.equal(cardsList(doc).getAttribute("role"), "list");
    assert.equal(cardsList(doc).getAttribute("aria-label"), null);
  });
});

// ---- D10: SgPickList --------------------------------------------------------------------------------------------------

test("D10 SgPickList: os dois listbox tem nome acessivel (origem e destino)", async () => {
  await withDom(h(SgPickList, { id: "pl", title: "Escolha", source: OPTIONS, target: [] }), (doc) => {
    assert.equal(doc.querySelector("#pl-source").getAttribute("aria-label"), "Source list");
    assert.equal(doc.querySelector("#pl-target").getAttribute("aria-label"), "Target list");
  });
});

test("D10 SgPickList: sourceHeader/targetHeader do consumidor vencem o dicionario no nome do listbox", async () => {
  await withDom(h(SgPickList, { id: "pl", title: "Escolha", source: OPTIONS, target: [], sourceHeader: "Disponiveis", targetHeader: "Escolhidos" }), (doc) => {
    assert.equal(doc.querySelector("#pl-source").getAttribute("aria-label"), "Disponiveis");
    assert.equal(doc.querySelector("#pl-target").getAttribute("aria-label"), "Escolhidos");
  });
});

// ---- D12 / D13: CEP e telefone ----------------------------------------------------------------------------------------

test("D12 SgInputPostalCode: sem placeholder do pais no input (so a dica sr-only por aria-describedby)", async () => {
  for (const [country, format] of [["BR", "00000-000"], ["PT", "0000-000"], ["US", "00000"]]) {
    await withDom(h(SgInputPostalCode, { id: "cep", label: "CEP", country }), (doc) => {
      const input = doc.querySelector("input#cep");
      assert.notEqual(input.getAttribute("placeholder"), format, `${country}: formato nao vira placeholder`);
      assert.equal(input.getAttribute("placeholder"), "CEP");
      assert.ok(doc.querySelector("#cep-format").className.includes("sr-only"));
      assert.ok(doc.querySelector("#cep-format").textContent.includes(format));
      assert.ok((input.getAttribute("aria-describedby") ?? "").split(/\s+/).includes("cep-format"));
    });
  }
});

test("D13 SgInputPhone: a dica sr-only mostra celular e fixo", async () => {
  await withDom(h(SgInputPhone, { id: "tel", label: "Telefone" }), (doc) => {
    const hint = doc.querySelector("#tel-format");
    assert.ok(hint.className.includes("sr-only"));
    assert.ok(hint.textContent.includes("(00) 00000-0000"));
    assert.ok(hint.textContent.includes("(00) 0000-0000"));
  });
});

// ---- D15: botao mostrar/ocultar senha -------------------------------------------------------------------------------

test("D15 SgInputPassword: o botao mostrar/ocultar fica fora do Tab e escondido do leitor de tela (tabindex=-1, aria-hidden, sem aria-pressed; P243.F4.T9, D18)", async () => {
  await withDom(h(SgInputPassword, { id: "pw", label: "Senha" }), (doc) => {
    const button = doc.querySelector('button[aria-label="Show password"]');
    assert.ok(button, "botao com nome acessivel");
    assert.equal(button.getAttribute("tabindex"), "-1", "fora do Tab");
    assert.equal(button.getAttribute("aria-hidden"), "true", "escondido do leitor de tela");
    assert.equal(button.getAttribute("aria-pressed"), null);
  });
});

test("D15 SgInputPassword: Enter/Espaco (click do botao focado) alterna o tipo e o nome; campo segue editavel", async () => {
  await withDom(h(SgInputPassword, { id: "pw", label: "Senha" }), async (doc) => {
    const input = doc.querySelector("input#pw");
    assert.equal(input.getAttribute("type"), "password");
    const button = doc.querySelector('button[aria-label="Show password"]');
    button.focus();
    assert.equal(doc.activeElement, button, "botao recebe foco");
    // Enter/Espaco em <button> disparam click no navegador; o harness nao sintetiza, entao simulamos o click.
    await dispatchMouse(button, "click");
    await flushDom();
    assert.equal(input.getAttribute("type"), "text");
    const hide = doc.querySelector('button[aria-label="Hide password"]');
    assert.ok(hide);
    await dispatchMouse(hide, "click");
    await flushDom();
    assert.equal(input.getAttribute("type"), "password");
  });
});

test("D15 SgInputPassword: o botao de mostrar/ocultar e type=button e o clique nele nao envia o formulario", async () => {
  let submitted = 0;
  await withDom(
    h("form", { onSubmit: (e) => { e.preventDefault(); submitted += 1; } }, h(SgInputPassword, { id: "pw", label: "Senha" }), h("button", { type: "submit", id: "go" }, "ok")),
    async (doc) => {
      const toggle = doc.querySelector('button[aria-label="Show password"]');
      assert.equal(toggle.getAttribute("type"), "button", "type=button: nunca submete");
      await dispatchMouse(toggle, "click");
      await flushDom();
      assert.equal(submitted, 0);
    }
  );
});
