"use client";

import { useSyncExternalStore } from "react";

/** One product picked for comparison. Kept in localStorage, so the list survives page loads. */
export type CompareItem = { id: string; name: string; imageUrl: string | null };

export const COMPARE_MAX = 4;
const KEY = "pcdd:compare";
const EVENT = "pcdd:compare";
const NONE: CompareItem[] = [];

let cachedRaw: string | null = null;
let cached: CompareItem[] = NONE;

function read(): CompareItem[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return NONE;
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cached = Array.isArray(parsed)
      ? parsed
          .filter((x): x is CompareItem => !!x && typeof x.id === "string" && typeof x.name === "string")
          .slice(0, COMPARE_MAX)
      : NONE;
  } catch {
    cached = NONE;
  }
  return cached;
}

function write(items: CompareItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, COMPARE_MAX)));
  } catch {
    /* private mode: the list just won't persist */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage); // other tabs
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCompare() {
  return useSyncExternalStore(subscribe, read, () => NONE);
}

export const compareStore = {
  toggle(item: CompareItem) {
    const items = read();
    if (items.some((i) => i.id === item.id)) write(items.filter((i) => i.id !== item.id));
    else if (items.length < COMPARE_MAX) write([...items, item]);
  },
  remove(id: string) {
    write(read().filter((i) => i.id !== id));
  },
  set(items: CompareItem[]) {
    const now = read();
    if (now.length === items.length && now.every((x, i) => x.id === items[i].id)) return;
    write(items);
  },
  clear() {
    write([]);
  },
};

export const compareHref = (items: { id: string }[]) => `/compare?ids=${items.map((i) => i.id).join(",")}`;
