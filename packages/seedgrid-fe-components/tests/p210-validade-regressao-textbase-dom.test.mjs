import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { createRequire } from "node:module";
import React from "react";
import { act } from "react";
import { setupDomHarness, flushDom, dispatchInput } from "./dom-harness.mjs";

// P210 (validade), regressao fora da T1s: SgInputText e a base de muitos campos. O `required` do SgInputText so e
// substituido pelo do campo quando os `rules` trazem o simbolo SG_FIELD_OWNS_REQUIRED (so os seis campos mascarados
// da T1s). Para os demais campos que usam o SgInputText (Password, Date, DateTime, TextSearch, Autocomplete,
// Combobox, MultiSelect) e para o proprio SgInputText, o `required`, o `validate` do consumidor e o erro type
// "required" tem que continuar iguais aos da main. Este teste fixa o contrato (asserts absolutos) e, com
// SG_SNAPSHOT=<arquivo>, grava um retrato do comportamento para comparar byte a byte entre builds (main x head).

const require = createRequire(import.meta.url);
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === "@tiptap/extension-text-style") return { extend() { return { configure() { return this; } }; } };
  return originalLoad.call(this, request, parent, isMain);
};
const lib = require(process.env.SG_DIST ?? "../dist/sandbox.cjs");
Module._load = originalLoad;
const { useForm } = require("react-hook-form");
const h = React.createElement;

const NAMES = ["SgInputText", "SgInputPassword", "SgInputDate", "SgInputDateTime", "SgInputTextSearch", "SgInputTextArea", "SgInputNumber", "SgInputCurrency", "SgAutocomplete", "SgCombobox", "SgMultiSelect"];
// SgInputTextSearch nao e campo de formulario (sem register/control): fica de fora do RHF e so entra no snapshot DOM.
const RHF_NAMES = NAMES.filter((n) => n !== "SgInputTextSearch");
const SYNC_ONLY = new Set(["SgInputText", "SgInputPassword", "SgInputTextArea"]);
const EXTRA = {
  SgCombobox: { source: () => [] },
  SgMultiSelect: { options: [{ value: "a", label: "A" }] },
  SgAutocomplete: { source: () => [] },
  SgInputTextSearch: { onSearchChange: () => {} }
};
const EMPTY = { SgMultiSelect: [] };

const snapshot = {};
const clickSave = async (hn) => {
  await act(async () => { hn.document.querySelector("#go").click(); });
  await flushDom();
};

function Form({ Comp, mode, noValidate, extra, counts, defaultValue }) {
  const f = useForm({ defaultValues: { x: defaultValue ?? EMPTY[Comp.__sgName] ?? "" } });
  const field = h(Comp, { id: "x", label: "L", name: "x", ...(mode === "register" ? { register: f.register } : { control: f.control }), ...(EXTRA[Comp.__sgName] ?? {}), ...extra });
  return h("form", {
    noValidate,
    onSubmit: f.handleSubmit(
      () => { counts.valid++; },
      (errors) => { counts.invalid++; counts.errors = errors.x ? { type: errors.x.type, message: errors.x.message } : null; }
    )
  }, field, h("button", { type: "submit", id: "go" }, "salvar"));
}

const SCENARIOS = {
  "required-vazio": { extra: { required: true }, expect: { type: "required" } },
  "required-msg": { extra: { required: true, requiredMessage: "MSG_REQ" }, expect: { type: "required", message: "MSG_REQ" } },
  "validate-fn": { extra: { rules: { validate: () => "ERRO_FN" } }, expect: { type: "validate", message: "ERRO_FN" } },
  "validate-mapa": { extra: { rules: { validate: { a: () => "ERRO_A", b: () => true } } }, expect: { type: "a", message: "ERRO_A" } },
  "required+validate": { extra: { required: true, rules: { validate: () => "ERRO_FN" } }, expect: { type: "required" } },
  "rules.required": { extra: { rules: { required: "RULE_REQ" } }, expect: { type: "required", message: "RULE_REQ" } },
  "required+rules.required": { extra: { required: true, requiredMessage: "PROP", rules: { required: "RULE_REQ" } }, expect: { type: "required", message: "RULE_REQ" } },
  "sem-regra": { extra: {}, expect: null },
  "disabled+required": { extra: { enabled: false, required: true }, expect: "snapshot" },
  "readOnly+required": { extra: { readOnly: true, required: true }, expect: "snapshot" },
  "disabled+validate": { extra: { enabled: false, rules: { validate: () => "ERRO_FN" } }, expect: "snapshot" }
};

