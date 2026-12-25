"use client";

import React from "react";
import { X } from "lucide-react";
import { Controller } from "react-hook-form";
import type { ControllerFieldState, ControllerRenderProps, FieldValues } from "react-hook-form";
import { mergeRequiredRule, resolveFieldError, type RhfFieldProps } from "../rhf";
import { t, useComponentsI18n } from "../i18n";
import { useLateDefault } from "./useLateDefault";
import { isUnidentifiedKey, textAfterKey } from "./numberTextEdit";
import {
  applyNumberKey,
  applyNumberTextEdit,
  parseCanonicalNumber,
  parseLocaleNumberText,
  stateToDisplay,
  stateToNumber,
  stateToValue,
  type ParsedNumberState as NumberState
} from "./numberParse";

export type SgInputCurrencyProps = RhfFieldProps & {
  id: string;
  label?: string;
  labelText?: string;
  hintText?: string;
  prefixText?: string;
  suffixText?: string;
  decimals?: number; // default = minor units from currency
  allowNegative?: boolean; // default true
  emptyValueIsNull?: boolean; // default false (empty = 0)
  currency?: string; // default "BRL"
  locale?: string; // default i18n locale
  currencyDisplay?: "symbol" | "narrowSymbol" | "code" | "name";
  currencySymbolOverride?: string;
  currencySymbolPlacement?: "auto" | "prefix" | "suffix"; // default "auto"
  showCurrencySymbol?: boolean; // default true
  useGrouping?: boolean; // default true
  type?: React.HTMLInputTypeAttribute;
  placeholder?: string;
  /**
   * Valor inicial do campo (P243.F4.T26), com o mesmo nome do Flutter (`Object?`). Preenche na 1ª renderização e também
   * quando chega depois, enquanto o campo está intocado; nunca sobrescreve o digitado nem dispara `onChange`.
   * Se `inputProps.defaultValue` também vier, o de `inputProps` vence. `register` e `control` mandam.
   */
  defaultValue?: number | string | null;
  className?: string;
  labelClassName?: string;
  inputProps?: (React.InputHTMLAttributes<HTMLInputElement> & {
    ref?: React.Ref<HTMLInputElement>;
  });
  maxValue?: number;
  minValue?: number;
  minValueMessage?: string;
  maxValueMessage?: string;
  prefixIcon?: React.ReactNode;
  width?: number | string;
  clearButton?: boolean;
  filled?: boolean;
  enabled?: boolean;
  textInputType?: React.InputHTMLAttributes<HTMLInputElement>["inputMode"];
  onEnter?: () => void;
  onExit?: () => void;
  onChange?: (value: number | null) => void; // number (1234.56); null only with emptyValueIsNull
  onClear?: () => void;
  withBorder?: boolean;
  borderRadius?: number | string;
  iconButtons?: React.ReactNode[];
  readOnly?: boolean;
  validation?: (value: number | null) => string | null;
  validateOnBlur?: boolean;
  /**
   * Campo obrigatorio (P243.F4.T28): asterisco no rotulo, marcacao de obrigatorio para leitores de tela e mensagem ao sair do campo (onExit) vazio. Vazio = `null` (so ocorre com `emptyValueIsNull`); o 0 e valor valido. Sem `required` nativo.
   * Sem `emptyValueIsNull` o vazio vale 0 (valido): `required` so marca visualmente (asterisco e marcacao para leitores de tela), sem erro. */
  required?: boolean;
  /** Mensagem do obrigatorio; sem ela usa `components.inputs.required` (i18n). */
  requiredMessage?: string;
  onValidation?: (message: string | null) => void;
};

type SgInputCurrencyBaseProps = Omit<SgInputCurrencyProps, "name" | "control" | "register" | "rules"> & {
  externalValue?: string | number | null;
  /** Interno (P243.F4.T10): campo livre (sem `register`/`control`); o `inputProps.defaultValue` tardio preenche enquanto intocado. */
  followDefault?: boolean;
  onExternalChange?: (value: number | null) => void;
};

type CurrencyMeta = {
  decimalSep: string;
  groupSep: string;
  symbol: string;
  placement: "prefix" | "suffix";
  minorUnit: number;
};

