// Interno de SgInputNumber/SgInputCurrency (nao exportado pelo pacote). P233.F2.T3.
//
// Dois caminhos de leitura de texto, que nao se misturam:
// - parseCanonicalNumber: valor das props/do formulario (`value`, `defaultValue`, defaultValues, setValue, register),
//   number ou string. O ponto e sempre o decimal e nao ha milhar, em qualquer idioma ("1.234" = um virgula dois
//   tres quatro). E o comportamento de antes, mantido para o valor canonico.
// - parseLocaleNumberText: texto vindo do usuario (colar, autopreencher, troca do texto inteiro), lido pelo idioma
//   (regras do dono, 2026-12-10):
//   1. com os dois separadores, o ultimo e o decimal e o outro e milhar;
//   2. so com o separador decimal do idioma: ele e o decimal (ultima ocorrencia);
//   3. so com o separador de milhar do idioma: e milhar quando todo grupo depois da 1a ocorrencia tem exatamente
//      3 digitos; senao e o decimal (ultima ocorrencia).
//   pt-BR: "1.234" -> 1234; "12.5" -> 12,5; "1234.56" -> 1234,56. en-US espelhado: "1,234" -> 1234; "12,5" -> 12.5.
// - parseStrictLocaleNumberText (P233.D4): edicao sobre o texto exibido pelo proprio campo (inserir/apagar 1
//   caractere ou trocar um trecho por 1 caractere fora do fim). O milhar do idioma e sempre milhar (sai) e o
//   decimal do idioma e sempre decimal (ultima ocorrencia, se houver mais de uma).
// Digitar tecla a tecla no fim nao passa por aqui (maquina de teclas do componente).

import { detectNumberTextEdit } from "./numberTextEdit";

export type ParsedNumberState = {
  negative: boolean;
  intDigits: string;
  decDigits: string;
  hasDecimal: boolean;
};

function buildState(cleaned: string, decimalIndex: number, decimals: number, negative: boolean): ParsedNumberState {
  let intPart: string;
  let decPart = "";
  let hasDecimal = false;
  if (decimalIndex >= 0) {
    hasDecimal = true;
    intPart = cleaned.slice(0, decimalIndex).replace(/[^0-9]/g, "");
    decPart = cleaned.slice(decimalIndex + 1).replace(/[^0-9]/g, "");
  } else {
    intPart = cleaned.replace(/[^0-9]/g, "");
  }
  if (!intPart) intPart = "0";
  if (decimals > 0) {
    decPart = decPart.slice(0, decimals);
  } else {
    // Com decimals 0 a parte decimal e descartada.
    decPart = "";
    hasDecimal = false;
  }
  return { negative, intDigits: intPart, decDigits: decPart, hasDecimal };
}

/** Valor canonico (props/formulario): ponto decimal, sem milhar. */
export function parseCanonicalNumber(raw: string | number, decimals: number, allowNegative: boolean): ParsedNumberState {
  const text = String(raw ?? "");
  const negative = allowNegative && text.includes("-");
  const cleaned = text.replace(/[^0-9.,]/g, "");
  const decimalIndex = Math.max(cleaned.lastIndexOf("."), cleaned.lastIndexOf(","));
  return buildState(cleaned, decimalIndex, decimals, negative);
}

/** Texto do usuario (colar, autopreencher): separadores lidos pelo idioma. */
export function parseLocaleNumberText(
  raw: string,
  decimals: number,
  allowNegative: boolean,
  decimalSep: string,
  groupSep: string
): ParsedNumberState {
  const text = raw ?? "";
  const negative = allowNegative && text.includes("-");
  const cleaned = text.replace(/[^0-9.,]/g, "");
  const lastDot = cleaned.lastIndexOf(".");
  const lastComma = cleaned.lastIndexOf(",");

  let decimalIndex = -1;
  if (lastDot >= 0 && lastComma >= 0) {
    // Regra 1: os dois separadores; o ultimo e o decimal.
    decimalIndex = Math.max(lastDot, lastComma);
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? "." : ",";
    const last = cleaned.lastIndexOf(sep);
    if (sep === groupSep && sep !== decimalSep) {
      // Regra 3: so o milhar do idioma; milhar se todos os grupos depois da 1a ocorrencia tem 3 digitos.
      const groups = cleaned.slice(cleaned.indexOf(sep) + 1).split(sep);
      decimalIndex = groups.every((g) => g.length === 3) ? -1 : last;
    } else {
      // Regra 2: o decimal do idioma (ou separador que o idioma nao usa como milhar): ultima ocorrencia.
      decimalIndex = last;
    }
  }
  return buildState(cleaned, decimalIndex, decimals, negative);
}

/**
 * Edicao sobre o texto exibido (P233.D4): leitura estrita pelo idioma. So digitos e o separador decimal do idioma
 * contam; o milhar do idioma (e qualquer outro caractere) sai. pt-BR "1.34" -> 134; "2,7" -> 2,7; en-US espelhado.
 */
export function parseStrictLocaleNumberText(
  raw: string,
  decimals: number,
  allowNegative: boolean,
  decimalSep: string
): ParsedNumberState {
  const text = raw ?? "";
  const negative = allowNegative && text.includes("-");
  const cleaned = [...text].filter((ch) => /[0-9]/.test(ch) || ch === decimalSep).join("");
  return buildState(cleaned, cleaned.lastIndexOf(decimalSep), decimals, negative);
}

// ---------------------------------------------------------------------------------------------------------------
// Exibir e emitir (mesmo formato nos dois componentes).

export function formatWithGroup(intDigits: string, group: string): string {
  const clean = intDigits.replace(/^0+(?!$)/, "");
  if (!group) return clean;
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, group);
}