for (const name of RHF_NAMES) {
  for (const mode of ["register", "control"]) {
    for (const noValidate of [true, false]) {
      for (const [sname, sc] of Object.entries(SCENARIOS)) {
        test(`regressao ${name} ${mode} noValidate=${noValidate} ${sname}`, async () => {
          if (!lib[name]) { snapshot[`${name}|${mode}|${noValidate}|${sname}`] = "AUSENTE"; return; }
          const hn = setupDomHarness();
          const counts = { valid: 0, invalid: 0, errors: null };
          let outcome;
          try {
            await hn.render(h(Form, { Comp: Object.assign(lib[name], { __sgName: name }), mode, noValidate, extra: sc.extra, counts }));
            await clickSave(hn);
            outcome = { valid: counts.valid, invalid: counts.invalid, error: counts.errors };
          } catch (e) {
            outcome = { throw: String(e && e.message).replace(/\b\w{1,2}\.map/, "X.map").slice(0, 80) };
          } finally { hn.restore(); }
          snapshot[`${name}|${mode}|${noValidate}|${sname}`] = outcome;
          if (outcome.throw) return;
          // contrato absoluto: so nos campos de texto simples, onde o vazio e o mesmo "" em qualquer modo
          if (!SYNC_ONLY.has(name) || sc.expect === "snapshot") return;
          if (sc.expect === null) {
            assert.deepEqual([outcome.valid, outcome.invalid], [1, 0]);
          } else {
            assert.deepEqual([outcome.valid, outcome.invalid], [0, 1], JSON.stringify(outcome));
            assert.equal(outcome.error.type, sc.expect.type);
            if (sc.expect.message !== undefined) assert.equal(outcome.error.message, sc.expect.message);
          }
        });
      }
      test(`regressao ${name} ${mode} noValidate=${noValidate} digitado: validate do consumidor ve o valor e required passa`, async () => {
        if (!lib[name]) return;
        const hn = setupDomHarness();
        const seen = [];
        const counts = { valid: 0, invalid: 0, errors: null };
        let outcome;
        try {
          await hn.render(h(Form, { Comp: Object.assign(lib[name], { __sgName: name }), mode, noValidate, counts, extra: { required: true, rules: { validate: (v) => { seen.push(String(v)); return v === "12" || "ERRO_VAL"; } } } }));
          const input = hn.document.querySelector("input#x, textarea#x");
          if (input) {
            await dispatchInput(input, "1");
            await clickSave(hn);
            const first = { valid: counts.valid, invalid: counts.invalid, error: counts.errors };
            await dispatchInput(input, "12");
            await clickSave(hn);
            outcome = { first, second: { valid: counts.valid, invalid: counts.invalid }, seen: seen.slice() };
          } else outcome = "SEM-INPUT";
        } catch (e) {
          outcome = { throw: String(e && e.message).replace(/\b\w{1,2}\.map/, "X.map").slice(0, 80) };
        } finally { hn.restore(); }
        snapshot[`${name}|${mode}|${noValidate}|digitado`] = outcome;
        if (SYNC_ONLY.has(name) && name !== "SgInputNumber" && name !== "SgInputCurrency" && typeof outcome === "object" && !outcome.throw) {
          assert.deepEqual(outcome.first, { valid: 0, invalid: 1, error: { type: "validate", message: "ERRO_VAL" } });
          assert.deepEqual(outcome.second, { valid: 1, invalid: 1 });
          assert.ok(outcome.seen.includes("1") && outcome.seen.includes("12"));
        }
      });
    }
  }
}

// DOM puro (sem RHF): `required` vira o atributo do <input>; a mensagem e o aria-invalid ao sair do campo nao mudam.
for (const name of NAMES) {
  test(`regressao ${name} DOM: required sem RHF`, async () => {
    if (!lib[name]) return;
    const hn = setupDomHarness();
    let outcome;
    try {
      await hn.render(h("form", { noValidate: true }, h(lib[name], { id: "x", label: "L", name: "x", required: true, requiredMessage: "MSG_REQ", ...(EXTRA[name] ?? {}) })));
      const input = hn.document.querySelector("input#x, textarea#x") ?? hn.document.querySelector("input");
      outcome = input
        ? { required: input.required, ariaRequired: input.getAttribute("aria-required"), invalid: input.getAttribute("aria-invalid"), cv: input.validationMessage, html: hn.document.body.innerHTML.length }
        : "SEM-INPUT";
    } catch (e) { outcome = { throw: String(e && e.message).replace(/\b\w{1,2}\.map/, "X.map").slice(0, 80) }; } finally { hn.restore(); }
    snapshot[`${name}|dom-required`] = outcome;
  });
}

test.after(() => {
  if (process.env.SG_SNAPSHOT) fs.writeFileSync(process.env.SG_SNAPSHOT, JSON.stringify(snapshot, Object.keys(snapshot).length ? undefined : 0, 1));
});
