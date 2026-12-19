import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

// P243.F2.T8 - value externo (form.setValue) com o campo focado. O guard `isFocusedRef` do commit 69dd5a5
// existe para o eco do proprio onChange (o pai devolve o que o usuario digitou) nao sobrescrever o texto; ele
// nao pode engolir um valor que veio de fora. Cenario de referencia: vetor g-campo-focado-setvalue.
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
const { useForm } = require("react-hook-form");

const base = { id: "campo", label: "Campo", source: () => [], minLengthForSearch: 1, delay: 0, cacheEnabled: false };

async function withForm(run) {
  const harness = setupDomHarness();
  try {
    const handle = {};
    function Form() {
      const form = useForm({ defaultValues: { f: "Alfa" } });
      handle.form = form;
      return React.createElement(SgAutocomplete, { ...base, name: "f", control: form.control });
    }
    await harness.render(React.createElement(Form));
    await flushDom();
    const input = () => harness.document.querySelector("input#campo");
    await run({ harness, handle, input });
  } finally {
    harness.restore();
  }
}

async function setValue(handle, v) {
  await act(async () => { handle.form.setValue("f", v); });
  await flushDom();
}

test("setValue com o campo focado atualiza o texto e o form fica coerente", async () => {
  await withForm(async ({ handle, input }) => {
    await dispatchFocus(input());
    await flushDom();
    await setValue(handle, "Gama");
    assert.equal(input().value, "Gama");
    assert.equal(handle.form.getValues("f"), "Gama");
  });
});

test("setValue focado e depois blur: texto e form seguem 'Gama' (igual ao Flutter)", async () => {
  await withForm(async ({ handle, input }) => {
    await dispatchFocus(input());
    await flushDom();
    await setValue(handle, "Gama");
    await dispatchBlur(input());
    await flushDom();
    assert.equal(input().value, "Gama");
    assert.equal(handle.form.getValues("f"), "Gama");
  });
});

test("setValue sem foco continua funcionando (controle)", async () => {
  await withForm(async ({ handle, input }) => {
    await setValue(handle, "Gama");
    assert.equal(input().value, "Gama");
    assert.equal(handle.form.getValues("f"), "Gama");
  });
});

test("setValue igual ao texto atual, focado: nada muda e onChange nao dispara", async () => {
  const harness = setupDomHarness();
  try {
    const seen = [];
    const handle = {};
    function Parent() {
      const [v, setV] = React.useState("Alfa");
      handle.setV = setV;
      return React.createElement(SgAutocomplete, { ...base, value: v, onChange: (n) => seen.push(n) });
    }
    await harness.render(React.createElement(Parent));
    await flushDom();
    const input = harness.document.querySelector("input#campo");
    await dispatchFocus(input);
    await flushDom();
    await act(async () => { handle.setV("Alfa"); });
    await flushDom();
    assert.equal(harness.document.querySelector("input#campo").value, "Alfa");
    assert.deepEqual(seen, []);
  } finally {
    harness.restore();
  }
});

test("digitar focado com pai controlado nao e sobrescrito pelo eco (inclusive eco atrasado)", async () => {
  for (const lag of [false, true]) {
    const harness = setupDomHarness();
    try {
      function Parent() {
        const [v, setV] = React.useState("");
        const prev = React.useRef("");
        const shown = lag ? prev.current : v;
        return React.createElement(SgAutocomplete, {
          ...base,
          allowCustomValue: true,
          value: shown,
          onChange: (next) => { prev.current = v; setV(next); },
        });
      }
      await harness.render(React.createElement(Parent));
      await flushDom();
      const input = () => harness.document.querySelector("input#campo");
      await dispatchFocus(input());
      await flushDom();
      for (const t of ["a", "ab", "abc"]) {
        await dispatchInput(input(), t);
        await flushDom();
        assert.equal(input().value, t, `lag=${lag}: apos digitar '${t}'`);
      }
    } finally {
      harness.restore();
    }
  }
});

test("setValue focado depois de digitar vence o texto digitado (valor externo)", async () => {
  await withForm(async ({ handle, input }) => {
    await dispatchFocus(input());
    await flushDom();
    await dispatchInput(input(), "Alfx");
    await flushDom();
    await setValue(handle, "Gama");
    assert.equal(input().value, "Gama");
    await dispatchBlur(input());
    await flushDom();
    assert.equal(input().value, "Gama");
    assert.equal(handle.form.getValues("f"), "Gama");
  });
});

// ---- Ajuste P243.F2.T8 (revisor): registro de eco estreito ----
const ITEMS = [{ id: 1, label: "Argentina" }, { id: 2, label: "Brasil" }];
const options = (h) => Array.from(h.document.querySelectorAll('[role="option"]'));

