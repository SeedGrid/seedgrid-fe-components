"use client";

import React from "react";
import { SgInputText, type SgInputTextProps } from "./SgInputText";
import { resolveFieldError } from "../rhf";
import { t, useComponentsI18n } from "../i18n";
import { useDarkFlag } from "../gadgets/clock/themes/useDarkFlag";
import { formatLocalizedDate } from "./dateTimeLogic";

export type SgInputDateProps = Omit<SgInputTextProps, "type"> & {
  /** Disparado ao receber foco — padrão seedgrid. */
  onEnter?: () => void;
  /** Disparado ao perder o foco (após validação) — padrão seedgrid. */
  onExit?: () => void;
  minDate?: string | Date;
  maxDate?: string | Date;
  alwaysFloat?: boolean;
};

function toDateValue(value?: string | Date) {
  if (!value) return undefined;
  if (typeof value === "string") return value;
  return value.toISOString().slice(0, 10);
}

function formatDateDisplay(value: string | Date | undefined, locale: string) {
  const iso = toDateValue(value);
  if (!iso) return "";
  const [year, month, day] = iso.slice(0, 10).split("-");
  if (!year || !month || !day) return iso;
  return formatLocalizedDate(Number(year), Number(month), Number(day), locale);
}

function parseDateValue(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

/**
 * Teto do widget quando o consumidor nao informa `maxDate`.
 *
 * O <input type="date"> aceita ano de ate 6 digitos (o calendario do HTML vai ate
 * 275760), entao sem `max` o campo aceita "202699" no lugar de "2026". Com um `max`
 * de ano de 4 digitos o navegador contem o segmento em 4.
 *
 * Vale so' para o atributo HTML: a validacao continua usando os limites que o
 * consumidor pediu, para nenhuma mensagem de erro citar um 31/12/9999 que ninguem
 * escolheu.
 */
const WIDGET_MAX_DATE = "9999-12-31";

export function SgInputDate(props: SgInputDateProps) {
  const i18n = useComponentsI18n();
  const isDark = useDarkFlag();
  const {
    minDate,
    maxDate,
    inputProps,
    alwaysFloat,
    required,
    requiredMessage,
    validateOnBlur,
    validation,
    onValidation,
    error,
    ...rest
  } = props;
  const showStaticLabel = true;
  const labelText = rest.labelText ?? rest.label ?? "";
  const [internalError, setInternalError] = React.useState<string | null>(null);
  const hasError = Boolean(error ?? internalError);
  const [hasInteracted, setHasInteracted] = React.useState(false);
  const minDateValue = toDateValue(minDate);
  const maxDateValue = toDateValue(maxDate);

  const runValidation = React.useCallback(
    (value: string) => {
      if (!value && !required) {
        setInternalError(null);
        onValidation?.(null);
        return;
      }
      if (!value && required) {
        const message = requiredMessage ?? t(i18n, "components.inputs.required");
        setInternalError(message);
        onValidation?.(message);
        return;
      }
      const customMessage = validation?.(value) ?? null;
      if (customMessage) {
        setInternalError(customMessage);
        onValidation?.(customMessage);
        return;
      }
      const parsed = parseDateValue(value);
      if (!parsed) {
        const message = t(i18n, "components.inputs.date.invalid");
        setInternalError(message);
        onValidation?.(message);
        return;
      }
      const min = minDateValue ? parseDateValue(minDateValue) : null;
      const max = maxDateValue ? parseDateValue(maxDateValue) : null;
      if (min && parsed < min || max && parsed > max) {
        const minLabel = formatDateDisplay(minDateValue, i18n.locale);
        const maxLabel = formatDateDisplay(maxDateValue, i18n.locale);
        const message =
          minLabel && maxLabel
            ? t(i18n, "components.inputs.date.range", { min: minLabel, max: maxLabel })
            : minLabel
              ? t(i18n, "components.inputs.date.min", { min: minLabel })
              : t(i18n, "components.inputs.date.max", { max: maxLabel });
        setInternalError(message);
        onValidation?.(message);
        return;
      }
      setInternalError(null);
      onValidation?.(null);
    },
    [i18n, maxDateValue, minDateValue, onValidation, required, requiredMessage, validation]
  );

  const mergedInputProps: React.InputHTMLAttributes<HTMLInputElement> = {
    ...inputProps,
    // Obrigatoriedade para o leitor de tela; `required` nativo nao: dispararia a validacao do navegador (P243.F4.T18).
    "aria-required": required ? true : inputProps?.["aria-required"],
    placeholder: showStaticLabel ? " " : (inputProps?.placeholder ?? rest.hintText ?? labelText),
    min: minDateValue,
    max: maxDateValue ?? WIDGET_MAX_DATE,
    readOnly: inputProps?.readOnly,
    onChange: (event) => {
      setHasInteracted(true);
      if (validateOnBlur === false || internalError) {
        runValidation(event.currentTarget.value);
      }
      inputProps?.onChange?.(event);
    },
    onBlur: (event) => {
      if ((validateOnBlur ?? true) || hasInteracted) {
        runValidation(event.currentTarget.value);
      }
      inputProps?.onBlur?.(event);
    }
  };

  const inputClassName = (() => {
    if (mergedInputProps.className) return mergedInputProps.className;
    const hasError = Boolean(error ?? internalError);
    const elevationClass = props.elevation === "none"
      ? ""
      : props.elevation === "md"
        ? "shadow-md"
        : props.elevation === "lg"
          ? "shadow-lg"
          : "shadow-sm";
    const baseClass =
      "peer h-11 w-full rounded-md bg-[var(--sg-input-bg,hsl(var(--background)))] text-[var(--sg-input-fg,hsl(var(--foreground)))] caret-[var(--sg-input-fg,hsl(var(--foreground)))] pl-3 pr-7 py-2.5 text-sm placeholder-transparent focus:outline-none";
    const borderClass = hasError
      ? "border border-[hsl(var(--destructive))] focus:border-[hsl(var(--destructive))] focus:ring-2 focus:ring-[hsl(var(--destructive)/0.25)]"
      : "border border-border focus:border-[hsl(var(--primary))] focus:ring-2 focus:ring-[hsl(var(--primary)/0.25)]";
    return [baseClass, borderClass, elevationClass].filter(Boolean).join(" ");
  })();

  const wrapperClassName = [
    showStaticLabel ? "relative" : "",
    isDark ? "sg-date-dark" : "sg-date-light"
  ].filter(Boolean).join(" ");

  return (
    <div className={wrapperClassName}>
      <style>{`
        input[type="date"]::-webkit-calendar-picker-indicator {
          cursor: pointer;
        }
        .sg-date-dark input[type="date"] {
          color-scheme: dark;
        }
        .sg-date-light input[type="date"] {
          color-scheme: light;
        }
      `}</style>
      {showStaticLabel && labelText ? (
        // Rotulo so' visual: o nome acessivel vem do UNICO <label for> (o interno sr-only do SgInputText, id `${id}-label`).
        // Um segundo <label for> para o mesmo input duplicaria o nome acessivel (P243.F4.T8).
        <span
          aria-hidden="true"
          data-sg-visual-label
          className={[
            "pointer-events-none absolute left-3 top-0 z-10 -translate-y-1/2 bg-[var(--sg-input-bg,hsl(var(--background)))] px-1 text-[11px] font-medium leading-none",
            hasError ? "text-[hsl(var(--destructive))]" : "text-foreground/70"
          ].join(" ")}
        >
          {labelText}
          {required ? (
            <span className="ml-1 text-[hsl(var(--destructive))]">*</span>
          ) : null}
        </span>
      ) : null}
      <SgInputText
        {...rest}
        type="date"
        error={resolveFieldError(error, internalError ?? undefined)}
        inputProps={mergedInputProps}
        className={inputClassName}
        labelClassName={showStaticLabel ? "sr-only" : undefined}
        onClear={() => {
          setInternalError(null);
          onValidation?.(null);
          rest.onClear?.();
        }}
      />
    </div>
  );
}





