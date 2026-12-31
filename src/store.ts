import { contrast, harmonyColors, HARMONIES, hexToHsl, hslToHex, parseHex, readable, type Harmony } from "./color";
import { MAIN, same, type Profiles } from "./profiles";
import { ALL, element, isElement } from "./elements";
import type { Axis } from "./fvar";
import type { Theme } from "./resolve";
import { readPalettes, tidy, type ElementStyle, type Mode, type Palette, type Settings } from "./settings";

type Core = Pick<Settings, "elements" | "wheel" | "palettes">;
interface Step extends Core {
  held: Core | null;
}

/** Which swatch each element takes when a palette is suggested for the whole interface. */
const SUGGESTED: [string, number][] = [
  ["folder", 0], ["active", 1], ["activetab", 1], ["section", 2], ["taglist", 3], ["props", 0], ["prop", 2],
  ["navgroup", 0], ["setsection", 1], ["dialogtitle", 1], ["keys", 3],
];

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/** Edits closer together than this, on the same control, undo as one step. */
const JOIN_MS = 700;

/**
 * Holds the settings and every way to change them. A color belongs to one element.
 * Only an unconfirmed suggestion ties elements to the wheel, as `w<swatch>`.
 */
export class Store {
  mode: Mode = "dark";
  wheelOpen = false;
  onChange: () => void = () => {};
  private history: Step[] = [];
  private held: Core | null = null;
  private last = { key: "", at: 0 };

  constructor(public data: Settings, public theme: Theme) {}

  get selected(): string { return this.data.ui.selected; }
  get previewing(): boolean { return this.held !== null; }
  get canUndo(): boolean { return this.history.length > 0; }

  // ---- Reading -------------------------------------------------------------

  color(id: string, mode = this.mode): string {
    const v = this.data.elements[id]?.c?.[mode];
    if (!v) return this.theme.base[id].color;
    if (!v.startsWith("w")) return v;
    const set = this.swatches();
    return readable(set[Number(v.slice(1))] ?? set[0], this.theme.base[id].surface);
  }

  swatches(): string[] {
    const w = this.data.wheel;
    return w.list ?? harmonyColors(w);
  }

  /** Contrast between an element and what sits behind it. */
  contrast(id: string): number { return contrast(this.color(id), this.theme.base[id].surface); }

  /** Settings with any preview colors worked out, for styling. */
  effective(): Settings {
    if (!this.held) return this.data;
    const data = copy(this.data);
    this.freeze(data);
    return data;
  }

  /** What to save: a preview that was never confirmed is left out. */
  snapshot(): Settings { return copy({ ...this.data, ...this.beforePreview() }); }

  // ---- Profiles ------------------------------------------------------------

  /** Every profile as it should be saved. */
  profiles(): Profiles {
    const { profile, profiles } = this.data;
    return copy({ ...profiles, [profile]: { name: profiles[profile].name, elements: this.snapshot().elements } });
  }

  /** Ids and names for menus, with the first profile at the top. */
  profileList(): { id: string; name: string }[] {
    return Object.entries(this.data.profiles)
      .map(([id, { name }]) => ({ id, name }))
      .sort((a, b) => Number(b.id === MAIN) - Number(a.id === MAIN) || a.name.localeCompare(b.name));
  }

  get profileName(): string { return this.data.profiles[this.data.profile].name; }

  isNameTaken(name: string, except?: string): boolean {
    return this.profileList().some((p) => p.id !== except && p.name.toLowerCase() === name.trim().toLowerCase());
  }

  /** Moves this device to another profile. A preview and undo steps belong to the one it leaves. */
  useProfile(id: string): void {
    if (id !== this.data.profile && Object.hasOwn(this.data.profiles, id)) this.takeProfiles(this.profiles(), id);
    this.onChange();
  }

