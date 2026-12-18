import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchMouse, dispatchKeyboard, dispatchInput } from "./dom-harness.mjs";

// P210.F2.T1 - SgAutocomplete como combobox com listbox (WAI-ARIA 1.2):
// input role=combobox com aria-expanded/aria-controls/aria-autocomplete/aria-activedescendant,
// popup role=listbox com id estavel, sugestoes role=option com id, aria-selected e aria-disabled,
// carregando e vazio numa regiao aria-live="polite".
const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") {
    return { extend() { return { configure() { return this; } }; } };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { SgAutocomplete } = require("../dist/sandbox.cjs");
Module._load = originalLoad;

const ITEMS = [
  { id: 1, label: "Argentina", group: "Sul" },
  { id: 2, label: "Brasil", group: "Sul" },
  { id: 3, label: "Chile", group: "Sul", enabled: false },
  { id: 4, label: "Dinamarca", group: "Norte" }
];

function Auto(props = {}) {
  const [value, setValue] = React.useState("");
  return React.createElement(SgAutocomplete, {
    id: "pais",
    label: "Pais",
    value,
    onChange: setValue,
    source: () => ITEMS,
    minLengthForSearch: 1,
    delay: 0,
    cacheEnabled: false,
    showDropDownButton: true,
    loadingText: "Buscando...",
    placeholderEmpty: "Nada encontrado",
    ...props
  });
}

function getInput(harness) {
  const input = harness.document.querySelector("input#pais");
  assert.ok(input, "input renderizado");
  return input;
}

function getDropdownButton(harness) {
  const wrapper = getInput(harness).closest("div.relative");
  const buttons = wrapper.querySelectorAll("button");
  return buttons[buttons.length - 1];
}

async function openByButton(harness) {
  const button = getDropdownButton(harness);
  await dispatchMouse(button, "mousedown");
  await dispatchMouse(button, "click");
  await flushDom();
  await flushDom();
}

async function key(input, k, init = {}) {
  const event = await dispatchKeyboard(input, "keydown", { key: k, ...init });
  await flushDom();
  return event;
}

function options(harness) {
  return Array.from(harness.document.querySelectorAll('[role="option"]'));
}

function liveText(harness) {
  return Array.from(harness.document.querySelectorAll('[aria-live="polite"]'))
    .map((node) => node.textContent ?? "")
    .join("|");
}

function assertActive(harness, input, index) {
  const expectedId = `pais-option-${index}`;
  assert.equal(input.getAttribute("aria-activedescendant"), expectedId, "aria-activedescendant aponta para a opcao ativa");
  const node = harness.document.getElementById(expectedId);
  assert.ok(node, "a opcao ativa existe no DOM");
  assert.equal(node.getAttribute("role"), "option");
  assert.equal(node.getAttribute("aria-selected"), "true", "opcao ativa com aria-selected=true");
  const others = options(harness).filter((opt) => opt !== node);
  assert.ok(others.every((opt) => opt.getAttribute("aria-selected") === "false"), "demais opcoes com aria-selected=false");
}

test("fechado: input e combobox com aria-expanded=false, aria-autocomplete=list e sem aria-controls/activedescendant", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto));
    await flushDom();
    const input = getInput(harness);
    assert.equal(input.getAttribute("role"), "combobox");
    assert.equal(input.getAttribute("aria-expanded"), "false");
    assert.equal(input.getAttribute("aria-autocomplete"), "list");
    assert.equal(input.getAttribute("aria-controls"), null, "fechado, sem apontar para popup que nao existe");
    assert.equal(input.getAttribute("aria-activedescendant"), null);
    assert.equal(harness.document.querySelector('[role="listbox"]'), null);
  } finally {
    harness.restore();
  }
});

test("aberto: listbox com id estavel no DOM (portal), opcoes com role, id, aria-selected e aria-disabled", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto));
    await flushDom();
    const input = getInput(harness);
    await openByButton(harness);

    assert.equal(input.getAttribute("aria-expanded"), "true");
    assert.equal(input.getAttribute("aria-controls"), "pais-listbox");
    const listbox = harness.document.getElementById("pais-listbox");
    assert.ok(listbox, "aria-controls aponta para um id que existe no DOM");
    assert.equal(listbox.getAttribute("role"), "listbox");

    const opts = options(harness);
    assert.deepEqual(opts.map((o) => o.id), ["pais-option-0", "pais-option-1", "pais-option-2", "pais-option-3"]);
    assert.ok(opts.every((o) => listbox.contains(o)), "opcoes dentro do listbox");
    assert.ok(opts.every((o) => o.getAttribute("aria-selected") === "false"), "nenhuma ativa ao abrir sem selecao");
    assert.equal(opts[2].getAttribute("aria-disabled"), "true", "item desabilitado com aria-disabled");
    assert.ok([0, 1, 3].every((i) => opts[i].getAttribute("aria-disabled") === null), "itens habilitados sem aria-disabled");
    assert.equal(input.getAttribute("aria-activedescendant"), null, "sem opcao ativa, sem activedescendant");
  } finally {
    harness.restore();
  }
});

