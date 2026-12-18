"use client";

import React from "react";

/**
 * Roving tabindex para listbox (padrao APG): UM Tab stop por listbox. Os itens sao os filhos
 * `[role="option"]` do elemento apontado por `listRef`, na mesma ordem de `items`.
 * (P210.M - variante candidata para teste com NVDA.)
 */
export type RovingItem = { key: string | number; enabled: boolean };

export function useRovingListbox(items: RovingItem[], selectedKeys: Set<string | number>) {
  const listRef = React.useRef<HTMLUListElement | null>(null);
  const [activeKey, setActiveKey] = React.useState<string | number | null>(null);
  const restoreKeyRef = React.useRef<string | number | null>(null);

  const tabStopIndex = React.useMemo(() => {
    if (activeKey !== null) {
      const active = items.findIndex((entry) => entry.key === activeKey && entry.enabled);
      if (active >= 0) return active;
    }
    const selected = items.findIndex((entry) => entry.enabled && selectedKeys.has(entry.key));
    if (selected >= 0) return selected;
    return items.findIndex((entry) => entry.enabled);
  }, [activeKey, items, selectedKeys]);

  const focusIndex = React.useCallback((index: number) => {
    const nodes = listRef.current?.querySelectorAll<HTMLElement>('[role="option"]');
    nodes?.[index]?.focus();
  }, []);

  // Depois de reordenar por teclado o <li> pode ser remontado (e, com `source` controlado, so muda quando o pai
  // atualiza, talvez em outro tick): a chave pendente fica ate o efeito achar o item E o foco ter se perdido
  // (body). Sai quando outro item recebe foco ou apos 2s (rede de seguranca contra pendencia velha).
  React.useEffect(() => {
    const key = restoreKeyRef.current;
    if (key === null) return;
    const index = items.findIndex((entry) => entry.key === key);
    if (index < 0) return;
    const nodes = listRef.current?.querySelectorAll<HTMLElement>('[role="option"]');
    const node = nodes?.[index];
    if (!node) return;
    const doc = node.ownerDocument;
    const active = doc.activeElement;
    const focusLost = !active || active === doc.body || !active.isConnected;
    // Nao limpa quando o item ja tem o foco: o pai controlado pode ainda nao ter reordenado (render antecipado).
    if (node !== active && focusLost) {
      restoreKeyRef.current = null;
      node.focus();
    }
  });

  const restoreFocusTo = React.useCallback((key: string | number) => {
    restoreKeyRef.current = key;
    setActiveKey(key);
    setTimeout(() => {
      if (restoreKeyRef.current === key) restoreKeyRef.current = null;
    }, 2000);
  }, []);

  const onItemFocus = React.useCallback((key: string | number) => {
    if (restoreKeyRef.current !== null && restoreKeyRef.current !== key) restoreKeyRef.current = null;
    setActiveKey(key);
  }, []);

  const neighbor = React.useCallback((from: number, delta: 1 | -1) => {
    for (let index = from + delta; index >= 0 && index < items.length; index += delta) {
      if (items[index]!.enabled) return index;
    }
    return -1;
  }, [items]);

  const first = React.useMemo(() => items.findIndex((entry) => entry.enabled), [items]);
  const last = React.useMemo(() => {
    for (let index = items.length - 1; index >= 0; index -= 1) if (items[index]!.enabled) return index;
    return -1;
  }, [items]);

  return {
    listRef,
    tabStopIndex,
    setActiveKey: onItemFocus,
    focusIndex,
    restoreFocusTo,
    neighbor,
    first,
    last
  };
}