  /** Makes a profile from another one, or from the bare theme, and moves this device to it. */
  createProfile(name: string, from: string | null): string {
    const all = this.profiles();
    let id = `p${Date.now().toString(36)}`;
    while (Object.hasOwn(all, id)) id += "x";
    all[id] = { name: name.trim().slice(0, 40), elements: copy(from === null ? {} : (all[from]?.elements ?? {})) };
    this.takeProfiles(all, id);
    this.onChange();
    return id;
  }

  renameProfile(id: string, name: string): void {
    const profile = this.data.profiles[id];
    if (profile && name.trim()) profile.name = name.trim().slice(0, 40);
    this.onChange();
  }

  deleteProfile(id: string): void {
    if (id === MAIN) return;
    const { [id]: _gone, ...rest } = this.profiles();
    this.takeProfiles(rest, id === this.data.profile ? MAIN : this.data.profile);
    this.onChange();
  }

  /** Puts a set of profiles in place. Work in progress stays when the profile in use hasn't changed. */
  takeProfiles(all: Profiles, id: string): void {
    const use = Object.hasOwn(all, id) ? id : MAIN;
    const kept = use === this.data.profile && same(all[use].elements, this.snapshot().elements);
    if (!kept) {
      Object.assign(this.data, copy(this.beforePreview()));
      this.data.elements = copy(all[use].elements);
      this.held = null;
      this.history = [];
      this.last = { key: "", at: 0 };
    }
    this.data.profiles = copy(all);
    this.data.profile = use;
    if (!kept) this.seed();
  }

  /** The colors and wheel from before the preview, with type edits made since. */
  private beforePreview(): Partial<Core> {
    if (!this.held) return {};
    const elements: Settings["elements"] = {};
    for (const id of new Set([...Object.keys(this.data.elements), ...Object.keys(this.held.elements)])) {
      const style = tidy({ ...this.data.elements[id], c: this.held.elements[id]?.c });
      if (style) elements[id] = style;
    }
    return { elements, wheel: this.held.wheel };
  }

  // ---- Undo ----------------------------------------------------------------

  private core(): Core {
    const { elements, wheel, palettes } = this.data;
    return copy({ elements, wheel, palettes });
  }

  private edit(key: string, change: () => void): void {
    const now = Date.now();
    if (!key || key !== this.last.key || now - this.last.at > JOIN_MS) this.history.push({ ...this.core(), held: copy(this.held) });
    if (this.history.length > 80) this.history.shift();
    this.last = { key, at: now };
    change();
    this.onChange();
  }

  undo(): void {
    const step = this.history.pop();
    if (!step) return;
    const { held, ...core } = step;
    Object.assign(this.data, core);
    this.held = held;
    this.last = { key: "", at: 0 };
    this.onChange();
  }

  // ---- Elements ------------------------------------------------------------

  select(id: string): void {
    if (!isElement(id)) return;
    this.data.ui.selected = id;
    if (id !== ALL) this.data.ui.scene = element(id).scene;
    this.last = { key: "", at: 0 };
    this.seed();
    this.onChange();
  }

  private write(change: Partial<ElementStyle>, id = this.selected): void {
    const next = tidy({ ...this.data.elements[id], ...change });
    if (next) this.data.elements[id] = next;
    else delete this.data.elements[id];
  }

  /** Merges values into the selected element. `undefined` clears one back to the theme. */
  patch(key: string, change: Partial<ElementStyle>): void {
    this.edit(`${this.selected}:${key}`, () => this.write(change));
  }

  setAxis(tag: string, value: number | undefined): void {
    const a = { ...this.data.elements[this.selected]?.a };
    if (value === undefined) delete a[tag];
    else a[tag] = value;
    this.patch(`axis-${tag}`, tag === "slnt" ? { a, i: value === undefined ? undefined : value !== 0 } : { a });
  }

