"use client";

import React from "react";
import { SgInputText, SgValueMaskContext, type SgInputTextProps } from "./SgInputText";
import { resolveFieldError } from "../rhf";
import { maskPhone, maskPhoneInput, stripPhoneDdi } from "../masks";
import { t, useComponentsI18n } from "../i18n";
import { reportInvalid, useFieldValidity, withFieldRules } from "./fieldValidity";

export type SgInputPhoneProps = Omit<SgInputTextProps, "inputProps" | "error"> & {
  /** Disparado ao receber foco — padrão seedgrid. */
  onEnter?: () => void;
  /** Disparado ao perder o foco (após validação) — padrão seedgrid. */
  onExit?: () => void;
  inputProps?: React.InputHTMLAttributes<HTMLInputElement> & {
    ref?: React.Ref<HTMLInputElement>;
  };
  error?: string;
  required?: boolean;
  requiredMessage?: string;
  lengthMessage?: string;
  invalidMessage?: string;
  validation?: (value: string) => string | null;
  onValidation?: (message: string | null) => void;
  validateOnBlur?: boolean;
};

function onlyDigits(value: string) {
  return value.replace(/\D/g, "");
}

export function SgInputPhone(props: Readonly<SgInputPhoneProps>) {
  const i18n = useComponentsI18n();
  const {
    required,
    requiredMessage,
    lengthMessage,
    invalidMessage,
    validateOnBlur,
    error,
    validation,
    onClear,
    inputProps,
    onValidation: _onValidation,
    ...rest
  } = props;
  const [internalError, setInternalError] = React.useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = React.useState(false);
  const previousValue = React.useRef("");

  // P210 (validade): a mensagem e calculada sempre, tenha ou nao que aparecer; ela alimenta o setCustomValidity do
  // <input> (bloqueia o envio do <form>) e o rules.validate do react-hook-form.
  const computeMessage = React.useCallback(
    (value: string): string | null => {
      const digits = onlyDigits(value);
      if (!digits) return required ? (requiredMessage ?? t(i18n, "components.inputs.required")) : null;
      if (validation) {
        const message = validation(value);
        if (message) return message;
      }
      if (digits.length !== 10 && digits.length !== 11) return lengthMessage ?? invalidMessage ?? t(i18n, "components.inputs.phone.invalid");
      return null;
    },
    [i18n, required, requiredMessage, lengthMessage, invalidMessage, validation]
  );
  const { ref: validityRef, syncValidity, isInactive } = useFieldValidity(inputProps?.ref, computeMessage,
    props.enabled === false || !!props.readOnly || !!props.inputProps?.readOnly || !!props.inputProps?.disabled
  );

  const runValidation = React.useCallback(
    (value: string, display: boolean = true) => {
      // P210.L: erro NOVO so aparece ao sair do campo (display=false durante a digitacao); o leitor de tela
      // fala o role=alert inserido no blur, nao o inserido a cada tecla (engolido pelo eco do caractere).
      const message = computeMessage(value);
      syncValidity();
      if (message === null || display) setInternalError(message);
      props.onValidation?.(message);
    },
    [computeMessage, syncValidity, props]
  );

  // P210: a mascara nao anuncia o formato esperado; uma dica so para leitor de tela, ligada por aria-describedby
  // (combinada com a do consumidor, nunca sobrescrita). Grupo h: cobre celular e fixo.
  const formatHintId = `${props.id}-format`;
  const describedBy = Array.from(new Set([...(inputProps?.["aria-describedby"] ?? "").split(/\s+/).filter(Boolean), formatHintId])).join(" ");

  const mergedInputProps: React.InputHTMLAttributes<HTMLInputElement> & { ref?: React.Ref<HTMLInputElement> } = {
    ...inputProps,
    "aria-describedby": describedBy,
    inputMode: inputProps?.inputMode ?? "numeric",
    ref: validityRef,
    onInvalid: (event: React.FormEvent<HTMLInputElement>) => {
      reportInvalid(event, computeMessage, setInternalError);
      inputProps?.onInvalid?.(event);
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      setHasInteracted(true);
      event.target.value = maskPhoneInput(event.target.value, previousValue.current);
      previousValue.current = event.target.value;
      runValidation(event.currentTarget.value, !(validateOnBlur ?? true) || internalError !== null);
      inputProps?.onChange?.(event);
    },
    onBlur: (event) => {
      if ((validateOnBlur ?? true) || hasInteracted) {
        runValidation(event.currentTarget.value);
      }
      inputProps?.onBlur?.(event);
    }
  };

  return (
    <SgValueMaskContext.Provider value={{ mask: maskPhone, normalize: stripPhoneDdi, maskInput: maskPhoneInput }}>
      <span id={formatHintId} className="sr-only">{t(i18n, "components.inputs.phoneFormatHint", { mobile: "(00) 00000-0000", landline: "(00) 0000-0000" })}</span>
      <SgInputText
        {...rest}
        required={required}
        requiredMessage={requiredMessage}
        rules={withFieldRules(rest.rules, { required, requiredMessage: requiredMessage ?? t(i18n, "components.inputs.required"), compute: computeMessage, isInactive })}
        error={resolveFieldError(error, internalError ?? undefined)}
        textInputType={props.textInputType ?? "numeric"}
        onClear={() => {
          setInternalError(null);
          props.onValidation?.(null);
          onClear?.();
        }}
        inputProps={mergedInputProps}
      />
    </SgValueMaskContext.Provider>
  );
}