test("setas mudam o aria-activedescendant; Enter seleciona e fecha", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto));
    await flushDom();
    const input = getInput(harness);
    await act(async () => input.focus());
    await openByButton(harness);

    await key(input, "ArrowDown");
    assertActive(harness, input, 0);
    await key(input, "ArrowDown");
    assertActive(harness, input, 1);
    await key(input, "ArrowUp");
    assertActive(harness, input, 0);
    await key(input, "ArrowDown");
    assertActive(harness, input, 1);

    await key(input, "Enter");
    assert.equal(input.value, "Brasil", "Enter seleciona a opcao ativa");
    assert.equal(input.getAttribute("aria-expanded"), "false");
    assert.equal(input.getAttribute("aria-controls"), null);
    assert.equal(input.getAttribute("aria-activedescendant"), null);
    assert.equal(harness.document.getElementById("pais-listbox"), null);
  } finally {
    harness.restore();
  }
});

test("Esc fecha o listbox e limpa aria-expanded e aria-activedescendant", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto));
    await flushDom();
    const input = getInput(harness);
    await act(async () => input.focus());
    await openByButton(harness);
    await key(input, "ArrowDown");
    assertActive(harness, input, 0);

    await key(input, "Escape");
    assert.equal(input.getAttribute("aria-expanded"), "false");
    assert.equal(input.getAttribute("aria-activedescendant"), null);
    assert.equal(input.getAttribute("aria-controls"), null);
    assert.equal(harness.document.querySelector('[role="listbox"]'), null);
  } finally {
    harness.restore();
  }
});

// APG (Editable Combobox With List Autocomplete): Home/End e setas esquerda/direita levam o foco visual de volta ao texto
// e movem o cursor (comportamento nativo, sem preventDefault); o destaque sai.
for (const homeOrEnd of ["Home", "End", "ArrowLeft", "ArrowRight"]) {
  test(`${homeOrEnd} com opcao destacada: cursor do texto (sem preventDefault), destaque sai e a lista continua aberta`, async () => {
    const harness = setupDomHarness();
    try {
      await harness.render(React.createElement(Auto));
      await flushDom();
      const input = getInput(harness);
      await act(async () => input.focus());
      await openByButton(harness);
      await key(input, "ArrowDown");
      await key(input, "ArrowDown");
      assertActive(harness, input, 1);

      const event = await key(input, homeOrEnd);
      assert.equal(event.defaultPrevented, false, `${homeOrEnd} continua movendo o cursor do texto`);
      assert.equal(input.getAttribute("aria-activedescendant"), null, "destaque sai");
      assert.ok(options(harness).every((o) => o.getAttribute("aria-selected") === "false"));
      assert.equal(input.getAttribute("aria-expanded"), "true");

      await key(input, "ArrowDown");
      assertActive(harness, input, 0);
    } finally {
      harness.restore();
    }
  });
}

test("Seta para baixo com a lista fechada abre e destaca a primeira opcao habilitada", async () => {
  const harness = setupDomHarness();
  const items = [{ id: 0, label: "Andorra", enabled: false }, ...ITEMS];
  try {
    await harness.render(React.createElement(Auto, { source: () => items, minLengthForSearch: 0 }));
    await flushDom();
    const input = getInput(harness);
    await act(async () => input.focus());
    assert.equal(input.getAttribute("aria-expanded"), "false");

    const event = await key(input, "ArrowDown");
    await flushDom();
    assert.equal(event.defaultPrevented, true);
    assert.equal(input.getAttribute("aria-expanded"), "true");
    assert.equal(input.getAttribute("aria-controls"), "pais-listbox");
    assertActive(harness, input, 1);
  } finally {
    harness.restore();
  }
});