  setFont(family: string | undefined, axes: Axis[] = []): void {
    this.edit("", () => {
      const kept = Object.entries(this.data.elements[this.selected]?.a ?? {}).flatMap(([tag, v]) => {
        const axis = axes.find((x) => x.tag === tag);
        return axis ? [[tag, Math.max(axis.min, Math.min(axis.max, v))] as const] : [];
      });
      this.write({ f: family, a: Object.fromEntries(kept), v: undefined });
    });
  }

  resetElement(): void {
    this.edit("", () => {
      delete this.data.elements[this.selected];
      this.seed();
    });
  }

  resetAll(): void {
    this.edit("", () => {
      this.data.elements = {};
      this.held = null;
      this.seed();
    });
  }

  // ---- Color ---------------------------------------------------------------

  openWheel(open: boolean): void {
    this.wheelOpen = open;
    this.seed();
    this.onChange();
  }

  /** Colors previewed in one mode are settled before the other takes over, while its background is still known. */
  setTheme(theme: Theme, mode: Mode): void {
    if (this.held && mode !== this.mode) this.freeze(this.data);
    this.theme = theme;
    this.mode = mode;
    this.seed();
  }

  /** Takes settings saved by another device. Undo steps and previews go if they belong to old ones. */
  replace(data: Settings, all?: Profiles, id = data.profile): void {
    all ??= { ...data.profiles, [data.profile]: { ...data.profiles[data.profile], elements: data.elements } };
    const { elements, profile, profiles } = this.data;
    const { selected, single, scene } = this.data.ui;
    // What this device is looking at stays put.
    this.data = { ...data, elements, profile, profiles, ui: { ...data.ui, selected, single, scene } };
    this.takeProfiles(all, id);
  }

  /** Points the wheel at the selected element without changing any color. */
  private seed(): void {
    const w = this.data.wheel;
    if (!this.wheelOpen || this.held) return;
    if (w.harmony === "none" && !w.list) {
      const [h, s, l] = hexToHsl(this.color(this.selected));
      Object.assign(w, { h, s, l, active: 0 });
    } else this.match();
  }

  private match(): void {
    const i = this.swatches().indexOf(this.color(this.selected));
    this.data.wheel.active = i < 0 ? null : i;
  }

  private setColor(value: string | undefined): void {
    this.write({ c: tidy({ ...this.data.elements[this.selected]?.c, [this.mode]: value } as ElementStyle) as ElementStyle["c"] });
  }

  private follow(swatch: number): void {
    if (this.held) return;
    const w = this.data.wheel;
    w.active ??= swatch;
    this.setColor(this.swatches()[w.active] ?? this.swatches()[0]);
  }

  harmony(next: Harmony | "saved"): void {
    this.edit("", () => {
      const w = this.data.wheel;
      if (next === "saved") {
        if (w.saved) w.list = [...w.saved];
      } else {
        const single = next === "none" || (w.harmony === "none" && !w.list);
        const [h, s, l] = hexToHsl(!this.held && single ? this.color(this.selected) : this.swatches()[0]);
        this.data.wheel = { h, s, l, harmony: next, active: null, ...(w.saved ? { saved: w.saved } : {}) };
      }
      if (!this.held) this.match();
    });
  }

  /** Moves one handle on the wheel to a hue and saturation. */
  turn(handle: number, hue: number, saturation: number): void {
    this.edit(`${this.selected}:wheel`, () => {
      const w = this.data.wheel;
      if (w.list) {
        const l = hexToHsl(w.list[handle])[2];
        w.list = w.list.map((c, i) => (i === handle ? hslToHex(hue, saturation, l) : c));
        if (!this.held) w.active = handle;
      } else {
        w.h = (hue - (HARMONIES[w.harmony].hues[handle] ?? 0) + 360) % 360;
        w.s = saturation;
      }
      this.follow(handle);
    });
  }

  lightness(l: number): void {
    this.edit(`${this.selected}:lightness`, () => {
      const w = this.data.wheel;
      if (w.list) w.list = w.list.map((c) => { const [h, s] = hexToHsl(c); return hslToHex(h, s, l); });
      w.l = l;
      this.follow(0);
    });
  }