export function stateToDisplay(state: ParsedNumberState | null, decimals: number, decimalSep: string, group: string): string {
  if (!state) return "";
  const intPart = formatWithGroup(state.intDigits, group);
  if (decimals <= 0) return `${state.negative ? "-" : ""}${intPart}`;
  const decPart = state.decDigits.padEnd(decimals, "0");
  return `${state.negative ? "-" : ""}${intPart}${decimalSep}${decPart}`;
}

/** Valor canonico em texto (ponto decimal, sem milhar). */
export function stateToValue(state: ParsedNumberState | null, decimals: number): string {
  if (!state) return "";
  const intPart = state.intDigits.replace(/^0+(?!$)/, "");
  if (decimals <= 0) return `${state.negative ? "-" : ""}${intPart || "0"}`;
  const decPart = state.decDigits.padEnd(decimals, "0");
  return `${state.negative ? "-" : ""}${intPart || "0"}.${decPart}`;
}

export function stateToNumber(state: ParsedNumberState | null, decimals: number): number | null {
  if (!state) return null;
  const num = Number(stateToValue(state, decimals));
  if (Number.isNaN(num)) return null;
  return num;
}

// ---------------------------------------------------------------------------------------------------------------
// Digitar: maquina de teclas (mesma do Flutter, number_state.dart applyKey), usada pelo keydown e pela diferenca
// de texto do onChange (teclado virtual). Devolve `{ next }` para gravar (next pode ser null = vazio) ou null
// quando a tecla e ignorada.

export type NumberKeyOptions = {
  decimals: number;
  allowNegative: boolean;
  emptyValue: "null" | "zero";
  decimalSep: string;
};

export function applyNumberKey(
  current: ParsedNumberState | null,
  key: string,
  allSelected: boolean,
  options: NumberKeyOptions
): { next: ParsedNumberState | null } | null {
  const { decimals, allowNegative, emptyValue, decimalSep } = options;
  const fresh: ParsedNumberState = { negative: false, intDigits: "0", decDigits: "", hasDecimal: false };
  const base: ParsedNumberState | null = allSelected ? null : current;

  if (key === "Backspace" || key === "Delete") {
    if (allSelected) return { next: emptyValue === "null" ? null : fresh };
    if (!current) return emptyValue === "zero" ? { next: { ...fresh } } : null;
    if (current.hasDecimal && current.decDigits.length > 0) {
      return { next: { ...current, decDigits: current.decDigits.slice(0, -1) } };
    }
    if (current.hasDecimal && current.decDigits.length === 0) return { next: { ...current, hasDecimal: false } };
    const nextInt = current.intDigits.slice(0, -1);
    if (!nextInt) return { next: emptyValue === "null" ? null : { ...current, intDigits: "0" } };
    return { next: { ...current, intDigits: nextInt } };
  }

  if ((key === "-" || key === "_") && allowNegative) {
    const c = base ?? fresh;
    return { next: { ...c, negative: !c.negative } };
  }

  const isDecimalKey = key === decimalSep || key === "." || key === ",";
  if (isDecimalKey) {
    if (decimals <= 0) return null;
    const c = base ?? fresh;
    const decDigits = c.decDigits.length >= decimals ? "" : c.decDigits;
    return { next: { ...c, hasDecimal: true, decDigits } };
  }

  if (/\d/.test(key)) {
    const c = base ?? fresh;
    if (c.hasDecimal && decimals > 0 && c.decDigits.length < decimals) {
      return { next: { ...c, decDigits: `${c.decDigits}${key}` } };
    }
    const intDigits = c.intDigits === "0" ? key : `${c.intDigits}${key}`;
    return { next: { ...c, intDigits } };
  }

  return null;
}

/**
 * Texto do campo alterado sem keydown tratado (teclado virtual, colar pelo menu, autopreencher): a diferenca vira
 * a tecla equivalente (applyNumberKey); edicao de ate 1 caractere fora do fim e lida estritamente pelo idioma
 * (parseStrictLocaleNumberText, P233.D4); troca de varios caracteres e lida pelo idioma (parseLocaleNumberText).
 * `groupSep` e o separador de milhar do idioma, mesmo se a exibicao nao agrupa. `caret`: selectionEnd do campo
 * depois da mudanca, quando conhecido.
 */
export function applyNumberTextEdit(
  current: ParsedNumberState | null,
  oldText: string,
  newText: string,
  options: NumberKeyOptions & { groupSep: string },
  caret?: number | null
): { next: ParsedNumberState | null } | null {
  const edit = detectNumberTextEdit(oldText, newText, caret);
  if (edit.kind === "key") return applyNumberKey(current, edit.key, edit.allSelected, options);
  if (edit.kind === "edit") {
    // `_` no meio (ou sobre um trecho selecionado) troca o sinal, como a tecla no teclado fisico (dono, 2026-12-11).
    if (edit.inserted === "_") return applyNumberKey(current, "_", false, options);
    // P233.D4: edicao sobre o texto exibido, leitura estrita pelo idioma.
    const next =
      options.emptyValue === "null" && !/[0-9]/.test(edit.text)
        ? null
        : parseStrictLocaleNumberText(edit.text, options.decimals, options.allowNegative, options.decimalSep);
    // Valor igual ao de antes (tecla nao numerica no meio, apagar o milhar): nada a gravar nem a emitir.
    if (stateToValue(next, options.decimals) === stateToValue(current, options.decimals)) return null;
    return { next };
  }
  if (edit.kind === "paste" || edit.kind === "replace") {
    if (options.emptyValue === "null" && edit.text.trim() === "") return { next: null };
    return {
      next: parseLocaleNumberText(edit.text, options.decimals, options.allowNegative, options.decimalSep, options.groupSep)
    };
  }
  return null;
}
