// Interno de SgInputNumber/SgInputCurrency (nao exportado pelo pacote).
//
// No desktop o `onKeyDown` trata cada tecla e da preventDefault, entao o texto do campo nunca muda sozinho.
// No teclado virtual do celular (Android/Gboard, IME) a tecla chega como "Unidentified" e o texto JA vem
// alterado no `onChange`. Reinterpretar esse texto inteiro (parse da troca inteira) quebra a entrada: "0,00" + "5"
// vira "0,005" (o digito cai na 3a casa e e cortado) e "5,00" + "," vira "500," (os decimais exibidos viram
// parte inteira: "aparecem zeros e a casa decimal trava"; P233).
//
// Aqui, como no Flutter (`_NumberFormatter` de numeric_field.dart), a diferenca entre o texto exibido e o
// novo vira a "tecla" equivalente: 1 caractere inserido = essa tecla; so remocao = Backspace; varios
// caracteres = colar ou troca do texto todo (autopreenchimento), que segue pelo parseLocaleNumberText (numberParse.ts).
//
// Decisao P233.D4 (dono, 2026-12-10): EDICAO SOBRE O TEXTO EXIBIDO (1 caractere inserido ou apagado, ou trecho
// selecionado trocado por no maximo 1 caractere, em qualquer posicao que NAO seja a tecla no fim) vira
// `{ kind: "edit" }` e o texto novo e lido ESTRITAMENTE pelo idioma (parseStrictLocaleNumberText): o milhar do
// idioma sai, o decimal do idioma e o decimal. Ex. pt-BR "1.234", apagar o "2" -> "1.34" = 134 (nao 1,34).

export type NumberTextEdit =
  | { kind: "none" }
  | { kind: "key"; key: string; allSelected: boolean }
  | { kind: "paste"; text: string }
  | { kind: "replace"; text: string }
  | { kind: "edit"; text: string; inserted: string };

/**
 * `caret`: posicao do caret DEPOIS da mudanca (selectionEnd), quando se sabe. Desfaz a ambiguidade da diferenca
 * (ex.: "12,30" -> "12,300" pode ser "0" no fim ou no meio): so e tecla no fim se o caret esta no fim.
 */
export function detectNumberTextEdit(oldText: string, newText: string, caret?: number | null): NumberTextEdit {
  const o = oldText ?? "";
  const n = newText ?? "";
  if (o === n) return { kind: "none" };

  let p = 0;
  while (p < o.length && p < n.length && o[p] === n[p]) p++;
  let s = 0;
  while (s < o.length - p && s < n.length - p && o[o.length - 1 - s] === n[n.length - 1 - s]) s++;

  const inserted = n.slice(p, n.length - s);
  const removed = o.length - p - s;

  if (inserted.length > 1 && removed > 0) return { kind: "replace", text: n };
  if (inserted.length > 1) return { kind: "paste", text: inserted };

  // Tudo selecionado e uma tecla (ou apagar): substitui o valor inteiro, como no keydown.
  const allSelected = o.length > 0 && p === 0 && s === 0 && removed === o.length;
  if (allSelected) return { kind: "key", key: inserted.length === 0 ? "Backspace" : inserted, allSelected: true };
  // Tecla no fim: 1 caractere inserido no fim, ou apagar o ultimo, segue na maquina de teclas.
  const atEnd = s === 0 && (caret == null || caret === n.length);
  if (atEnd && inserted.length === 1 && removed === 0) return { kind: "key", key: inserted, allSelected: false };
  if (atEnd && inserted.length === 0 && removed === 1) return { kind: "key", key: "Backspace", allSelected: false };
  // P233.D4: qualquer outra mudanca de no maximo 1 caractere inserido (inserir/apagar no meio, trocar um trecho
  // selecionado por 1 caractere, ex.: "2,50" com "50" selecionado + "7" -> "2,7") e edicao sobre o texto exibido.
  return { kind: "edit", text: n, inserted };
}

/**
 * Teclado fisico (P233.D4, "a tecla entra na posicao do cursor"): o que a tecla faz no campo.
 * - `machine`: segue na maquina de teclas (caret no fim sem selecao, tudo selecionado, ou tecla que nao edita
 *   texto, como setas e F1, que a maquina ignora). O `_` tambem vai sempre para a maquina (troca o sinal,
 *   respeitando allowNegative, sem entrar no texto nem apagar a selecao), como antes do P233 (dono, 2026-12-11).
 * - `noop`: a tecla nao edita nada no cursor e nao faz nada (Backspace com o caret no inicio, Delete com o caret
 *   no fim), como no Flutter. Antes caia na maquina de teclas e apagava o ultimo digito.
 * - `edit`: caret no meio ou trecho selecionado; `text` e o texto que a tecla produziria no campo, para ser lido
 *   como edicao sobre o texto exibido.
 */
export type KeyAtCaret =
  | { kind: "machine" }
  | { kind: "noop" }
  | { kind: "edit"; text: string; caret: number };

export function textAfterKey(
  value: string,
  selectionStart: number | null,
  selectionEnd: number | null,
  key: string
): KeyAtCaret {
  const len = value.length;
  const start = Math.max(0, Math.min(selectionStart ?? len, len));
  const end = Math.max(start, Math.min(selectionEnd ?? len, len));
  const collapsed = start === end;
  if (len > 0 && collapsed && end === len && key === "Delete") return { kind: "noop" };
  if (collapsed && end === len) return { kind: "machine" };
  if (start === 0 && end === len) return { kind: "machine" };
  if (key === "_") return { kind: "machine" };
  if (key === "Backspace" || key === "Delete") {
    if (!collapsed) return { kind: "edit", text: `${value.slice(0, start)}${value.slice(end)}`, caret: start };
    if (key === "Backspace") {
      if (start === 0) return { kind: "noop" };
      return { kind: "edit", text: `${value.slice(0, start - 1)}${value.slice(start)}`, caret: start - 1 };
    }
    return { kind: "edit", text: `${value.slice(0, start)}${value.slice(start + 1)}`, caret: start };
  }
  if ([...key].length !== 1) return { kind: "machine" };
  return { kind: "edit", text: `${value.slice(0, start)}${key}${value.slice(end)}`, caret: start + key.length };
}

/** Teclas que o navegador manda sem dizer qual e (teclado virtual/IME): o texto vem pelo onChange. */
export function isUnidentifiedKey(key: string): boolean {
  return key === "Unidentified" || key === "Process" || key === "";
}