  hex(value: string): boolean {
    const hex = parseHex(value);
    if (!hex) return false;
    this.edit(`${this.selected}:hex`, () => {
      const w = this.data.wheel;
      const at = (w.active ??= 0);
      const [h, s, l] = hexToHsl(hex);
      if (w.list) w.list = w.list.map((c, i) => (i === at ? hex : c));
      else {
        if (w.harmony === "mono") w.active = 0;
        Object.assign(w, { h: (h - (HARMONIES[w.harmony].hues[at] ?? 0) + 360) % 360, s, l });
      }
      if (!this.held) this.setColor(hex);
    });
    return true;
  }

  useSwatch(i: number): void {
    this.edit("", () => {
      if (this.held) this.setColor(`w${i}`);
      else {
        this.data.wheel.active = i;
        this.setColor(this.swatches()[i]);
      }
    });
  }

  /** Uses a tint, tone, or shade. */
  useColor(hex: string): void {
    this.edit("", () => {
      this.setColor(hex);
      this.seed();
    });
  }

  clearColor(): void {
    this.edit("", () => {
      this.setColor(undefined);
      this.seed();
    });
  }

  // ---- Suggested assignments -------------------------------------------------

  suggest(): void {
    this.edit("", () => {
      this.held ??= this.core();
      const n = this.swatches().length;
      for (const [id, i] of SUGGESTED) this.write({ c: { ...this.data.elements[id]?.c, [this.mode]: `w${i % n}` } }, id);
    });
  }

  private freeze(data: Settings): void {
    for (const mode of ["dark", "light"] as const)
      for (const [id, style] of Object.entries(data.elements)) if (style.c?.[mode]?.startsWith("w")) style.c[mode] = this.color(id, mode);
  }

  keep(): void {
    if (!this.held) return;
    this.edit("", () => {
      const data = copy(this.data);
      this.freeze(data);
      this.data.elements = data.elements;
      this.held = null;
      this.seed();
    });
  }

  drop(): void {
    if (!this.held) return;
    Object.assign(this.data, copy(this.beforePreview()));
    this.held = null;
    this.seed();
    this.onChange();
  }

  // ---- Palettes ------------------------------------------------------------

  loadPalette(colors: string[]): void {
    this.edit("", () => {
      const w = this.data.wheel;
      const [h, s, l] = hexToHsl(colors[0]);
      this.data.wheel = { h, s, l, harmony: w.harmony, list: [...colors], saved: [...colors], active: null };
      if (!this.held) this.match();
    });
  }

  private palettes(change: (list: Palette[]) => Palette[]): void {
    this.edit("", () => { this.data.palettes = change([...this.data.palettes]); });
  }

  savePalette(name: string, colors = this.swatches()): void {
    this.palettes((list) => [...list, { name: name.trim() || `Palette ${list.length + 1}`, colors: [...colors] }]);
  }
  renamePalette(i: number, name: string): void {
    if (name.trim()) this.palettes((list) => list.map((p, j) => (j === i ? { ...p, name: name.trim() } : p)));
  }
  duplicatePalette(i: number): void {
    this.palettes((list) => [...list.slice(0, i + 1), { name: `${list[i].name} copy`, colors: [...list[i].colors] }, ...list.slice(i + 1)]);
  }
  deletePalette(i: number): void { this.palettes((list) => list.filter((_, j) => j !== i)); }

  exportPalettes(): string { return JSON.stringify(this.data.palettes, null, 2); }

  /** Adds palettes from JSON and returns how many were usable. */
  importPalettes(json: string): number {
    let found: Palette[];
    try {
      found = readPalettes(JSON.parse(json));
    } catch {
      return 0;
    }
    if (found.length) this.palettes((list) => [...list, ...found]);
    return found.length;
  }
}