test("Seta para cima com a lista fechada abre e destaca a ultima opcao habilitada", async () => {
  const harness = setupDomHarness();
  const items = [...ITEMS, { id: 9, label: "Zambia", enabled: false }];
  try {
    await harness.render(React.createElement(Auto, { source: () => items, minLengthForSearch: 0 }));
    await flushDom();
    const input = getInput(harness);
    await act(async () => input.focus());

    const event = await key(input, "ArrowUp");
    await flushDom();
    assert.equal(event.defaultPrevented, true);
    assert.equal(input.getAttribute("aria-expanded"), "true");
    assertActive(harness, input, 3);
  } finally {
    harness.restore();
  }
});

test("Seta para baixo com a lista fechada e fonte assincrona destaca a primeira opcao quando os itens chegam", async () => {
  const harness = setupDomHarness();
  let resolve;
  const pending = new Promise((r) => {
    resolve = r;
  });
  try {
    await harness.render(React.createElement(Auto, { source: () => pending, minLengthForSearch: 0 }));
    await flushDom();
    const input = getInput(harness);
    await act(async () => input.focus());
    await key(input, "ArrowDown");
    assert.equal(input.getAttribute("aria-expanded"), "true");
    assert.equal(input.getAttribute("aria-activedescendant"), null, "carregando, sem opcao ainda");
    await act(async () => {
      resolve(ITEMS);
      await pending;
    });
    await flushDom();
    assertActive(harness, input, 0);
  } finally {
    harness.restore();
  }
});

test("Alt+Seta para baixo com a lista fechada abre sem destacar opcao", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto, { minLengthForSearch: 0 }));
    await flushDom();
    const input = getInput(harness);
    await act(async () => input.focus());

    await key(input, "ArrowDown", { altKey: true });
    await flushDom();
    assert.equal(input.getAttribute("aria-expanded"), "true");
    assert.equal(input.getAttribute("aria-controls"), "pais-listbox");
    assert.equal(options(harness).length, 4);
    assert.equal(input.getAttribute("aria-activedescendant"), null);
  } finally {
    harness.restore();
  }
});

test("item desabilitado: as setas o pulam, mantem aria-disabled, clique e Enter nao selecionam e a lista continua aberta", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto));
    await flushDom();
    const input = getInput(harness);
    await act(async () => input.focus());
    await openByButton(harness);
    const disabled = harness.document.getElementById("pais-option-2");
    assert.equal(disabled.getAttribute("aria-disabled"), "true");
    await key(input, "ArrowDown");
    assertActive(harness, input, 0);
    await key(input, "ArrowDown");
    assertActive(harness, input, 1);
    await key(input, "ArrowDown");
    assertActive(harness, input, 3); // pulou o 2 (desabilitado)
    await key(input, "ArrowUp");
    assertActive(harness, input, 1); // pulou o 2 na volta
    assert.equal(harness.document.getElementById("pais-option-2").getAttribute("aria-disabled"), "true");
    assert.equal(harness.document.getElementById("pais-option-2").getAttribute("aria-selected"), "false", "desabilitada nunca fica ativa");

    await dispatchMouse(harness.document.getElementById("pais-option-2"), "mousedown");
    await dispatchMouse(harness.document.getElementById("pais-option-2"), "click");
    await flushDom();
    assert.equal(input.value, "", "clique no item desabilitado nao seleciona");
    assert.equal(input.getAttribute("aria-expanded"), "true");
    assert.notEqual(input.getAttribute("aria-activedescendant"), "pais-option-2");
  } finally {
    harness.restore();
  }
});

test("carregando e vazio sao anunciados numa regiao aria-live=polite, fora das opcoes do listbox", async () => {
  const harness = setupDomHarness();
  let resolve;
  const pending = new Promise((r) => {
    resolve = r;
  });
  try {
    await harness.render(React.createElement(Auto, { source: () => pending }));
    await flushDom();
    const input = getInput(harness);
    assert.doesNotMatch(liveText(harness), /Buscando|Nada encontrado/, "fechado, regiao sem texto");

    await openByButton(harness);
    assert.equal(input.getAttribute("aria-expanded"), "true");
    assert.match(liveText(harness), /Buscando\.\.\./, "carregando anunciado");
    const listbox = harness.document.getElementById("pais-listbox");
    assert.ok(listbox, "listbox existe enquanto carrega (aria-controls valido)");
    assert.equal(listbox.children.length, 0, "texto de status nao fica dentro do listbox");

    await act(async () => {
      resolve([]);
      await pending;
    });
    await flushDom();
    assert.match(liveText(harness), /Nada encontrado/, "vazio anunciado");
    assert.doesNotMatch(liveText(harness), /Buscando/);
    assert.equal(options(harness).length, 0);
  } finally {
    harness.restore();
  }
});

