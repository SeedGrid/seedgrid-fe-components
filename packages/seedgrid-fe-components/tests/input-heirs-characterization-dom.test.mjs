import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchMouse, dispatchKeyboard, dispatchInput } from "./dom-harness.mjs";

// Caracterizacao (P242.F1.T4): retrato do estado ATUAL dos herdeiros do SgInputText quanto a papel, nome acessivel,
// erro acessivel (P210), atributos de lista e teclado. NAO e especificacao: afirma o que existe hoje, inclusive o que
// e ausente ("ausente hoje"). Se um destes testes quebrar porque o componente melhorou, atualize o retrato de proposito.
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
  { id: 1, label: "Um" },
  { id: 2, label: "Dois" },
  { id: 3, label: "Tres" }
];
const OPTIONS = [
  { value: "a", label: "A" },
  { value: "b", label: "B" },
  { value: "c", label: "C" }
];

// [nome, componente, props extras]
const HEIRS = [
  ["SgInputPassword", S.SgInputPassword, {}],
  ["SgInputDate", S.SgInputDate, {}],
  ["SgInputDateTime", S.SgInputDateTime, {}],
  ["SgCombobox", S.SgCombobox, { source: ITEMS }],
  ["SgMultiSelect", S.SgMultiSelect, { options: OPTIONS }],
  ["SgInputCPF", S.SgInputCPF, {}],
  ["SgInputCNPJ", S.SgInputCNPJ, {}],
  ["SgInputCPFCNPJ", S.SgInputCPFCNPJ, {}],
  ["SgInputEmail", S.SgInputEmail, {}],
  ["SgInputPhone", S.SgInputPhone, {}],
  ["SgInputPostalCode", S.SgInputPostalCode, {}],
  ["SgInputTextSearch", S.SgInputTextSearch, { onChange: () => {} }],
  ["SgAutocomplete", S.SgAutocomplete, { value: "", onChange: () => {}, source: () => [] }]
];

async function withHarness(name, extra, fn, extraProps = {}) {
  const entry = HEIRS.find(([n]) => n === name);
  assert.ok(entry, `componente ${name}`);
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(entry[1], { id: "x", label: "Rotulo", ...entry[2], ...extra, ...extraProps }));
    await flushDom();
    const input = harness.document.querySelector("input#x");
    assert.ok(input, `${name}: input renderizado`);
    await fn(harness, input);
  } finally {
    harness.restore();
  }
}

async function key(input, k, init = {}) {
  const event = await dispatchKeyboard(input, "keydown", { key: k, ...init });
  await flushDom();
  return event;
}

const attr = (el, name) => el.getAttribute(name);

// --- Nome acessivel (rotulo) ---------------------------------------------------------------------------------------

test("rotulo: todos os herdeiros tem <label for=id>; so Date/DateTime tem DOIS rotulos para o mesmo input", async () => {
  for (const [name] of HEIRS) {
    await withHarness(name, {}, async (harness, input) => {
      const labels = Array.from(input.labels);
      const inner = harness.document.getElementById("x-label");
      assert.ok(inner, `${name}: rotulo com id estavel x-label`);
      assert.equal(inner.tagName, "LABEL");
      assert.equal(attr(inner, "for"), "x");
      assert.ok(labels.includes(inner));
      if (name === "SgInputDate" || name === "SgInputDateTime") {
        // diferente dos demais: rotulo externo (sem id) + rotulo interno x-label (rotulo duplicado para o mesmo input).
        assert.equal(labels.length, 2, `${name}: dois rotulos hoje`);
        assert.ok(labels.some((l) => l.id === ""), `${name}: o externo nao tem id`);
        assert.match(labels.find((l) => l.id === "").textContent, /Rotulo/);
        if (name === "SgInputDateTime") assert.equal(inner.textContent, "", "DateTime: o rotulo interno x-label fica VAZIO hoje");
        else assert.match(inner.textContent, /Rotulo/);
      } else {
        assert.equal(labels.length, 1, `${name}: um rotulo`);
        assert.match(inner.textContent, /Rotulo/);
      }
      assert.equal(attr(input, "aria-label"), null, `${name}: sem aria-label (ausente hoje)`);
      assert.equal(attr(input, "aria-labelledby"), null, `${name}: sem aria-labelledby (usa label for)`);
    });
  }
});

// --- Papel e estado sem erro -----------------------------------------------------------------------------------------