function ErrorText(props: { id?: string; message?: string }) {
  if (!props.message) return null;
  return <p id={props.id} role="alert" data-sg-error className="text-xs text-red-600">{props.message}</p>;
}

function mergeRefs<T>(...refs: Array<React.Ref<T> | undefined>) {
  return (node: T | null) => {
    for (const ref of refs) {
      if (!ref) continue;
      if (typeof ref === "function") {
        ref(node);
      } else if (typeof ref === "object" && "current" in ref) {
        (ref as { current: T | null }).current = node;
      }
    }
  };
}

function resolveCurrencyMeta(options: {
  locale: string;
  currency: string;
  currencyDisplay: "symbol" | "narrowSymbol" | "code" | "name";
  currencySymbolOverride?: string;
  currencySymbolPlacement: "auto" | "prefix" | "suffix";
  useGrouping: boolean;
}): CurrencyMeta {
  const {
    locale,
    currency,
    currencyDisplay,
    currencySymbolOverride,
    currencySymbolPlacement,
    useGrouping
  } = options;

  try {
    const formatter = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay,
      useGrouping
    });
    const parts = formatter.formatToParts(1000.1);
    const groupSep = parts.find((p) => p.type === "group")?.value ?? ",";
    const decimalSep = parts.find((p) => p.type === "decimal")?.value ?? ".";
    const currencyPart = parts.find((p) => p.type === "currency")?.value ?? currency;
    const integerIndex = parts.findIndex((p) => p.type === "integer");
    const currencyIndex = parts.findIndex((p) => p.type === "currency");
    const placement =
      currencySymbolPlacement === "auto"
        ? currencyIndex > -1 && currencyIndex < integerIndex
          ? "prefix"
          : "suffix"
        : currencySymbolPlacement;
    const { maximumFractionDigits } = formatter.resolvedOptions();
    return {
      decimalSep,
      groupSep,
      symbol: currencySymbolOverride ?? currencyPart,
      placement,
      minorUnit: typeof maximumFractionDigits === "number" ? maximumFractionDigits : 2
    };
  } catch {
    return {
      decimalSep: ".",
      groupSep: ",",
      symbol: currencySymbolOverride ?? currency.toUpperCase(),
      placement: currencySymbolPlacement === "suffix" ? "suffix" : "prefix",
      minorUnit: 2
    };
  }
}

function setCaretToEnd(input: HTMLInputElement | null) {
  if (!input) return;
  const length = input.value.length;
  try {
    input.setSelectionRange(length, length);
  } catch {
    // ignore
  }
}

function combineAffix(symbol: string | undefined, extra: string | undefined, placement: "prefix" | "suffix") {
  if (!symbol && !extra) return undefined;
  if (!symbol) return extra;
  if (!extra) return symbol;
  return placement === "prefix" ? `${symbol} ${extra}` : `${extra} ${symbol}`;
}