test("agrupado: opcoes continuam com role=option e ids pelo indice plano, dentro de role=group", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto, { grouped: true }));
    await flushDom();
    await openByButton(harness);
    const listbox = harness.document.getElementById("pais-listbox");
    const groups = Array.from(listbox.querySelectorAll('[role="group"]'));
    assert.equal(groups.length, 2);
    assert.deepEqual(options(harness).map((o) => o.id), ["pais-option-0", "pais-option-1", "pais-option-2", "pais-option-3"]);
    for (const group of groups) {
      const labelId = group.getAttribute("aria-labelledby");
      assert.ok(labelId && harness.document.getElementById(labelId), "grupo rotulado pelo cabecalho");
    }
  } finally {
    harness.restore();
  }
});

test("combobox convive com o erro da F2.T0: aria-invalid e aria-describedby combinados, sem duplicar", async () => {
  const harness = setupDomHarness();
  try {
    await harness.render(
      React.createElement(Auto, { error: "Escolha um pais", inputProps: { "aria-describedby": "dica-pais" } })
    );
    await flushDom();
    const input = getInput(harness);
    await openByButton(harness);
    assert.equal(input.getAttribute("role"), "combobox");
    assert.equal(input.getAttribute("aria-expanded"), "true");
    assert.equal(input.getAttribute("aria-invalid"), "true");
    assert.deepEqual((input.getAttribute("aria-describedby") ?? "").split(/\s+/), ["dica-pais", "pais-error"]);
    assert.equal(harness.document.getElementById("pais-error").getAttribute("role"), "alert");
  } finally {
    harness.restore();
  }
});

// --- Correcoes da revisao (P210.F2.T1) ---

test("listbox tem nome acessivel: aria-labelledby aponta para o rotulo visivel (float e top)", async () => {
  for (const labelPosition of ["float", "top", "left"]) {
    const harness = setupDomHarness();
    try {
      await harness.render(React.createElement(Auto, { labelPosition }));
      await flushDom();
      await openByButton(harness);
      const listbox = harness.document.getElementById("pais-listbox");
      assert.equal(listbox.getAttribute("aria-labelledby"), "pais-label", `${labelPosition}: listbox rotulado`);
      const label = harness.document.getElementById("pais-label");
      assert.ok(label, `${labelPosition}: o id existe no DOM`);
      assert.equal(label.tagName, "LABEL");
      assert.equal(label.getAttribute("for"), "pais", "e o mesmo rotulo do input");
      assert.match(label.textContent ?? "", /Pais/);
    } finally {
      harness.restore();
    }
  }
});

test("listbox sem rotulo visivel: usa o aria-label do input (ou o placeholder) e respeita o aria-labelledby do consumidor", async () => {
  let harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto, { label: undefined, inputProps: { "aria-label": "Escolha o pais" } }));
    await flushDom();
    await openByButton(harness);
    const listbox = harness.document.getElementById("pais-listbox");
    assert.equal(listbox.getAttribute("aria-label"), "Escolha o pais");
    assert.equal(listbox.getAttribute("aria-labelledby"), null);
  } finally {
    harness.restore();
  }

  harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto, { label: undefined, placeholder: "Digite o pais" }));
    await flushDom();
    await openByButton(harness);
    const listbox = harness.document.getElementById("pais-listbox");
    assert.equal(listbox.getAttribute("aria-label"), "Digite o pais");
  } finally {
    harness.restore();
  }

  harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto, { inputProps: { "aria-labelledby": "titulo-externo" } }));
    await flushDom();
    await openByButton(harness);
    const listbox = harness.document.getElementById("pais-listbox");
    assert.equal(listbox.getAttribute("aria-labelledby"), "titulo-externo");
    assert.equal(listbox.getAttribute("aria-label"), null);
  } finally {
    harness.restore();
  }
});

function countingSource(items = ITEMS) {
  const calls = [];
  const source = (query) => {
    calls.push(query);
    return items;
  };
  return { calls, source };
}

test("minLengthForSearch: seta com texto abaixo do minimo nao abre nem chama a fonte", async () => {
  const harness = setupDomHarness();
  const { calls, source } = countingSource();
  try {
    await harness.render(React.createElement(Auto, { source, minLengthForSearch: 3 }));
    await flushDom();
    const input = getInput(harness);
    await dispatchInput(input, "ab");
    await flushDom();
    assert.equal(input.getAttribute("aria-expanded"), "false");
    for (const init of [{ key: "ArrowDown" }, { key: "ArrowUp" }, { key: "ArrowDown", altKey: true }]) {
      const event = await key(input, init.key, init);
      await flushDom();
      assert.equal(event.defaultPrevented, false, `${init.key}${init.altKey ? "+Alt" : ""}: comportamento nativo, como antes`);
      assert.equal(input.getAttribute("aria-expanded"), "false");
    }
    assert.deepEqual(calls, [], "a fonte nao recebe 'ab' com minimo 3");
    assert.equal(harness.document.querySelector('[role="listbox"]'), null);
  } finally {
    harness.restore();
  }
});

