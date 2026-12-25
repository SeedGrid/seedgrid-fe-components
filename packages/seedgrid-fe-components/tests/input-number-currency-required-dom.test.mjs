import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { setupDomHarness, flushDom, dispatchKeyboard, dispatchFocus, dispatchBlur } from "./dom-harness.mjs";

// P243.F4.T28 (D20): `required` em SgInputNumber e SgInputCurrency com a mesma regra dos campos de texto (F4.T22):
// asterisco no rotulo, aria-required="true", mensagem ao sair do campo (onExit) vazio, erro some ao digitar,
// sem atributo `required` nativo. Vazio = null (so existe com emptyValueIsNull); o 0 e valor valido.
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
const { useForm } = require("react-hook-form");
Module._load = originalLoad;

const h = React.createElement;
const fields = [
  ["SgInputNumber", { decimals: 2 }],
  ["SgInputCurrency", { currency: "BRL", locale: "pt-BR", showCurrencySymbol: false }]
];

async function key(el, k) {
  await dispatchFocus(el);
  el._valueTracker?.setValue?.(el.value);
  await dispatchKeyboard(el, "keydown", { key: k });
  await flushDom();
}

async function mount(name, extra, props, fn, locale) {
  const harness = setupDomHarness();
  try {
    const field = h(S[name], { id: "x", label: "Campo", ...extra, ...props });
    await harness.render(h(S.SgComponentsI18nProvider, { locale: locale ?? "pt-BR" }, field));
    await flushDom();
    const el = harness.document.querySelector("input#x");
    assert.ok(el, `${name}: campo renderizado`);
    await fn(harness, el);
  } finally {
    harness.restore();
  }
}

const errorOf = (harness) => harness.document.querySelector("#x-error")?.textContent ?? null;
const leave = async (el) => { await dispatchFocus(el); await dispatchBlur(el); await flushDom(); };

