import { readCatalog, type Catalog } from "./catalog";
import { HARMONIES, parseHex, type Harmony } from "./color";
import { isElement, type Scene } from "./elements";
import { completeCut, type Family } from "./fonts";
import { MAIN, mainProfile, type Profiles } from "./profiles";

export type Mode = "dark" | "light";

const SCENES: Scene[] = ["work", "set", "pop"];
export const LETTERS = ["none", "upper", "title", "sentence"] as const;
export type Letters = (typeof LETTERS)[number];

/** What someone changed on one element. A missing value means "same as the theme". */
export interface ElementStyle {
  /** Font family. */
  f?: string;
  /** Weight. */
  w?: number;
  /** Italic. */
  i?: boolean;
  /** Size, as a multiple of the theme's size for the element. Phones and tablets start from other sizes than computers. */
  s?: number;
  /** Variable font axes other than weight. A static font uses `wdth` to choose among its widths. */
  a?: Record<string, number>;
  /** Version of the design, such as "Caption". */
  v?: string;
  /** Letter case. "none" shows text as written where the theme or all interface text would change it. */
  t?: Letters;
  /** Small caps, which can go with any letter case. */
  sc?: boolean;
  /** Letter spacing, in ems. */
  ls?: number;
  /** Row height or line distance, as a multiple of the theme's. */
  h?: number;
  /** Color, kept separately for each mode. */
  c?: Partial<Record<Mode, string>>;
}

export interface Palette {
  name: string;
  colors: string[];
}

export interface Wheel {
  h: number;
  s: number;
  l: number;
  harmony: Harmony;
  /** A loaded palette, while it is in use. */
  list?: string[];
  /** The last loaded palette, so it can be chosen again. */
  saved?: string[];
  /** The swatch the selected element uses. */
  active: number | null;
}

export interface Settings {
  version: 1;
  paused: boolean;
  allowSynthetic: boolean;
  /** Whether the plugin's icon is in the left sidebar's ribbon. */
  ribbon: boolean;
  /** What the profile in use changes. The rest of the settings are the same in every profile. */
  elements: Record<string, ElementStyle>;
  /** The profile this device uses. Kept on the device, not in the settings file. */
  profile: string;
  /** Every profile. The one in use has its live settings in `elements` instead. */
  profiles: Profiles;
  palettes: Palette[];
  wheel: Wheel;
  /** Font details for families in use, so styles apply before the font list loads. */
  fonts: Family[];
  /** The font list from a computer, for phones and tablets, which can't list their own. */
  catalog?: Catalog;
  ui: { selected: string; single: boolean; scene: Scene; split: number };
}

export const defaults = (): Settings => ({
  version: 1,
  paused: false,
  allowSynthetic: false,
  ribbon: true,
  elements: {},
  profile: MAIN,
  profiles: { [MAIN]: mainProfile() },
  palettes: [],
  wheel: { h: 210, s: 80, l: 65, harmony: "none", active: null },
  fonts: [],
  ui: { selected: "folder", single: false, scene: "work", split: 44 },
});

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const num = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : undefined);
const hexes = (v: unknown) => (Array.isArray(v) ? v.map((c) => (typeof c === "string" ? parseHex(c) : null)).filter((c): c is string => !!c) : []);
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

/** Removes empty values, so an untouched element leaves nothing behind. */
export function tidy(style: ElementStyle): ElementStyle | undefined {
  const kept = (Object.entries(style) as [string, unknown][]).filter(([, v]) => v !== undefined && !(v !== null && typeof v === "object" && !Object.keys(v).length));
  return kept.length ? Object.fromEntries(kept) : undefined;
}