test("sem erro: nenhum herdeiro tem aria-invalid, aria-describedby ou role=alert", async () => {
  for (const [name] of HEIRS) {
    await withHarness(name, {}, async (harness, input) => {
      assert.equal(attr(input, "aria-invalid"), null, `${name}: sem aria-invalid`);
      // P210 (grupo g): Phone e PostalCode ligam a dica de formato (x-format) por aria-describedby, mesmo sem erro.
      const expectedDescribedBy = name === "SgInputPhone" || name === "SgInputPostalCode" ? "x-format" : null;
      assert.equal(attr(input, "aria-describedby"), expectedDescribedBy, `${name}: aria-describedby so com a dica de formato (ou nenhum)`);
      assert.equal(harness.document.querySelector('[role="alert"]'), null, `${name}: sem role=alert`);
      assert.equal(harness.document.getElementById("x-error"), null, `${name}: sem x-error`);
    });
  }
});

test("papel do elemento focavel: so SgCombobox, SgMultiSelect e SgAutocomplete declaram role=combobox; os demais ficam sem role", async () => {
  const expected = {
    SgInputPassword: null,
    SgInputDate: null,
    SgInputDateTime: null,
    SgCombobox: "combobox", // P210.F3.T1 (grupo c): select-only combobox
    SgMultiSelect: "combobox",
    SgInputCPF: null,
    SgInputCNPJ: null,
    SgInputCPFCNPJ: null,
    SgInputEmail: null,
    SgInputPhone: null,
    SgInputPostalCode: null,
    SgInputTextSearch: null,
    SgAutocomplete: "combobox"
  };
  for (const [name] of HEIRS) {
    await withHarness(name, {}, async (_h, input) => {
      assert.equal(attr(input, "role"), expected[name], `${name}: role`);
    });
  }
});

test("tipo nativo do input: Password=password, Date=date, DateTime=datetime-local, Email=email, demais=text", async () => {
  const expected = {
    SgInputPassword: "password",
    SgInputDate: "date",
    SgInputDateTime: "datetime-local",
    SgInputEmail: "email"
  };
  for (const [name] of HEIRS) {
    await withHarness(name, {}, async (_h, input) => {
      assert.equal(attr(input, "type"), expected[name] ?? "text", `${name}: type`);
    });
  }
});

// --- Erro externo (prop error): paridade com o P210 -----------------------------------------------------------------

test("erro externo: os 13 herdeiros ligam o input ao <p id=x-error role=alert> (aria-invalid + aria-describedby)", async () => {
  for (const [name] of HEIRS) {
    await withHarness(name, { error: "Erro externo" }, async (harness, input) => {
      assert.equal(attr(input, "aria-invalid"), "true", `${name}: aria-invalid`);
      assert.equal(harness.document.querySelectorAll("#x-error").length, 1, `${name}: um unico x-error`);
      const error = harness.document.getElementById("x-error");
      assert.equal(error.tagName, "P");
      assert.equal(attr(error, "role"), "alert", `${name}: role=alert`);
      assert.match(error.textContent, /Erro externo/);
      const expectedIds = name === "SgInputPhone" || name === "SgInputPostalCode" ? ["x-format", "x-error"] : ["x-error"];
      assert.deepEqual((attr(input, "aria-describedby") ?? "").split(/\s+/), expectedIds, `${name}: describedby so com x-error (e a dica de formato no Phone/PostalCode)`);
    });
  }
});

test("erro externo + aria-describedby do consumidor: combinados sem duplicar nos 13 herdeiros (SgMultiSelect pela prop propria, P243.F4.T7)", async () => {
  // Medimos todos e registramos quem perde o describedby do consumidor.
  // O SgMultiSelect omite `inputProps` do tipo: o consumidor usa a prop propria `aria-describedby` (P243.F4.T7, D11).
  const kept = [];
  const lost = [];
  for (const [name] of HEIRS) {
    await withHarness(
      name,
      name === "SgMultiSelect"
        ? { error: "E", "aria-describedby": "dica" }
        : { error: "E", inputProps: { "aria-describedby": "dica" } },
      async (_h, input) => {
        const ids = (attr(input, "aria-describedby") ?? "").split(/\s+/).filter(Boolean);
        assert.ok(ids.includes("x-error"), `${name}: x-error presente`);
        assert.equal(new Set(ids).size, ids.length, `${name}: sem id repetido`);
        (ids.includes("dica") ? kept : lost).push(name);
      }
    );
  }
  assert.deepEqual(lost, [], "nenhum herdeiro perde o aria-describedby do consumidor");
  assert.equal(kept.length, HEIRS.length);
});

