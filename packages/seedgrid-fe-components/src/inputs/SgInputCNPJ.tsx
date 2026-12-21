"use client";

import React from "react";
import { SgInputText, SgValueMaskContext, type SgInputTextProps } from "./SgInputText";
import { resolveFieldError } from "../rhf";
import { maskCnpj } from "../masks";
import { isValidCnpj } from "../validators";
import { t, useComponentsI18n } from "../i18n";
import { defaultPublicaCnpjFetch } from "./publicaCnpj";

export type SgInputCNPJProps = Omit<SgInputTextProps, "inputProps" | "error"> & {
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
  validateWithPublicaCnpj?: boolean;
  publicaCnpjErrorMessage?: string;
  publicaCnpjFetch?: (cnpj: string) => Promise<unknown | null>;
  onPublicaCnpjResult?: (data: unknown | null) => void;
  onPublicaCnpjError?: (error: unknown) => void;
};

function onlyAlnumUpper(value: string) {
  return value.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
}

function onlyDigits(value: string) {
  return value.replace(/\D/g, "");
}

export function SgInputCNPJ(props: SgInputCNPJProps) {
  const i18n = useComponentsI18n();
  const {
    required,
    requiredMessage,
    lengthMessage,
    invalidMessage,
    validateOnBlur,
    error,
    validation,
    onValidation: _onValidation,
    validateWithPublicaCnpj,
    publicaCnpjErrorMessage,
    publicaCnpjFetch,
    onPublicaCnpjResult,
    onPublicaCnpjError,
    ...rest
  } = props;
  const [internalError, setInternalError] = React.useState<string | null>(null);
  const lastValidatedCnpjRef = React.useRef<string | null>(null);
  const lastPublicaFoundRef = React.useRef<boolean | null>(null);
  const inFlightRef = React.useRef<{ digits: string; display: boolean } | null>(null);

  const runValidation = React.useCallback(
    async (value: string, display: boolean = true) => {
      // P210.L: erro NOVO so aparece ao sair do campo (display=false durante a digitacao); o leitor de tela
      // fala o role=alert inserido no blur, nao o inserido a cada tecla (engolido pelo eco do caractere).
      const publish = (message: string | null) => {
        if (message === null || display) setInternalError(message);
        props.onValidation?.(message);
      };
      const raw = onlyAlnumUpper(value);
      // P210.L: valor mudou com consulta em andamento: a resposta antiga sera descartada.
      if (inFlightRef.current && inFlightRef.current.digits !== onlyDigits(raw)) inFlightRef.current = null;
      if (!raw && !required) {
        publish(null);
        return;
      }
      if (!raw && required) {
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
      if (raw.length !== 14) {
        const message = lengthMessage ?? t(i18n, "components.inputs.cnpj.length");
        publish(message);
        return;
      }
      if (!isValidCnpj(value)) {
        const message = invalidMessage ?? t(i18n, "components.inputs.cnpj.invalid");
        publish(message);
        return;
      }
      if (validateWithPublicaCnpj && !/[A-Z]/.test(raw)) {
        const digits = onlyDigits(raw);
        if (digits.length === 14) {
          if (lastValidatedCnpjRef.current === digits) {
            const message = publicaCnpjErrorMessage ?? invalidMessage ?? t(i18n, "components.inputs.cnpj.invalid");
            if (lastPublicaFoundRef.current === false) {
              publish(message);
            } else {
              publish(null);
            }
            return;
          }
          // P210.L: blur antes da resposta nao dispara 2a consulta; so promove o resultado a "exibir".
          if (inFlightRef.current?.digits === digits) {
            inFlightRef.current.display = inFlightRef.current.display || display;
            if (display) setInternalError(null);
            return;
          }
          const flight = { digits, display };
          if (display) setInternalError(null);
          inFlightRef.current = flight;
          try {
            const checker = publicaCnpjFetch ?? defaultPublicaCnpjFetch;
            const data = await checker(digits);
            if (inFlightRef.current !== flight) return;
            lastValidatedCnpjRef.current = digits;
            lastPublicaFoundRef.current = Boolean(data);
            onPublicaCnpjResult?.(data);
            if (!data) {
              const message = publicaCnpjErrorMessage ?? invalidMessage ?? t(i18n, "components.inputs.cnpj.invalid");
              if (flight.display) setInternalError(message);
              props.onValidation?.(message);
              return;
            }
          } catch (err) {
            if (inFlightRef.current !== flight) return;
            onPublicaCnpjError?.(err);
          } finally {
            if (inFlightRef.current === flight) inFlightRef.current = null;
          }
        }
      }
      publish(null);
    },
    [
      i18n,
      required,
      requiredMessage,
      lengthMessage,
      invalidMessage,
      validation,
      props,
      validateWithPublicaCnpj,
      publicaCnpjErrorMessage,
      publicaCnpjFetch,
      onPublicaCnpjResult,
      onPublicaCnpjError
    ]
  );

  const shouldValidateOnBlur = validateOnBlur ?? true;

  const inputProps = {
    ...rest.inputProps,
    inputMode: rest.inputProps?.inputMode ?? "text",
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      event.target.value = maskCnpj(event.target.value);
      runValidation(event.currentTarget.value, !shouldValidateOnBlur || internalError !== null);
      rest.inputProps?.onChange?.(event);
    }
  };

  const onBlur = inputProps.onBlur;

  return (
    <SgValueMaskContext.Provider value={{ mask: maskCnpj }}>
      <SgInputText
        {...rest}
        required={required}
        requiredMessage={requiredMessage}
        maxLength={rest.maxLength ?? 18}
        error={resolveFieldError(error, internalError ?? undefined)}
        onClear={() => {
          inFlightRef.current = null;
          setInternalError(null);
          props.onValidation?.(null);
          lastValidatedCnpjRef.current = null;
          lastPublicaFoundRef.current = null;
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
