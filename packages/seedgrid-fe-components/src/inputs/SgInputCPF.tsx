"use client";

import React from "react";
import { SgInputText, SgValueMaskContext, type SgInputTextProps } from "./SgInputText";
import { resolveFieldError } from "../rhf";
import { maskCpf } from "../masks";
import { isValidCpf } from "../validators";
import { t, useComponentsI18n } from "../i18n";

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

  const runValidation = React.useCallback(
    (value: string, display: boolean = true) => {
      // P210.K: erro NOVO so aparece ao sair do campo (display=false durante a digitacao); o leitor de tela
      // fala o role=alert inserido no blur, e nao o inserido a cada tecla (engolido pelo eco do caractere).
      const publish = (message: string | null) => {
        if (message === null || display) setInternalError(message);
        props.onValidation?.(message);
      };
      const digits = onlyDigits(value);
      if (!digits && !required) {
        publish(null);
        return;
      }
      if (!digits && required) {
        const message = requiredMessage ?? t(i18n, "components.inputs.required");
        publish(message);
        return;
      }
      if (validation) {
        const message = validation(value);
        if (message) {
          publish(message);
          return;
        }
      }
      if (digits.length !== 11) {
        const message = lengthMessage ?? t(i18n, "components.inputs.cpf.length");
        publish(message);
        return;
      }
      if (!isValidCpf(value)) {
        const message = invalidMessage ?? t(i18n, "components.inputs.cpf.invalid");
        publish(message);
        return;
      }
      publish(null);
    },
    [i18n, required, requiredMessage, lengthMessage, invalidMessage, validation, props]
  );

  const shouldValidateOnBlur = validateOnBlur ?? true;

  const inputProps = {
    ...rest.inputProps,
    inputMode: rest.inputProps?.inputMode ?? "numeric",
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