// --- Erro de validacao interna -----------------------------------------------------------------------------------------

test("required vazio ao sair do campo: Date, DateTime, Combobox e MultiSelect geram x-error com role=alert", async () => {
  for (const name of ["SgInputDate", "SgInputDateTime", "SgCombobox", "SgMultiSelect"]) {
    await withHarness(name, { required: true }, async (harness, input) => {
      await act(async () => input.focus());
      await act(async () => input.blur());
      input.dispatchEvent(new harness.window.FocusEvent("focusout", { bubbles: true }));
      await flushDom();
      assert.equal(attr(input, "aria-invalid"), "true", `${name}: aria-invalid`);
      assert.equal(attr(input, "aria-describedby"), "x-error");
      assert.equal(attr(harness.document.getElementById("x-error"), "role"), "alert");
      assert.match(harness.document.getElementById("x-error").textContent, /Required/i);
    });
  }
});

test("SgInputPassword: regra de senha ao sair do campo gera x-error (role=alert); lista de requisitos com id, ligada ao input, e resumo em role=status (P210)", async () => {
  await withHarness("SgInputPassword", {}, async (harness, input) => {
    await dispatchInput(input, "abc");
    input.dispatchEvent(new harness.window.FocusEvent("focusout", { bubbles: true }));
    await flushDom();
    assert.equal(attr(input, "aria-invalid"), "true");
    assert.equal(attr(input, "aria-describedby"), "x-requirements x-error", "describedby: lista de requisitos e erro (P210)");
    const error = harness.document.getElementById("x-error");
    assert.equal(attr(error, "role"), "alert");
    assert.ok(error.textContent.length > 0);
    const list = harness.document.querySelector("ul");
    assert.ok(list, "lista de requisitos nao atendidos aparece");
    assert.equal(list.id, "x-requirements", "lista de requisitos com id estavel (P210)");
    assert.equal(attr(list, "aria-live"), null, "a lista nao e live: o anuncio e o resumo do role=status");
    assert.ok(harness.document.querySelector('[role="status"][aria-live="polite"]'), "resumo em role=status (P210)");
    assert.ok(harness.document.querySelector('[role="meter"]'), "barra de forca com role=meter (P210)");
  });
});

test("SgInputPassword: botao mostrar/ocultar tem aria-label que troca (sem aria-pressed, de proposito: P210), na ordem de tab (grupo h, D15)", async () => {
  await withHarness("SgInputPassword", {}, async (harness, input) => {
    const button = harness.document.querySelector('button[aria-label="Show password"]');
    assert.ok(button, "botao com aria-label");
    assert.equal(attr(button, "type"), "button");
    assert.equal(attr(button, "tabindex"), null, "sem tabindex=-1: alcancavel por teclado (grupo h, D15)");
    assert.equal(attr(button, "aria-pressed"), null, "sem aria-pressed: o rotulo muda, e usar os dois inverteria duas vezes");
    assert.equal(input.type, "password");
    await dispatchMouse(button, "click");
    await flushDom();
    assert.equal(input.type, "text", "alterna o tipo");
    // O botao troca e o aria-label "Show password" some; o estado e dado so pelo label do botao.
    assert.equal(harness.document.querySelector('button[aria-label="Show password"]'), null);
    assert.ok(harness.document.querySelector("button"), "continua existindo um botao");
  });
});

// --- Combobox -----------------------------------------------------------------------------------------------------------

test("SgCombobox fechado: role=combobox, aria-haspopup=listbox, aria-expanded=false; sem aria-controls/activedescendant/autocomplete (P210.F3.T1 c)", async () => {
  await withHarness("SgCombobox", {}, async (harness, input) => {
    assert.equal(attr(input, "role"), "combobox");
    assert.equal(attr(input, "aria-haspopup"), "listbox");
    assert.equal(attr(input, "aria-expanded"), "false");
    for (const a of ["aria-controls", "aria-activedescendant", "aria-autocomplete"]) {
      assert.equal(attr(input, a), null, `${a} ausente`);
    }
    assert.equal(attr(input, "readonly"), "");
    assert.equal(harness.document.querySelector('[role="listbox"]'), null);
    const button = harness.document.querySelector('button[aria-label="Open list"]');
    assert.ok(button, "botao de abrir lista tem aria-label");
    assert.equal(attr(button, "tabindex"), null, "no Combobox o botao e focavel (diferente do MultiSelect)");
    assert.equal(attr(button, "aria-expanded"), "false", "botao com aria-expanded=false com a lista fechada (P243.F4.T7, D14)");
  });
});

