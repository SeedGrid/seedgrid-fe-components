import type { SgAutocompleteItem } from "./SgAutocomplete";

// Interno (nao exportado no index): normaliza item solto em SgAutocompleteItem.
export function defaultMapItem<T>(raw: T): SgAutocompleteItem {
  if (typeof raw === "string" || typeof raw === "number") {
    return {
      id: String(raw),
      label: String(raw)
    };
  }

  if (raw && typeof raw === "object") {
    const asRecord = raw as Record<string, unknown>;
    const id = asRecord.id ?? asRecord.value ?? asRecord.key ?? asRecord.label;
    const label = asRecord.label ?? asRecord.name ?? asRecord.description ?? asRecord.title ?? id;

    return {
      id: typeof id === "string" || typeof id === "number" ? id : String(id ?? ""),
      label: String(label ?? ""),
      ...(typeof asRecord.value === "string" ? { value: asRecord.value } : {}),
      ...(typeof asRecord.group === "string" ? { group: asRecord.group } : {}),
      ...(asRecord.disabled === true
        ? { enabled: false }
        : typeof asRecord.enabled === "boolean"
          ? { enabled: asRecord.enabled }
          : {}),
      ...(asRecord.data !== undefined ? { data: asRecord.data } : {})
    };
  }

  return {
    id: String(raw ?? ""),
    label: String(raw ?? "")
  };
}
