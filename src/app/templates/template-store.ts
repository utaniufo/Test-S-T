import * as React from "react";
import bundledTemplates from "virtual:show-tell-templates";
import type { DesignValues } from "../settings";

export type Template = {
  id: string;
  name: string;
  width: number;
  height: number;
  durationSeconds: number;
  values: DesignValues;
};

type Snapshot = { templates: readonly Template[]; writable: boolean };

const ENDPOINT = "/.show-tell/templates";

/** Files in /templates are bundled, so a published build still has the gallery. */
const bundled = bundledTemplates as Template[];
const byName = (left: Template, right: Template) => left.name.localeCompare(right.name);

let snapshot: Snapshot = { templates: [...bundled].sort(byName), writable: false };
let loaded = false;
const listeners = new Set<() => void>();

function publish(next: Snapshot): void {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

async function request(init?: RequestInit, id = ""): Promise<Template[]> {
  const response = await fetch(`${ENDPOINT}${id ? `/${id}` : ""}`, init);
  const isJson = response.headers.get("content-type")?.includes("application/json");
  if (!isJson) throw new Error("Templates can only be changed while the app runs locally.");
  const body = (await response.json()) as { templates?: Template[]; error?: string };
  if (!response.ok || !body.templates) throw new Error(body.error ?? "Could not save the template.");
  return body.templates;
}

async function load(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    publish({ templates: (await request()).sort(byName), writable: true });
  } catch {
    // Static hosting: keep the bundled, read-only set.
  }
}

export async function saveTemplate(template: Omit<Template, "id">): Promise<void> {
  const templates = await request({
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(template),
  });
  publish({ templates: templates.sort(byName), writable: true });
}

export async function deleteTemplate(id: string): Promise<void> {
  const templates = await request({ method: "DELETE", headers: { "content-type": "application/json" } }, id);
  publish({ templates: templates.sort(byName), writable: true });
}

export function useTemplates(): Snapshot {
  React.useEffect(() => void load(), []);
  return React.useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
  );
}