test("minLengthForSearch: seta com o campo vazio e minimo > 0 nao abre nem chama source('')", async () => {
  const harness = setupDomHarness();
  const { calls, source } = countingSource();
  try {
    // minLengthForSearch padrao (2)
    await harness.render(React.createElement(Auto, { source, minLengthForSearch: undefined }));
    await flushDom();
    const input = getInput(harness);
    await act(async () => input.focus());
    await key(input, "ArrowDown");
    await key(input, "ArrowUp");
    await flushDom();
    assert.equal(input.getAttribute("aria-expanded"), "false");
    assert.deepEqual(calls, [], "source('') nao e chamado");
  } finally {
    harness.restore();
  }
});

test("minLengthForSearch: seta com o texto no minimo abre, busca pelo texto e destaca", async () => {
  const harness = setupDomHarness();
  const { calls, source } = countingSource();
  try {
    await harness.render(React.createElement(Auto, { source, minLengthForSearch: 3 }));
    await flushDom();
    const input = getInput(harness);
    await dispatchInput(input, "bra");
    await flushDom();
    await flushDom();
    await key(input, "Escape");
    assert.equal(input.getAttribute("aria-expanded"), "false");
    calls.length = 0;

    const event = await key(input, "ArrowDown");
    await flushDom();
    assert.equal(event.defaultPrevented, true);
    assert.equal(input.getAttribute("aria-expanded"), "true");
    assert.deepEqual(calls, ["bra"], "busca pelo texto digitado");
    assertActive(harness, input, 0);
  } finally {
    harness.restore();
  }
});

test("minLengthForSearch com openOnFocus: a seta tambem respeita o minimo (openOnFocus nao libera a busca pela seta)", async () => {
  const harness = setupDomHarness();
  const { calls, source } = countingSource();
  try {
    await harness.render(React.createElement(Auto, { source, minLengthForSearch: 2, openOnFocus: true }));
    await flushDom();
    const input = getInput(harness);
    await act(async () => input.focus());
    await flushDom();
    calls.length = 0;
    if (input.getAttribute("aria-expanded") === "true") await key(input, "Escape");
    await key(input, "ArrowDown");
    await flushDom();
    assert.equal(input.getAttribute("aria-expanded"), "false");
    assert.deepEqual(calls, [], "source('') nao e chamado pela seta");
  } finally {
    harness.restore();
  }
});

test("agrupado: seta para cima com a lista fechada destaca a ultima opcao exibida, nao a ultima de items", async () => {
  // [A(g1), B(g2), C(g1)] aparece na tela como g1: A, C / g2: B -> a ultima exibida e B (indice 1).
  const items = [
    { id: "a", label: "A", group: "g1" },
    { id: "b", label: "B", group: "g2" },
    { id: "c", label: "C", group: "g1" }
  ];
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto, { source: () => items, grouped: true, minLengthForSearch: 0 }));
    await flushDom();
    const input = getInput(harness);
    await act(async () => input.focus());
    await key(input, "ArrowUp");
    await flushDom();
    const shown = options(harness).map((o) => o.textContent);
    assert.deepEqual(shown, ["A", "C", "B"], "ordem exibida");
    assertActive(harness, input, 1);
  } finally {
    harness.restore();
  }
});

test("agrupado: seta para baixo com a lista fechada destaca a primeira opcao habilitada exibida", async () => {
  // [X(g1, desabilitado), B(g2), C(g1)] aparece como g1: X, C / g2: B -> a primeira habilitada exibida e C (indice 2).
  const items = [
    { id: "x", label: "X", group: "g1", enabled: false },
    { id: "b", label: "B", group: "g2" },
    { id: "c", label: "C", group: "g1" }
  ];
  const harness = setupDomHarness();
  try {
    await harness.render(React.createElement(Auto, { source: () => items, grouped: true, minLengthForSearch: 0 }));
    await flushDom();
    const input = getInput(harness);
    await act(async () => input.focus());
    await key(input, "ArrowDown");
    await flushDom();
    assertActive(harness, input, 2);
  } finally {
    harness.restore();
  }
});