for (const [name, extra] of fields) {
  test(`${name}: required => asterisco, aria-required="true", sem required nativo`, async () => {
    await mount(name, extra, { required: true }, async (harness, el) => {
      assert.equal(el.getAttribute("aria-required"), "true");
      assert.equal(el.hasAttribute("required"), false);
      assert.ok(harness.document.body.textContent.includes("*"), "asterisco no rotulo");
    });
  });

  test(`${name}: required vence o aria-required do consumidor`, async () => {
    await mount(name, extra, { required: true, inputProps: { "aria-required": "false" } }, async (_h, el) => {
      assert.equal(el.getAttribute("aria-required"), "true");
    });
  });

  test(`${name}: sem required nada muda e o aria-required do consumidor e preservado`, async () => {
    await mount(name, extra, { emptyValueIsNull: true }, async (harness, el) => {
      assert.equal(el.hasAttribute("aria-required"), false);
      assert.equal(el.hasAttribute("required"), false);
      assert.equal(harness.document.body.textContent.includes("*"), false);
      await leave(el);
      assert.equal(errorOf(harness), null, "sem required, vazio nao e erro");
    });
    await mount(name, extra, { required: false, inputProps: { "aria-required": "true" } }, async (_h, el) => {
      assert.equal(el.getAttribute("aria-required"), "true");
    });
  });

  test(`${name}: vazio ao sair (onExit) mostra a mensagem; onValidation e aria-invalid acompanham`, async () => {
    const seen = [];
    await mount(name, extra, { required: true, emptyValueIsNull: true, onValidation: (m) => seen.push(m) }, async (harness, el) => {
      assert.equal(errorOf(harness), null, "sem erro antes de sair do campo");
      await leave(el);
      assert.equal(errorOf(harness), "Campo obrigatório.");
      assert.equal(el.getAttribute("aria-invalid"), "true");
      assert.deepEqual(seen, ["Campo obrigatório."]);
    });
  });

  test(`${name}: requiredMessage customizada`, async () => {
    await mount(name, extra, { required: true, emptyValueIsNull: true, requiredMessage: "Informe o valor" }, async (harness, el) => {
      await leave(el);
      assert.equal(errorOf(harness), "Informe o valor");
    });
  });

  test(`${name}: i18n en-US, es, fr e pt-PT`, async () => {
    await mount(name, extra, { required: true, emptyValueIsNull: true }, async (harness, el) => {
      await leave(el);
      assert.equal(errorOf(harness), "Required field.");
    }, "en-US");
    await mount(name, extra, { required: true, emptyValueIsNull: true }, async (harness, el) => {
      await leave(el);
      assert.equal(errorOf(harness), "Campo obligatorio.");
    }, "es");
    await mount(name, extra, { required: true, emptyValueIsNull: true }, async (harness, el) => {
      await leave(el);
      assert.equal(errorOf(harness), "Champ obligatoire.");
    }, "fr");
    await mount(name, extra, { required: true, emptyValueIsNull: true }, async (harness, el) => {
      await leave(el);
      assert.equal(errorOf(harness), "Campo obrigatório.");
    }, "pt-PT");
  });

  test(`${name}: o valor 0 e valido (nao e vazio)`, async () => {
    await mount(name, extra, { required: true, emptyValueIsNull: true, defaultValue: 0 }, async (harness, el) => {
      assert.ok(el.value.length > 0, "o campo mostra o 0");
      await leave(el);
      assert.equal(errorOf(harness), null);
    });
    // Sem emptyValueIsNull o vazio vale 0 (valido): nunca erro de obrigatorio.
    await mount(name, extra, { required: true }, async (harness, el) => {
      await leave(el);
      assert.equal(errorOf(harness), null);
    });
  });

  test(`${name}: erro de obrigatorio some ao digitar e volta ao esvaziar e sair`, async () => {
    await mount(name, extra, { required: true, emptyValueIsNull: true }, async (harness, el) => {
      await leave(el);
      assert.equal(errorOf(harness), "Campo obrigatório.");
      await key(el, "5");
      assert.equal(errorOf(harness), null, "digitar limpa o erro");
      el.setSelectionRange(0, el.value.length);
      await key(el, "Backspace");
      assert.equal(el.value, "", "esvaziou");
      assert.equal(errorOf(harness), null, "esvaziar nao mostra o erro antes de sair");
      await leave(el);
      assert.equal(errorOf(harness), "Campo obrigatório.");
    });
  });

  test(`${name}: digitar so limpa o erro de obrigatorio, nao outro erro`, async () => {
    await mount(name, extra, { required: true, emptyValueIsNull: true, maxValue: 1, validation: () => null }, async (harness, el) => {
      await key(el, "5"); await key(el, "0"); await key(el, "0");
      await leave(el);
      assert.match(errorOf(harness) ?? "", /1/, "erro de maximo");
      await key(el, "1");
      assert.match(errorOf(harness) ?? "", /1/, "digitar nao apaga o erro de maximo (so ao sair)");
    });
  });

  test(`${name}: defaultValue direto preenchido nao e vazio; sem ele (emptyValueIsNull) e`, async () => {
    await mount(name, extra, { required: true, emptyValueIsNull: true, defaultValue: 12.5 }, async (harness, el) => {
      await leave(el);
      assert.equal(errorOf(harness), null);
    });
    await mount(name, extra, { required: true, emptyValueIsNull: true, defaultValue: null }, async (harness, el) => {
      await leave(el);
      assert.equal(errorOf(harness), "Campo obrigatório.");
    });
  });

  test(`${name}: asterisco e aria-required nos rotulos externos (labelPosition top e left)`, async () => {
    for (const labelPosition of ["top", "left"]) {
      if (name === "SgInputCurrency") break; // o Currency so tem rotulo flutuante
      await mount(name, extra, { required: true, labelPosition }, async (harness, el) => {
        assert.equal(el.getAttribute("aria-required"), "true");
        assert.ok(harness.document.body.textContent.includes("*"), `asterisco com labelPosition ${labelPosition}`);
      });
    }
    if (name === "SgInputCurrency") {
      await mount(name, extra, { required: true }, async (harness) => {
        assert.ok(harness.document.body.textContent.includes("*"));
      });
    }
  });

  test(`${name}: com control (RHF) o required entra nas regras e mostra a mensagem do formulario`, async () => {
    function Form() {
      const { control, handleSubmit } = useForm({ defaultValues: { v: null } });
      return h(
        "form",
        { id: "f", onSubmit: handleSubmit(() => {}) },
        h(S[name], { id: "x", label: "Campo", ...extra, name: "v", control, required: true, emptyValueIsNull: true, requiredMessage: "RHF obrig" }),
        h("button", { type: "submit", id: "go" }, "ok")
      );
    }
    const harness = setupDomHarness();
    try {
      await harness.render(h(S.SgComponentsI18nProvider, { locale: "pt-BR" }, h(Form)));
      await flushDom();
      const { act } = require("react");
      await act(async () => {
        harness.document.querySelector("#f").dispatchEvent(new globalThis.Event("submit", { bubbles: true, cancelable: true }));
      });
      await flushDom();
      assert.equal(errorOf(harness), "RHF obrig");
      assert.equal(harness.document.querySelector("input#x").getAttribute("aria-required"), "true");
    } finally {
      harness.restore();
    }
  });

  test(`${name}: com register (RHF) o required entra nas regras`, async () => {
    function Form() {
      const { register, handleSubmit, formState } = useForm({ defaultValues: { v: null } });
      return h(
        "form",
        { id: "f", onSubmit: handleSubmit(() => {}) },
        h(S[name], { id: "x", label: "Campo", ...extra, name: "v", register, required: true, emptyValueIsNull: true, error: formState.errors.v?.message }),
        h("button", { type: "submit", id: "go" }, "ok")
      );
    }
    const harness = setupDomHarness();
    try {
      await harness.render(h(S.SgComponentsI18nProvider, { locale: "pt-BR" }, h(Form)));
      await flushDom();
      const { act } = require("react");
      await act(async () => {
        harness.document.querySelector("#f").dispatchEvent(new globalThis.Event("submit", { bubbles: true, cancelable: true }));
      });
      await flushDom();
      assert.equal(errorOf(harness), "Campo obrigatório.");
    } finally {
      harness.restore();
    }
  });
}
