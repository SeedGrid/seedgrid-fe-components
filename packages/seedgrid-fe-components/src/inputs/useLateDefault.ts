"use client";

import React from "react";

/**
 * `defaultValue` que chega (ou muda) DEPOIS da montagem (P243.F4.T10, D15/D17).
 *
 * O campo nao controlado preenche sempre que a tela abre, com o valor imediato ou tardio. Enquanto o campo esta
 * INTOCADO, o novo default e reaplicado (`apply`); depois que o usuario digita/altera (`markTouched`), o default
 * tardio nao sobrescreve mais. Reaplicar nunca dispara `onChange`: e o valor padrao, nao uma edicao.
 *
 * - `enabled: false` desliga a reaplicacao (campo controlado por `value`/formulario: quem manda e o valor externo).
 * - `same` compara o default novo com o anterior (padrao `Object.is`); use para listas/objetos recriados a cada render.
 * - O default so e reaplicado quando MUDA: reenviar o mesmo valor nao refaz nada.
 */
export function useLateDefault<T>(
  defaultValue: T,
  apply: (next: T) => void,
  options?: { enabled?: boolean; same?: (a: T, b: T) => boolean }
): () => void {
  const touchedRef = React.useRef(false);
  const previousRef = React.useRef(defaultValue);
  const applyRef = React.useRef(apply);
  applyRef.current = apply;
  const sameRef = React.useRef(options?.same ?? Object.is);
  sameRef.current = options?.same ?? Object.is;
  const enabled = options?.enabled ?? true;

  React.useEffect(() => {
    if (sameRef.current(previousRef.current, defaultValue)) return;
    previousRef.current = defaultValue;
    if (!enabled || touchedRef.current) return;
    applyRef.current(defaultValue);
  });

  return React.useCallback(() => {
    touchedRef.current = true;
  }, []);
}
