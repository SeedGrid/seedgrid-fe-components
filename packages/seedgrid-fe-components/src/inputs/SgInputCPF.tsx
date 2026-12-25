"use client";

import React from "react";
import { SgInputText, SgValueMaskContext, type SgInputTextProps } from "./SgInputText";
import { resolveFieldError } from "../rhf";
import { maskCpf } from "../masks";
import { isValidCpf } from "../validators";
import { t, useComponentsI18n } from "../i18n";
import { reportInvalid, useFieldValidity, withFieldRules } from "./fieldValidity";

export type SgInputCPFProps = Omit<SgInputTextProps, "inputProps" | "error"> & {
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

export function SgInputCPF(props: SgInputCPFProps) {
  const i18n = useComponentsI18n();
  // onValidation fica so aqui: repassado ao SgInputText, o consumidor recebia `null` (validacao interna do SgInputText)
  // e depois a mensagem (a do CPF) a cada blur.
  const { required, requiredMessage, lengthMessage, invalidMessage, validateOnBlur, error, validation, onValidation: _onValidation, ...rest } = props;
  const [internalError, setInternalError] = React.useState<string | null>(null);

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
      if (digits.length !== 11) return lengthMessage ?? t(i18n, "components.inputs.cpf.length");
      if (!isValidCpf(value)) return invalidMessage ?? t(i18n, "components.inputs.cpf.invalid");
      return null;
    },
    [i18n, required, requiredMessage, lengthMessage, invalidMessage, validation]
  );
  const { ref: validityRef, syncValidity, isInactive } = useFieldValidity(rest.inputProps?.ref, computeMessage,
    props.enabled === false || !!props.readOnly || !!props.inputProps?.readOnly || !!props.inputProps?.disabled
  );

  const runValidation = React.useCallback(
    (value: string, display: boolean = true) => {
      // P210.K: erro NOVO so aparece ao sair do campo (display=false durante a digitacao); o leitor de tela
      // fala o role=alert inserido no blur, e nao o inserido a cada tecla (engolido pelo eco do caractere).
      const message = computeMessage(value);
      syncValidity();
      if (message === null || display) setInternalError(message);
      props.onValidation?.(message);
    },
    [computeMessage, syncValidity, props]
  );

  const shouldValidateOnBlur = validateOnBlur ?? true;

  const inputProps = {
    ...rest.inputProps,
    inputMode: rest.inputProps?.inputMode ?? "numeric",
    ref: validityRef,
    onInvalid: (event: React.FormEvent<HTMLInputElement>) => {
      reportInvalid(event, computeMessage, setInternalError);
      rest.inputProps?.onInvalid?.(event);
    },
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      event.target.value = maskCpf(event.target.value);
      runValidation(event.currentTarget.value, !shouldValidateOnBlur || internalError !== null);
      rest.inputProps?.onChange?.(event);
    }
  };

  const onBlur = inputProps.onBlur;

  return (
    <SgValueMaskContext.Provider value={{ mask: maskCpf }}>
      <SgInputText
        {...rest}
        required={required}
        requiredMessage={requiredMessage}
        maxLength={rest.maxLength ?? 18}
        rules={withFieldRules(rest.rules, { required, requiredMessage: requiredMessage ?? t(i18n, "components.inputs.required"), compute: computeMessage, isInactive })}
        error={resolveFieldError(error, internalError ?? undefined)}
        onClear={() => {
          setInternalError(null);
          props.onValidation?.(null);
          rest.onClear?.();
        }}
        inputProps={{
          ...inputProps,
          onBlur: (event) => {
            if (shouldValidateOnBlur) runValidation(event.currentTarget.value);
            onBlur?.(event);
          }
        }}
      />
    </SgValueMaskContext.Provider>
  );
}