function repairStyle(raw: unknown): ElementStyle | undefined {
  const r = obj(raw);
  const c = obj(r.c);
  const color = (v: unknown) => (typeof v === "string" ? (parseHex(v) ?? undefined) : undefined);
  const axes = Object.entries(obj(r.a)).filter(([tag, v]) => /^[ -!#-[\]-~]{4}$/.test(tag) && num(v, -1e5, 1e5) !== undefined);
  return tidy({
    f: text(r.f)?.replace(/["\\\n]/g, ""),
    w: num(r.w, 1, 1000),
    i: typeof r.i === "boolean" ? r.i : undefined,
    s: num(r.s, 0.25, 6),
    ls: num(r.ls, -0.2, 1),
    h: num(r.h, 0.25, 6),
    a: Object.fromEntries(axes) as Record<string, number>,
    v: typeof r.v === "string" ? r.v.slice(0, 80) : undefined,
    t: LETTERS.find((t) => t === r.t),
    sc: typeof r.sc === "boolean" ? r.sc : undefined,
    c: tidy({ dark: color(c.dark), light: color(c.light) } as ElementStyle) as ElementStyle["c"],
  });
}

export function readPalettes(raw: unknown): Palette[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((p) => ({ name: text(obj(p).name)?.slice(0, 60) ?? "Palette", colors: hexes(obj(p).colors) })).filter((p) => p.colors.length);
}

function repairElements(raw: unknown): Settings["elements"] {
  const elements: Settings["elements"] = {};
  for (const [id, style] of Object.entries(obj(raw))) {
    const fixed = isElement(id) ? repairStyle(style) : undefined;
    if (fixed) elements[id] = fixed;
  }
  return elements;
}

/** The first profile sits where settings were before profiles existed, so older files need no conversion. */
export function readProfiles(raw: unknown): Profiles {
  const r = obj(raw);
  const profiles: Profiles = { [MAIN]: { name: profileName(r.mainName) ?? mainProfile().name, elements: repairElements(r.elements) } };
  for (const [key, value] of Object.entries(r)) {
    const id = PROFILE_KEY.exec(key)?.[1];
    if (id && id !== MAIN && Object.keys(obj(value)).length) profiles[id] = { name: profileName(obj(value).name) ?? "Profile", elements: repairElements(obj(value).elements) };
  }
  return profiles;
}

/** Reads the profiles in a file that another device may have saved. Null means the file says nothing useful. */
export function rereadProfiles(raw: unknown, seen: Profiles): Profiles | null {
  if (!Object.keys(obj(raw)).length) return null;
  const file = readProfiles(raw);
  // An older version drops every profile but the first when it saves. That isn't someone deleting them.
  return text(obj(raw).mainName) ? file : { ...seen, [MAIN]: { name: seen[MAIN].name, elements: file[MAIN].elements } };
}

const PROFILE_KEY = /^profile:([a-z0-9]{1,40})$/;
const profileName = (v: unknown) => text(v)?.slice(0, 40).trim();

/** The settings file. Each profile has a key of its own, so that syncing two devices can keep edits to both. */
export function toFile(data: Settings, profiles: Profiles): Record<string, unknown> {
  const { profile: _device, profiles: _all, elements: _live, ...shared } = data;
  const { [MAIN]: main, ...others } = profiles;
  return {
    ...shared,
    elements: main.elements,
    // Always written: a file without it was last saved by a version that didn't know about profiles.
    mainName: main.name,
    ...Object.fromEntries(Object.entries(others).map(([id, p]) => [`profile:${id}`, p])),
  };
}

/** Accepts anything a past or damaged data file might hold and returns settings that are safe to use. */
export function repair(raw: unknown, device: string = MAIN): Settings {
  const r = obj(raw);
  const d = defaults();
  const profiles = readProfiles(r);
  // The profile can have been deleted on another device.
  const profile = Object.hasOwn(profiles, device) ? device : MAIN;
  const w = obj(r.wheel);
  const [h, s, l] = [num(w.h, 0, 360), num(w.s, 0, 100), num(w.l, 0, 100)];
  const known = typeof w.harmony === "string" && Object.hasOwn(HARMONIES, w.harmony);
  const wheel: Wheel = h === undefined || s === undefined || l === undefined || !known ? d.wheel : { h, s, l, harmony: w.harmony as Harmony, active: num(w.active, 0, 20) ?? null };
  for (const key of ["list", "saved"] as const) if (known && hexes(w[key]).length) wheel[key] = hexes(w[key]);
  const ui = obj(r.ui);
  const catalog = readCatalog(r.catalog);
  return {
    version: 1,
    paused: r.paused === true,
    allowSynthetic: r.allowSynthetic === true,
    // Settings saved before this existed keep the icon.
    ribbon: r.ribbon !== false,
    elements: profiles[profile].elements,
    profile,
    profiles,
    palettes: readPalettes(r.palettes),
    wheel,
    fonts: Array.isArray(r.fonts) ? r.fonts.filter(isFamily).map((f) => ({ ...f, cuts: f.cuts.map(completeCut) })) : [],
    ...(catalog ? { catalog } : {}),
    ui: {
      selected: typeof ui.selected === "string" && isElement(ui.selected) ? ui.selected : d.ui.selected,
      single: ui.single === true,
      scene: SCENES.find((s) => s === ui.scene) ?? d.ui.scene,
      split: num(ui.split, 28, 68) ?? d.ui.split,
    },
  };
}

function isFamily(v: unknown): v is Family {
  const f = obj(v);
  const cut = (c: unknown) => typeof obj(c).css === "string" && typeof obj(c).weight === "number" && typeof obj(c).cssWeight === "number";
  const axis = (a: unknown) => typeof obj(a).tag === "string" && typeof obj(a).min === "number" && typeof obj(a).max === "number";
  return typeof f.id === "string" && Array.isArray(f.cuts) && f.cuts.length > 0 && f.cuts.every(cut) && (f.axes === undefined || (Array.isArray(f.axes) && f.axes.every(axis)));
}
