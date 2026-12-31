import type { ElementStyle } from "./settings";

/** The first profile. It can be renamed but not deleted. */
export const MAIN = "main";

export interface Profile {
  name: string;
  elements: Record<string, ElementStyle>;
}
export type Profiles = Record<string, Profile>;

export const mainProfile = (): Profile => ({ name: "Main", elements: {} });

/** Compares by content, whatever order the keys are in. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => Object.hasOwn(y, k) && same(x[k], y[k]));
}

/**
 * Joins this device's profiles with the file's, which another device may have changed. A profile
 * that wasn't touched here since `seen`, the last read, follows the file, even when it's gone from it.
 */
export function merge(seen: Profiles, mine: Profiles, file: Profiles): Profiles {
  const out: Profiles = {};
  for (const id of new Set([MAIN, ...Object.keys(file), ...Object.keys(mine)])) {
    const deletedHere = !!seen[id] && !mine[id];
    if (deletedHere) continue;
    const touched = !!mine[id] && !same(mine[id], seen[id]);
    const kept = touched ? mine[id] : file[id];
    if (kept) out[id] = kept;
  }
  out[MAIN] ??= mine[MAIN] ?? mainProfile();
  return out;
}