function SgInputCurrencyBase(props: SgInputCurrencyBaseProps) {
  const i18n = useComponentsI18n();
  const allowNegative = props.allowNegative ?? true;
  const emptyValue: "null" | "zero" = props.emptyValueIsNull ? "null" : "zero";
  const currency = (props.currency ?? "BRL").toUpperCase();
  const locale = props.locale ?? i18n.locale;
  const showCurrencySymbol = props.showCurrencySymbol ?? true;
  const useGrouping = props.useGrouping ?? true;

  const meta = React.useMemo(
    () =>
      resolveCurrencyMeta({
        locale,
        currency,
        currencyDisplay: props.currencyDisplay ?? "symbol",
        currencySymbolOverride: props.currencySymbolOverride,
        currencySymbolPlacement: props.currencySymbolPlacement ?? "auto",
        useGrouping
      }),
    [
      locale,
      currency,
      props.currencyDisplay,
      props.currencySymbolOverride,
      props.currencySymbolPlacement,
      useGrouping
    ]
  );

  const decimals = props.decimals ?? meta.minorUnit;
  const decimalSep = meta.decimalSep;
  const groupSep = useGrouping ? meta.groupSep : "";

  const currencyPrefix =
    showCurrencySymbol && meta.placement === "prefix" ? meta.symbol : undefined;
  const currencySuffix =
    showCurrencySymbol && meta.placement === "suffix" ? meta.symbol : undefined;
  const prefixText = combineAffix(currencyPrefix, props.prefixText, "prefix");
  const suffixText = combineAffix(currencySuffix, props.suffixText, "suffix");

  const inputProps = props.inputProps ?? {};
  const {
    value: _ignoredValue,
    defaultValue: _ignoredDefault,
    onChange: inputOnChange,
    ...restInputProps
  } = inputProps as React.InputHTMLAttributes<HTMLInputElement>;
  const labelText = props.labelText ?? props.label ?? "";
  const placeholder = props.placeholder ?? props.hintText ?? labelText;
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const prefixRef = React.useRef<HTMLSpanElement | null>(null);
  const suffixRef = React.useRef<HTMLSpanElement | null>(null);
  const [prefixWidth, setPrefixWidth] = React.useState(0);
  const [suffixWidth, setSuffixWidth] = React.useState(0);
  const [internalError, setInternalError] = React.useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = React.useState(false);

  const initialState = React.useMemo<NumberState | null>(() => {
    const raw = props.externalValue ?? inputProps.value ?? inputProps.defaultValue ?? "";
    if ((raw === "" || raw == null) && emptyValue === "null") return null;
    return parseCanonicalNumber(String(raw), decimals, allowNegative);
  }, [props.externalValue, inputProps.value, inputProps.defaultValue, emptyValue, decimals, allowNegative]);

  const [state, setState] = React.useState<NumberState | null>(initialState);
  const stateRef = React.useRef<NumberState | null>(initialState);
  const lastEmittedRef = React.useRef<string | null>(null);

  // P243.F4.T10: `defaultValue` que chega/muda depois da montagem preenche o campo enquanto ele esta intocado
  // (commitState marca o toque). Nao dispara onChange: e o valor padrao, nao uma edicao.
  const markTouched = useLateDefault<unknown>(
    inputProps.defaultValue,
    (next) => {
      const raw = next == null ? "" : String(next);
      const parsed = raw === "" && emptyValue === "null" ? null : parseCanonicalNumber(raw, decimals, allowNegative);
      stateRef.current = parsed;
      setState(parsed);
    },
    { enabled: Boolean(props.followDefault) && props.externalValue === undefined && inputProps.value === undefined }
  );

  React.useEffect(() => {
    const raw = props.externalValue ?? inputProps.value;
    if (raw === undefined) return;
    if (inputRef.current) {
      const isFocused = typeof document !== "undefined" && document.activeElement === inputRef.current;
      if (isFocused && lastEmittedRef.current === String(raw ?? "")) return;
    }
    if ((raw === "" || raw == null) && emptyValue === "null") {
      stateRef.current = null;
      setState(null);
      return;
    }
    const next = parseCanonicalNumber(String(raw), decimals, allowNegative);
    stateRef.current = next;
    setState(next);
    // Valor posto como TEXTO (defaultValues/setValue): o formulario passa a guardar o numero.
    if (typeof props.externalValue === "string" && props.externalValue !== "") {
      props.onExternalChange?.(stateToNumber(next, decimals));
    }
  }, [props.externalValue, inputProps.value, emptyValue, decimals, allowNegative]);

  // Valor inicial posto pelo formulario (register + defaultValues grava o texto cru, ex. "0.00", direto no input):
  // vira estado do campo e aparece formatado no idioma (0,00).
  React.useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || (props as { externalValue?: unknown }).externalValue !== undefined || inputProps.value !== undefined) return;
    const raw = el.value;
    if (!raw || raw === displayValue) return;
    const next = parseCanonicalNumber(raw, decimals, allowNegative);
    stateRef.current = next;
    setState(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useLayoutEffect(() => {
    if (prefixRef.current) {
      const next = prefixRef.current.offsetWidth;
      if (next !== prefixWidth) setPrefixWidth(next);
    } else if (prefixWidth !== 0) {
      setPrefixWidth(0);
    }
    if (suffixRef.current) {
      const next = suffixRef.current.offsetWidth;
      if (next !== suffixWidth) setSuffixWidth(next);
    } else if (suffixWidth !== 0) {
      setSuffixWidth(0);
    }
  }, [prefixText, suffixText, prefixWidth, suffixWidth]);

  const displayValue = stateToDisplay(state, decimals, decimalSep, groupSep);
  const isFilled = displayValue.length > 0;

  const runValidation = React.useCallback(
    (valueState: NumberState | null) => {
      const numberValue = stateToNumber(valueState, decimals);

      // Vazio de verdade (emptyValueIsNull): sem erro de limite. O zero conta como valor e segue para minValue/maxValue.
      if (!valueState || numberValue === null) {
        if (props.required && props.emptyValueIsNull) {
          const message = props.requiredMessage ?? t(i18n, "components.inputs.required");
          setInternalError(message);
          props.onValidation?.(message);
          return;
        }
        // Vazio chega como 0 (padrao) ou null (emptyValueIsNull) na validation.
        const emptyMessage = props.validation ? props.validation(emptyValue === "null" ? null : (numberValue ?? 0)) : null;
        setInternalError(emptyMessage);
        props.onValidation?.(emptyMessage ?? null);
        return;
      }
      if (props.minValue !== undefined && numberValue < props.minValue) {
        const message =
          props.minValueMessage ?? t(i18n, "components.inputs.number.min", { min: String(props.minValue).replace(".", decimalSep) });
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.maxValue !== undefined && numberValue > props.maxValue) {
        const message =
          props.maxValueMessage ?? t(i18n, "components.inputs.number.max", { max: String(props.maxValue).replace(".", decimalSep) });
        setInternalError(message);
        props.onValidation?.(message);
        return;
      }
      if (props.validation) {
        const message = props.validation(numberValue);
        setInternalError(message);
        props.onValidation?.(message ?? null);
        return;
      }
      setInternalError(null);
      props.onValidation?.(null);
    },
    [props, i18n, decimals, emptyValue]
  );

  const commitState = React.useCallback(
    (next: NumberState | null) => {
      markTouched();
      stateRef.current = next;
      setState(next);
      setHasInteracted(true);
      const value = stateToValue(next, decimals);
      const numberValue = stateToNumber(next, decimals);
      lastEmittedRef.current = numberValue === null ? "" : String(numberValue);
      props.onExternalChange?.(numberValue);
      props.onChange?.(numberValue);
      if (inputOnChange) {
        inputOnChange({
          target: { value },
          currentTarget: { value }
        } as React.ChangeEvent<HTMLInputElement>);
      }
      if (props.validateOnBlur === false) {
        runValidation(next);
      } else if (
        props.required &&
        numberValue !== null &&
        internalError !== null &&
        internalError === (props.requiredMessage ?? t(i18n, "components.inputs.required"))
      ) {
        // So o erro de "obrigatorio" some ao digitar; o resto da cadeia de validacao roda ao sair do campo (onExit).
        setInternalError(null);
        props.onValidation?.(null);
      }
    },
    [decimals, props, runValidation, inputOnChange, internalError, i18n]
  );

  // Tecla ja tratada no keydown: se o navegador ainda assim alterar o texto (teclado virtual ignora o
  // preventDefault), o onChange so ressincroniza a exibicao, sem aplicar a tecla de novo.
  const keyHandledRef = React.useRef(false);
  // Texto do campo no keydown (o teclado virtual tambem manda keydown "Unidentified" antes de alterar o
  // texto): e a base da diferenca no onChange, mesmo se o formulario escreveu no campo por fora.
  const textBeforeKeyRef = React.useRef<string | null>(null);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    keyHandledRef.current = false;
    textBeforeKeyRef.current = event.currentTarget.value;
    if (props.readOnly || props.enabled === false || inputProps.readOnly) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key;
    if (key === "Tab" || key === "ArrowLeft" || key === "ArrowRight" || key === "Home" || key === "End") {
      return;
    }
    // Teclado virtual/IME: a tecla real chega no onChange (como diferenca de texto).
    if (isUnidentifiedKey(key)) return;

    event.preventDefault();
    keyHandledRef.current = true;

    // Ctrl+A (ou selecao de tudo): a proxima tecla substitui o valor inteiro, como num campo de texto.
    const el = event.currentTarget;
    const allSelected = el.value.length > 0 && el.selectionStart === 0 && el.selectionEnd === el.value.length;
    // P233.D4: caret no meio ou trecho selecionado = edicao sobre o texto exibido (leitura estrita pelo idioma).
    // Tecla que nao edita nada no cursor (Backspace no inicio, Delete no fim) nao faz nada. Edicao que nao muda o
    // valor (tecla nao numerica no meio, apagar o milhar) nao grava, nao emite e nao marca o campo como interagido.
    const atCaret = allSelected ? { kind: "machine" as const } : textAfterKey(el.value, el.selectionStart, el.selectionEnd, key);
    if (atCaret.kind === "noop") return;
    if (atCaret.kind === "edit") {
      const result = applyNumberTextEdit(stateRef.current, el.value, atCaret.text, {
        decimals,
        allowNegative,
        emptyValue,
        decimalSep,
        groupSep: meta.groupSep
      }, atCaret.caret);
      if (result) commitState(result.next);
      return;
    }
    applyKey(key, allSelected);
  };

  // Maquina de teclas (mesma do Flutter, number_state.dart applyKey): usada pelo keydown e pelo onChange.
  const applyKey = (key: string, allSelected: boolean) => {
    const result = applyNumberKey(stateRef.current, key, allSelected, { decimals, allowNegative, emptyValue, decimalSep });
    if (result) commitState(result.next);
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (props.readOnly || props.enabled === false || inputProps.readOnly) return;
    const el = event.currentTarget;
    const newText = el.value;
    const oldText = textBeforeKeyRef.current ?? stateToDisplay(stateRef.current, decimals, decimalSep, groupSep);
    textBeforeKeyRef.current = null;
    if (keyHandledRef.current) {
      keyHandledRef.current = false;
    } else {
      const result = applyNumberTextEdit(stateRef.current, oldText, newText, {
        decimals,
        allowNegative,
        emptyValue,
        decimalSep,
        groupSep: meta.groupSep
      }, el.selectionEnd);
      if (result) commitState(result.next);
    }
    // O campo mostra sempre o estado formatado, com o caret no fim (mesmo se a tecla foi ignorada ou o
    // estado nao mudou: sem isso o texto digitado ficava na tela fora do estado).
    el.value = stateToDisplay(stateRef.current, decimals, decimalSep, groupSep);
    setCaretToEnd(el);
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    if (props.readOnly || props.enabled === false || inputProps.readOnly) return;
    const text = event.clipboardData.getData("text");
    if (!text) return;
    event.preventDefault();
    const parsed = parseLocaleNumberText(text, decimals, allowNegative, decimalSep, meta.groupSep);
    commitState(parsed);
  };

  const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    if ((props.validateOnBlur ?? true) || hasInteracted) {
      runValidation(state);
    }
    inputProps.onBlur?.(event);
    props.onExit?.();
  };

  const handleFocus = () => {
    props.onEnter?.();
  };

  const handleClear = () => {
    if (!inputRef.current) return;
    const next = emptyValue === "null"
      ? null
      : { negative: false, intDigits: "0", decDigits: "", hasDecimal: false };
    commitState(next);
    inputRef.current.value = stateToDisplay(next, decimals, decimalSep, groupSep);
    setCaretToEnd(inputRef.current);
    props.onClear?.();
  };

  React.useEffect(() => {
    if (!inputRef.current) return;
    inputRef.current.value = displayValue;
    setCaretToEnd(inputRef.current);
  }, [displayValue]);

  const isDisabled = props.enabled === false || props.readOnly || inputProps.readOnly;
  // O X so aparece com texto, mas o espaco dele fica sempre reservado (o texto do campo nao anda).
  const clearEnabled = (props.clearButton ?? true) && !isDisabled;
  const canShowClear = clearEnabled && isFilled;
  const iconButtonsCount = props.iconButtons?.length ?? 0;
  const hasSuffix = clearEnabled || iconButtonsCount > 0;
  const paddingLeft = props.prefixIcon ? "pl-10" : "px-3";
  const paddingRight = hasSuffix ? "pr-10" : "pr-3";
  const baseClass =
    "peer h-11 w-full rounded-md text-sm text-[var(--sg-input-fg,hsl(var(--foreground)))] caret-[var(--sg-input-fg,hsl(var(--foreground)))] placeholder-transparent disabled:text-[var(--sg-input-disabled-fg,hsl(var(--muted-foreground)))] disabled:bg-[var(--sg-input-disabled-bg,hsl(var(--muted)))] focus:outline-none text-right";
  const hasError = Boolean(props.error ?? internalError);
  const errorId = `${props.id}-error`;
  const consumerDescribedBy = restInputProps["aria-describedby"];
  const ariaDescribedBy = hasError
    ? Array.from(new Set([...(consumerDescribedBy ?? "").split(/\s+/).filter(Boolean), errorId])).join(" ")
    : consumerDescribedBy;
  const borderClass = (props.withBorder ?? true) || hasError
    ? hasError
      ? "border border-[hsl(var(--destructive))] shadow-sm focus:border-[hsl(var(--destructive))] focus:ring-2 focus:ring-[hsl(var(--destructive)/0.25)]"
      : "border border-border shadow-sm focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--primary)/0.25)]"
    : "border border-transparent";
  const bgClass = props.filled
    ? "bg-muted/40"
    : "bg-[var(--sg-input-bg,hsl(var(--background)))]";
  const finalClass = [
    baseClass,
    borderClass,
    bgClass,
    paddingLeft,
    paddingRight,
    "pt-4 pb-1",
    "leading-[1.2]"
  ].join(" ");

  let resolvedBorderRadius: string | undefined;
  if (props.borderRadius !== undefined) {
    resolvedBorderRadius =
      typeof props.borderRadius === "number"
        ? `${props.borderRadius}px`
        : props.borderRadius;
  }

  const prefixPaddingStyle = prefixText
    ? `calc(${prefixWidth}px + 0.75rem${props.prefixIcon ? " + 0.75rem" : ""})`
    : undefined;
  const labelLeftStyle = prefixPaddingStyle ?? (props.prefixIcon ? "2.5rem" : "0.75rem");
  const iconButtonsPadding = iconButtonsCount > 0 ? `${iconButtonsCount * 1.5}rem` : "0rem";
  const baseRightPadding = clearEnabled ? "2rem" : "0.75rem";
  const suffixActionGap = suffixText && hasSuffix ? "0.375rem" : "0rem";
  const suffixPaddingStyle = suffixText
    ? `calc(${suffixWidth}px + ${baseRightPadding} + ${iconButtonsPadding} + ${suffixActionGap})`
    : hasSuffix
      ? `calc(${baseRightPadding} + ${iconButtonsPadding})`
      : undefined;
  const clearRightStyle = suffixText && suffixWidth
    ? `calc(${suffixWidth}px + ${suffixActionGap})`
    : undefined;

  return (
    <div style={{ width: props.width ?? "100%" }}>
      <div className="relative">
        {prefixText ? (
          <span
            ref={prefixRef}
            className="pointer-events-none absolute left-0 top-0 z-10 flex h-11 items-center rounded-l-md border border-border bg-muted/40 px-3 text-xs leading-none text-foreground/70"
          >
            {prefixText}
          </span>
        ) : null}
        {props.prefixIcon ? (
          <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-foreground/60">
            {props.prefixIcon}
          </span>
        ) : null}
        <input
          id={props.id}
          type={props.type ?? "text"}
          placeholder={placeholder}
          className={props.className ?? finalClass}
          style={{
            borderRadius: resolvedBorderRadius,
            paddingLeft: prefixPaddingStyle,
            paddingRight: suffixPaddingStyle,
            ...(prefixText ? { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeftWidth: 0 } : {}),
            ...(suffixText ? { borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0 } : {}),
            ...(inputProps.style ?? {})
          }}
          inputMode={props.textInputType ?? "decimal"}
          readOnly={props.readOnly}
          disabled={props.enabled === false}
          {...restInputProps}
          aria-describedby={ariaDescribedBy}
          aria-required={props.required ? true : restInputProps["aria-required"]}
          aria-invalid={hasError ? true : restInputProps["aria-invalid"]}
          ref={mergeRefs(inputRef, (inputProps as { ref?: React.Ref<HTMLInputElement> })?.ref)}
          onKeyDown={handleKeyDown}
          onKeyUp={(event) => {
            keyHandledRef.current = false;
            textBeforeKeyRef.current = null;
            restInputProps.onKeyUp?.(event);
          }}
          onChange={handleChange}
          onPaste={handlePaste}
          onBlur={handleBlur}
          onFocus={handleFocus}
        />
        {suffixText ? (
          <span
            ref={suffixRef}
            className="pointer-events-none absolute right-0 top-0 z-10 flex h-11 items-center rounded-r-md border border-border bg-muted/40 px-3 text-xs leading-none text-foreground/70"
          >
            {suffixText}
          </span>
        ) : null}
        <label
          htmlFor={props.id}
          className={[
            "absolute z-10 bg-[var(--sg-input-bg,hsl(var(--background)))] px-1 transition-all",
            isFilled ? "-top-2 text-xs" : "top-3 text-sm",
            hasError
              ? "text-[hsl(var(--destructive))]"
              : isFilled
                ? "text-[hsl(var(--primary))]"
                : "text-foreground/60",
            hasError
              ? "peer-focus:-top-2 peer-focus:text-xs peer-focus:text-[hsl(var(--destructive))]"
              : "peer-focus:-top-2 peer-focus:text-xs peer-focus:text-[hsl(var(--primary))]",
            props.labelClassName ?? ""
          ].join(" ")}
          style={{ left: labelLeftStyle }}
        >
          <span>{labelText}</span>
          {props.required ? (
            <span className="ml-1 text-[hsl(var(--destructive))]" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
        {hasSuffix ? (
          <span
            className="absolute right-2 top-1/2 z-20 flex -translate-y-1/2 items-center gap-1"
            style={clearRightStyle ? { right: clearRightStyle } : undefined}
          >
            {clearEnabled ? (
              isFilled ? (
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={handleClear}
                className="rounded px-1 text-xs text-foreground/60 hover:text-foreground"
                aria-label={t(i18n, "components.actions.clear")}
              >
                <X size={16} />
              </button>
              ) : (
                <span aria-hidden="true" className="inline-block w-6" />
              )
            ) : null}
            {props.iconButtons?.map((node, index) => (
              <span key={index}>{node}</span>
            ))}
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <ErrorText id={errorId} message={props.error ?? internalError ?? undefined} />
      </div>
    </div>
  );
}

export function SgInputCurrency(props: SgInputCurrencyProps) {
  const i18n = useComponentsI18n();
  const { control, name, register, rules, defaultValue: directDefault, ...restNoDefault } = props;
  // P243.F4.T26: `defaultValue` direto e a fonte do `inputProps.defaultValue` (o de `inputProps` vence); com `control` o formulario manda.
  const rest: typeof restNoDefault =
    directDefault != null && restNoDefault.inputProps?.value === undefined &&
    !(control && name && !register)
      ? {
          ...restNoDefault,
          inputProps: {
            ...restNoDefault.inputProps,
            defaultValue: restNoDefault.inputProps?.defaultValue ?? directDefault
          }
        }
      : restNoDefault;
  const resolvedRules = mergeRequiredRule(
    rules,
    rest.required && rest.emptyValueIsNull,
    rest.requiredMessage ?? t(i18n, "components.inputs.required")
  );

  if (name && register) {
    const reg = register(name, resolvedRules);
    return (
      <SgInputCurrencyBase
        {...rest}
        onExternalChange={(value) => {
          reg.onChange({ target: { name, value } });
        }}
        inputProps={{
          ...rest.inputProps,
          name,
          ref: mergeRefs(reg.ref, (rest.inputProps as { ref?: React.Ref<HTMLInputElement> })?.ref),
          onBlur: (event) => {
            reg.onBlur(event);
            rest.inputProps?.onBlur?.(event);
          }
        }}
      />
    );
  }

  if (control && name) {
    return (
      <Controller
        name={name}
        control={control}
        rules={resolvedRules}
        render={({
          field,
          fieldState
        }: {
          field: ControllerRenderProps<FieldValues, string>;
          fieldState: ControllerFieldState;
        }) => (
          <SgInputCurrencyBase
            {...rest}
            externalValue={field.value}
            onExternalChange={(value) => field.onChange(value)}
            error={resolveFieldError(rest.error, fieldState.error?.message)}
            inputProps={{
              ...rest.inputProps,
              onBlur: (event) => {
                field.onBlur();
                rest.inputProps?.onBlur?.(event);
              }
            }}
          />
        )}
      />
    );
  }

  return <SgInputCurrencyBase {...rest} followDefault />;
}

// Backward compatibility aliases.
export const SgCurrencyEdit = SgInputCurrency;
export type SgCurrencyEditProps = SgInputCurrencyProps;

