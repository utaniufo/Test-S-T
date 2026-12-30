import * as React from "react";

/** Editor-only state: what is selected on the artboard. Never saved or exported. */
export type Selection = { id: string | null; editing: boolean };

let current: Selection = { id: null, editing: false };
const listeners = new Set<() => void>();

export const AREA_ID = "@area";
/** Shows the padding outline while its values are being edited. */
export const PADDING_ID = "@padding";

export function select(id: string | null, editing = false): void {
  if (current.id === id && current.editing === editing) return;
  current = { id, editing };
  listeners.forEach((listener) => listener());
}

export function useSelection(): Selection {
  return React.useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
