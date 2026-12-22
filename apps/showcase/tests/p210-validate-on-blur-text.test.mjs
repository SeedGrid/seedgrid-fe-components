// P210: a frase de bloqueio do envio (so do React) na secao validateOnBlur dos 6 campos mascarados.
// Garante a chave nos 5 idiomas, o texto so do React (sem SgForm/Flutter), as 6 paginas usando a chave
// e a descricao de validateOnBlur das 6 metas com a mesma ideia.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const showcase = path.resolve(here, "..");
const KEY = "showcase.common.sections.validateOnBlur.description";
const LOCALES = ["en-US", "es", "fr", "pt-BR", "pt-PT"];
const SLUGS = ["sg-input-cpf", "sg-input-cnpj", "sg-input-cpf-cnpj", "sg-input-email", "sg-input-phone", "sg-input-postal-code"];
const METAS = ["SgInputCPF", "SgInputCNPJ", "SgInputCPFCNPJ", "SgInputEmail", "SgInputPhone", "SgInputPostalCode"];

const load = (l) => JSON.parse(readFileSync(path.join(showcase, "src", "i18n", `${l}.json`), "utf8").replace(/^\uFEFF/, ""));

test("a chave da frase existe nos 5 idiomas, nao vazia, e fala so do React", () => {
  for (const l of LOCALES) {
    const txt = load(l)[KEY];
    assert.ok(typeof txt === "string" && txt.length > 40, `${l}: chave ausente ou vazia`);
    assert.match(txt, /react-hook-form/, `${l}: deve citar react-hook-form`);
    assert.match(txt, /noValidate/, `${l}: deve citar noValidate`);
    assert.match(txt, /fieldset disabled/, `${l}: deve citar fieldset disabled`);
    assert.doesNotMatch(txt, /flutter|sgform|dart/i, `${l}: nao pode citar Flutter/SgForm`);
  }
});

test("as 6 paginas dos campos mascarados usam a chave na secao validateOnBlur", () => {
  for (const slug of SLUGS) {
    const src = readFileSync(path.join(showcase, "src", "app", "components", slug, "page.tsx"), "utf8");
    assert.ok(src.includes(KEY), `${slug}: pagina nao usa ${KEY}`);
  }
});

test("a descricao de validateOnBlur das 6 metas e so do React (sem SgForm/Flutter)", () => {
  const dir = path.resolve(showcase, "..", "..", "packages", "seedgrid-fe-components", "src", "inputs");
  for (const m of METAS) {
    const src = readFileSync(path.join(dir, `${m}.meta.ts`), "utf8");
    const line = src.split("\n").find((x) => x.includes('name: "validateOnBlur"'));
    assert.ok(line, `${m}: sem prop validateOnBlur`);
    assert.match(line, /react-hook-form/, `${m}: deve citar react-hook-form`);
    assert.doesNotMatch(line, /flutter|sgform/i, `${m}: nao pode citar Flutter/SgForm`);
  }
});