// Borda residual do eco (ja era assim antes desta tarefa): se o usuario digita "a", "ab", "a" e o pai devolve
// os ecos atrasados, o "ab" tardio nao esta mais registrado e vira valor externo.
test("setValue focado, depois de blur e novo foco, e aplicado (nao e tratado como eco)", async () => {
  const harness = setupDomHarness();
  try {
    const handle = {};
    function Parent() {
      const [v, setV] = React.useState("");
      handle.setV = setV;
      return React.createElement(SgAutocomplete, { ...base, allowCustomValue: true, value: v, onChange: setV });
    }
    await harness.render(React.createElement(Parent));
    await flushDom();
    const input = () => harness.document.querySelector("input#campo");
    await dispatchFocus(input());
    await flushDom();
    await dispatchInput(input(), "x");
    await flushDom();
    await dispatchBlur(input());
    await flushDom();
    await dispatchFocus(input());
    await flushDom();
    await dispatchInput(input(), "xy");
    await flushDom();
    assert.equal(input().value, "xy");
    await act(async () => { handle.setV("x"); });
    await flushDom();
    assert.equal(input().value, "x");
  } finally {
    harness.restore();
  }
});

test("D9 (caracterizacao): pai que normaliza (caixa alta) com o campo focado tem o valor normalizado aplicado", async () => {
  const harness = setupDomHarness();
  try {
    function Parent() {
      const [v, setV] = React.useState("");
      return React.createElement(SgAutocomplete, { ...base, allowCustomValue: true, value: v, onChange: (n) => setV(n.toUpperCase()) });
    }
    await harness.render(React.createElement(Parent));
    await flushDom();
    const input = () => harness.document.querySelector("input#campo");
    await dispatchFocus(input());
    await flushDom();
    await dispatchInput(input(), "ab");
    await flushDom();
    // O valor "AB" nunca foi emitido pelo componente: vem de fora e e aplicado (decisao D9).
    assert.equal(input().value, "AB");
  } finally {
    harness.restore();
  }
});

test("selecao de item e clearOnSelect seguem coerentes (sem regressao)", async () => {
  for (const clearOnSelect of [false, true]) {
    const harness = setupDomHarness();
    try {
      const seen = [];
      function Parent() {
        const [v, setV] = React.useState("");
        return React.createElement(SgAutocomplete, {
          ...base, id: "campo", source: () => ITEMS, value: v, clearOnSelect,
          onChange: (n) => { seen.push(n); setV(n); },
        });
      }
      await harness.render(React.createElement(Parent));
      await flushDom();
      const input = () => harness.document.querySelector("input#campo");
      await dispatchFocus(input());
      await dispatchInput(input(), "B");
      await flushDom();
      await flushDom();
      const opt = options(harness).find((o) => /Brasil/.test(o.textContent));
      assert.ok(opt, "opcao Brasil");
      await act(async () => { opt.dispatchEvent(new harness.window.MouseEvent("click", { bubbles: true })); });
      await flushDom();
      assert.equal(input().value, clearOnSelect ? "" : "Brasil", `clearOnSelect=${clearOnSelect}`);
      assert.equal(seen[seen.length - 1], clearOnSelect ? "" : "Brasil");
      if (!clearOnSelect) {
        await dispatchBlur(input());
        await flushDom();
        assert.equal(input().value, "Brasil");
      }
      // Nota: com clearOnSelect (sem allowCustomValue) o blur restaura lastSelected; e comportamento anterior
      // a esta tarefa (identico em 1323f2a), fora do escopo da F2.T8.
    } finally {
      harness.restore();
    }
  }
});

// Guardiao da consumicao do eco: depois de devolvido e consumido, um valor igual vindo de fora e externo.
test("eco consumido: setValue focado com valor emitido antes e ja devolvido e aplicado", async () => {
  const harness = setupDomHarness();
  try {
    const handle = {};
    function Parent() {
      const [v, setV] = React.useState("");
      handle.setV = setV;
      return React.createElement(SgAutocomplete, { ...base, allowCustomValue: true, value: v, onChange: setV });
    }
    await harness.render(React.createElement(Parent));
    await flushDom();
    const input = () => harness.document.querySelector("input#campo");
    await dispatchFocus(input());
    await flushDom();
    await dispatchInput(input(), "a");
    await flushDom();
    await dispatchInput(input(), "ab");
    await flushDom();
    await act(async () => { handle.setV("a"); });
    await flushDom();
    assert.equal(input().value, "a");
  } finally {
    harness.restore();
  }
});

// Guardiao do zerar no focus: pai que nao devolve o eco; emissoes pendentes de antes do blur nao valem depois.
test("emissao pendente antes do blur nao mascara setValue focado depois do novo foco", async () => {
  const harness = setupDomHarness();
  try {
    const handle = {};
    function Parent() {
      const [v, setV] = React.useState("");
      handle.setV = setV;
      return React.createElement(SgAutocomplete, { ...base, allowCustomValue: true, value: v, onChange: () => {} });
    }
    await harness.render(React.createElement(Parent));
    await flushDom();
    const input = () => harness.document.querySelector("input#campo");
    await dispatchFocus(input());
    await flushDom();
    await dispatchInput(input(), "ab");
    await flushDom();
    await dispatchInput(input(), "abc");
    await flushDom();
    await dispatchBlur(input());
    await flushDom();
    await dispatchFocus(input());
    await flushDom();
    await act(async () => { handle.setV("ab"); });
    await flushDom();
    assert.equal(input().value, "ab");
  } finally {
    harness.restore();
  }
});