test("SgCombobox aberto: listbox/option com id e aria-selected (P210.F3.T1 c); setas/Enter/Esc funcionam", async () => {
  const changes = [];
  await withHarness(
    "SgCombobox",
    { onValueChange: (v) => changes.push(v) },
    async (harness, input) => {
      await act(async () => input.focus());
      const event = await key(input, "ArrowDown");
      assert.equal(event.defaultPrevented, true, "seta abre a lista");
      assert.ok(harness.document.body.textContent.includes("Dois"), "lista aberta no body (portal)");
      assert.ok(harness.document.querySelector('[role="listbox"]'), "listbox presente");
      assert.equal(attr(input, "aria-expanded"), "true");
      assert.equal(attr(input, "aria-controls"), "x-listbox");
      assert.equal(attr(input, "aria-activedescendant"), "x-option-0");
      const optionNode = harness.document.getElementById("x-option-1");
      assert.equal(attr(optionNode, "role"), "option");
      assert.equal(attr(optionNode, "aria-selected"), "false");
      assert.equal(attr(optionNode, "aria-disabled"), null);

      await key(input, "ArrowDown");
      await key(input, "ArrowUp");
      await key(input, "Enter");
      assert.deepEqual(changes, [1], "primeira opcao selecionada (destaque inicial no indice 0)");
      assert.equal(input.value, "Um");
      assert.equal(harness.document.body.textContent.includes("Dois"), false, "Enter fecha a lista");

      await key(input, "ArrowDown");
      assert.ok(harness.document.body.textContent.includes("Dois"));
      await key(input, "Escape");
      assert.equal(harness.document.body.textContent.includes("Tres"), false, "Esc fecha a lista");
    }
  );
});

test("SgCombobox: Enter com a lista fechada abre (preventDefault); tecla de letra faz busca por prefixo e seleciona", async () => {
  const changes = [];
  await withHarness(
    "SgCombobox",
    { onValueChange: (v) => changes.push(v) },
    async (harness, input) => {
      await act(async () => input.focus());
      const event = await key(input, "Enter");
      assert.equal(event.defaultPrevented, true);
      assert.ok(harness.document.body.textContent.includes("Um"));
      await key(input, "Escape");
      await key(input, "t");
      assert.deepEqual(changes, [3], "typeahead 't' seleciona Tres");
      assert.equal(input.value, "Tres");
    }
  );
});

// --- MultiSelect ---------------------------------------------------------------------------------------------------------

test("SgMultiSelect fechado: role=combobox, aria-expanded=false, aria-haspopup=listbox; sem aria-controls/activedescendant (ausentes hoje)", async () => {
  await withHarness("SgMultiSelect", {}, async (harness, input) => {
    assert.equal(attr(input, "role"), "combobox");
    assert.equal(attr(input, "aria-expanded"), "false");
    assert.equal(attr(input, "aria-haspopup"), "listbox");
    assert.equal(attr(input, "aria-controls"), null, "ausente hoje (o Autocomplete do P210 tem)");
    assert.equal(attr(input, "aria-activedescendant"), null, "ausente hoje");
    assert.equal(attr(input, "aria-autocomplete"), null);
    assert.equal(attr(input, "readonly"), "");
    assert.equal(harness.document.querySelector('[role="listbox"]'), null);
    const button = harness.document.querySelector('button[aria-label="Open list"]');
    assert.equal(attr(button, "tabindex"), "-1");
    assert.equal(attr(button, "aria-expanded"), "false", "botao com aria-expanded=false com a lista fechada (P243.F4.T7, D14)");
  });
});

test("SgMultiSelect aberto (P210.F3.T1): listbox multiselectable, opcoes com id e aria-selected, aria-controls e activedescendant; listbox nomeado pelo rotulo (grupo h)", async () => {
  await withHarness("SgMultiSelect", {}, async (harness, input) => {
    await act(async () => input.focus());
    await key(input, "ArrowDown");
    assert.equal(attr(input, "aria-expanded"), "true");
    const listbox = harness.document.querySelector('[role="listbox"]');
    assert.ok(listbox);
    assert.ok(listbox.id, "listbox com id (P210.F3.T1)");
    assert.equal(attr(input, "aria-controls"), listbox.id, "aria-controls aponta para o listbox");
    assert.equal(attr(listbox, "aria-multiselectable"), "true");
    // P210.F3.T1 grupo h (decisao D9): o listbox e nomeado pelo rotulo do campo (aria-labelledby -> `${id}-label`).
    assert.equal(attr(listbox, "aria-labelledby"), "x-label");
    assert.equal(harness.document.getElementById("x-label")?.textContent, "Rotulo");
    assert.equal(attr(listbox, "aria-label"), null);
    const options = Array.from(harness.document.querySelectorAll('[role="option"]'));
    assert.equal(options.length, 3);
    assert.ok(options.every((o) => attr(o, "aria-selected") === "false"));
    assert.ok(options.every((o) => o.id !== ""), "opcoes com id (P210.F3.T1)");
    assert.equal(attr(input, "aria-activedescendant"), options[0].id, "primeira opcao ativa ao abrir");
    assert.ok(options.every((o) => attr(o, "aria-disabled") === null));
  });
});

test("SgMultiSelect: teclado (Enter/Espaco alternam a opcao ativa, Esc fecha) e aria-selected acompanha a selecao", async () => {
  const changes = [];
  await withHarness(
    "SgMultiSelect",
    { onChange: (v) => changes.push(v) },
    async (harness, input) => {
      await act(async () => input.focus());
      await key(input, "Enter");
      assert.equal(attr(input, "aria-expanded"), "true", "Enter abre");
      await key(input, "Enter");
      assert.deepEqual(changes, [["a"]], "Enter alterna a opcao ativa (a primeira)");
      await key(input, " ");
      assert.deepEqual(changes, [["a"], []], "Espaco alterna de volta");
      await key(input, "ArrowDown");
      await key(input, "Enter");
      assert.deepEqual(changes.at(-1), ["b"], "seta move o destaque; Enter alterna a segunda");
      assert.equal(attr(input, "aria-expanded"), "true", "lista continua aberta (multipla)");
      await key(input, "Escape");
      assert.equal(attr(input, "aria-expanded"), "false", "Esc fecha");
      assert.equal(harness.document.querySelector('[role="listbox"]'), null);
    }
  );
});

// --- Referencia: SgAutocomplete (P210) e demais herdeiros de texto ----------------------------------------------------

test("referencia SgAutocomplete (P210): combobox, aria-expanded=false, aria-autocomplete=list, sem aria-controls fechado", async () => {
  await withHarness("SgAutocomplete", {}, async (harness, input) => {
    assert.equal(attr(input, "role"), "combobox");
    assert.equal(attr(input, "aria-expanded"), "false");
    assert.equal(attr(input, "aria-autocomplete"), "list");
    assert.equal(attr(input, "aria-controls"), null);
    assert.equal(attr(input, "aria-activedescendant"), null);
    assert.equal(attr(input, "autocomplete"), "off");
  });
});

test("herdeiros de texto sem lista (CPF, CNPJ, CPFCNPJ, Email, Phone, PostalCode, TextSearch): sem atributos de combobox", async () => {
  for (const name of ["SgInputCPF", "SgInputCNPJ", "SgInputCPFCNPJ", "SgInputEmail", "SgInputPhone", "SgInputPostalCode", "SgInputTextSearch"]) {
    await withHarness(name, {}, async (_h, input) => {
      for (const a of ["role", "aria-expanded", "aria-controls", "aria-activedescendant", "aria-haspopup", "aria-autocomplete"]) {
        assert.equal(attr(input, a), null, `${name}: ${a} ausente (esperado)`);
      }
    });
  }
});

test("inputmode: CPF/Phone/PostalCode=numeric, CNPJ/CPFCNPJ=text, Email=email; TextSearch sem inputmode", async () => {
  const expected = {
    SgInputCPF: "numeric",
    SgInputCNPJ: "text",
    SgInputCPFCNPJ: "text",
    SgInputEmail: "email",
    SgInputPhone: "numeric",
    SgInputPostalCode: "numeric",
    SgInputTextSearch: null
  };
  for (const [name, mode] of Object.entries(expected)) {
    await withHarness(name, {}, async (_h, input) => {
      assert.equal(attr(input, "inputmode"), mode, `${name}: inputmode`);
    });
  }
});
