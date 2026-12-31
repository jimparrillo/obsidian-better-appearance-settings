import { ALL, ELEMENTS, element, heightOf, parentOf } from "./elements";
import { familyNames, findFace, nearestCut, reach, type Cut, type Family, quoteless } from "./fonts";
import type { ElementStyle, Letters, Mode, Settings } from "./settings";

/** How the theme styles an element when the plugin does nothing. */
export interface Baseline {
  family: string;
  weight: number;
  italic: boolean;
  /** Pixels. */
  size: number;
  color: string;
  /** The background behind it. */
  surface: string;
  letters: Letters;
  smallCaps: boolean;
  /** Letter spacing, as a part of the size. */
  spacing: number;
  /** Distance between lines, in pixels. */
  line: number;
  /** Row height in pixels, or the line distance where there is no row. */
  height: number;
}

export interface Theme {
  base: Record<string, Baseline>;
  /** Obsidian's four interface sizes, smallest first, for text that isn't in the element list. */
  sizes: number[];
  /** The theme's own color set. */
  palette: string[];
}

export interface Resolved {
  family: Family | null;
  familyName: string;
  /** The chosen font, when this device lacks it and shows the theme's instead. */
  missing: string | null;
  cut: Cut | null;
  weight: number;
  italic: boolean;
  size: number;
  color: string;
  axes: Record<string, number>;
  version: string;
  letters: Letters;
  smallCaps: boolean;
  spacing: number;
  height: number;
  note: string;
}

export const SIZES = ["ui-smaller", "ui-small", "ui-medium", "ui-large"] as const;
export type Prop =
  | "font-family" | "font-weight" | "font-style" | "font-size" | "font-stretch" | "font-variation-settings" | "font-synthesis"
  | "text-transform" | "first-letter" | "font-variant-caps" | "letter-spacing" | "line-height" | "row-padding" | "row-height" | "color" | (typeof SIZES)[number];

export interface Declaration {
  id: string;
  prop: Prop;
  value: string;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const round = (n: number) => Math.round(n * 1000) / 1000;
const touchesFont = (o: ElementStyle | undefined) => !!o && (o.f !== undefined || o.w !== undefined || o.a !== undefined || o.v !== undefined);
const axis = (family: Family | null, tag: string) => family?.axes?.find((a) => a.tag === tag);
const hasItalic = (family: Family) => family.cuts.some((c) => c.italic) && !axis(family, "slnt");

/** The element and those it follows, nearest first. */
const chain = (id: string): string[] => {
  const up = parentOf(element(id));
  return up ? [id, ...chain(up)] : [id];
};

/** The parent whose font an element shares. A theme can give an element a font of its own, which then stays. */
function fontParent(id: string, { base }: Theme): string | null {
  const up = parentOf(element(id));
  return up && base[up].family === base[id].family ? up : null;
}

/** True when the element, or anything it takes its font from, has a font setting. */
const fontTouched = (id: string, settings: Settings, theme: Theme): boolean => {
  if (touchesFont(settings.elements[id])) return true;
  const up = fontParent(id, theme);
  return !!up && fontTouched(up, settings, theme);
};

/** How much larger or smaller than the theme an element is. */
const scale = (id: string, { elements }: Settings) => {
  const near = chain(id).filter((e) => e !== ALL).map((e) => elements[e]?.s).find((s) => s !== undefined);
  return (near ?? 1) * (elements[ALL]?.s ?? 1);
};
const isScaled = (id: string, { elements }: Settings) => chain(id).some((e) => elements[e]?.s !== undefined);

/** Height grows from the theme's own, so one overall setting makes every row looser or tighter. */
const stretch = (id: string, { elements }: Settings) => (id === ALL ? 1 : (elements[id]?.h ?? 1)) * (elements[ALL]?.h ?? 1);
const isStretched = (id: string, { elements }: Settings) => elements[id]?.h !== undefined || elements[ALL]?.h !== undefined;

export function resolve(id: string, settings: Settings, theme: Theme, families: Family[], mode: Mode): Resolved {
  const own = settings.elements[id] ?? {};
  const base = theme.base[id];
  const upId = fontParent(id, theme);
  const up = upId ? resolve(upId, settings, theme, families, mode) : null;
  const upTouched = !!upId && fontTouched(upId, settings, theme);
  const themeFace = findFace(families, base.family);

  // A name saved before its family was joined with the others, such as "Meta Pro Cond", still finds its place.
  const named = own.f === undefined ? null : families.find((f) => f.id === own.f);
  const joined = own.f !== undefined && !named ? findFace(families, `"${own.f}"`) : null;
  const family = own.f !== undefined ? (named ?? joined?.family ?? null) : up ? up.family : (themeFace?.family ?? null);
  const familyName = joined?.family.id ?? own.f ?? up?.familyName ?? family?.id ?? familyNames(base.family)[0] ?? "";

  // A theme can name one cut as a whole family, such as "Meta Pro Light". CSS then
  // reports 400, so read the real weight from the cut.
  const nominal = (css: number) => (themeFace?.single && css < 600 ? themeFace.cut.weight : css);
  let weight = own.w;
  if (weight === undefined) {
    if (up && upId && own.f === undefined && base.weight === theme.base[upId].weight) weight = up.weight;
    else weight = own.f === undefined || own.f === themeFace?.family.id ? nominal(base.weight) : base.weight;
  }
  const wght = axis(family, "wght");
  if (wght) weight = clamp(weight, wght.min, wght.max);

  const sameFont = !!up && (own.f === undefined || familyName === up.familyName);
  const axes = { ...(sameFont ? up.axes : {}), ...own.a };
  // The theme can start from one width of a family, such as "Open Sans Condensed".
  const start = own.f === undefined ? themeFace?.cut : joined?.cut;
  if (family && !family.axes && axes.wdth === undefined && start && start.width !== 100 && !upTouched) axes.wdth = start.width;
  const version = own.v ?? (sameFont ? up.version : (start?.version ?? ""));
  const italic = own.i ?? (axes.slnt ? true : base.italic || inheritedItalic(id, settings));
  const size = base.size * scale(id, settings);

  const cut = family && !family.axes ? nearestCut(family, weight, { width: axes.wdth, version, italic }) : null;
  // With no font change in play, the theme's own face is still what shows.
  const shown = touchesFont(own) || upTouched ? cut : (themeFace?.cut ?? null);
  const notes: string[] = [];
  if (cut && weight >= 600 && cut.weight < 600 && touchesFont(own)) notes.push(`${familyName} has no true bold here. The heaviest is ${cut.name}.`);
  if (shown && italic === false && !shown.upright && touchesFont(own)) notes.push(`${familyName} ${shown.name} is only installed as an italic.`);
  if (family && italic && (touchesFont(own) || own.i !== undefined)) {
    if (axis(family, "slnt")) notes.push(`${familyName} has no true italic, so this uses its slant axis.`);
    else if (shown && !family.axes ? !shown.italic : !hasItalic(family)) notes.push(`${familyName} has no true italic in this weight.`);
  }
  const letters = lettersOf(id, settings, theme);
  const smallCaps = smallCapsOf(id, settings, theme);
  if (smallCaps && family?.smallCaps === false && chain(id).some((e) => settings.elements[e]?.sc)) notes.push(`${familyName} has no small caps of its own, so these are scaled-down capitals.`);
  if (smallCaps && familyName === "Inter" && !touchesFont(own) && !upTouched) notes.push("Obsidian's built-in Inter has small caps for only some letters. Another font will look more even.");
  if (letters === "sentence" && own.t) notes.push("Sentence case also lowercases names and acronyms.");
  return {
    missing: own.f === undefined ? (up?.missing ?? null) : !family && families.length ? familyName : null,
    family, familyName, cut, weight, italic, size, color: own.c?.[mode] ?? base.color, axes, version, letters, smallCaps,
    spacing: spacingOf(id, settings, theme),
    height: heightPx(id, settings, theme),
    note: notes.join(" "),
  };
}

function inheritedItalic(id: string, { elements }: Settings): boolean {
  return chain(id).slice(1).map((e) => elements[e]?.i ?? (elements[e]?.a?.slnt ? true : undefined)).find((i) => i !== undefined) ?? false;
}

/** Text that someone types keeps its own case. Everything else follows its parent unless it or the theme says otherwise. */
function lettersOf(id: string, settings: Settings, theme: Theme): Letters {
  const def = element(id);
  const themed = theme.base[id].letters;
  const up = parentOf(def);
  const letters = settings.elements[id]?.t ?? (themed === "none" && up && !def.typed ? lettersOf(up, settings, theme) : themed);
  return letters === "sentence" && !def.sentence ? "none" : letters;
}
function smallCapsOf(id: string, settings: Settings, theme: Theme): boolean {
  const def = element(id);
  const up = parentOf(def);
  return settings.elements[id]?.sc ?? (theme.base[id].smallCaps || (!!up && !def.typed && smallCapsOf(up, settings, theme)));
}

function spacingOf(id: string, settings: Settings, theme: Theme): number {
  const themed = theme.base[id].spacing;
  const up = parentOf(element(id));
  return settings.elements[id]?.ls ?? (themed === 0 && up ? spacingOf(up, settings, theme) : themed);
}

/** The theme's line distance at the element's present size. */
const lineAt = (id: string, settings: Settings, { base }: Theme) => (base[id].line / base[id].size) * base[id].size * scale(id, settings);

function heightPx(id: string, settings: Settings, theme: Theme): number {
  const { height, line } = theme.base[id];
  // Until a height is set, larger text makes its row taller by the same amount.
  if (!isStretched(id, settings)) return height + lineAt(id, settings, theme) - line;
  return Math.max(height * stretch(id, settings), theme.base[id].size * scale(id, settings));
}

/** Turns one case on, or off if it's on. Small caps combine with the others, which replace each other. */
export function toggleCase(id: string, choice: "small" | Letters, settings: Settings, theme: Theme): Pick<ElementStyle, "t" | "sc"> {
  const { t: _t, sc: _sc, ...rest } = settings.elements[id] ?? {};
  const without: Settings = { ...settings, elements: { ...settings.elements, [id]: rest } };
  if (choice === "small") {
    const sc = !smallCapsOf(id, settings, theme);
    return { sc: sc === smallCapsOf(id, without, theme) ? undefined : sc };
  }
  const t = lettersOf(id, settings, theme) === choice ? "none" : choice;
  return { t: t === lettersOf(id, without, theme) ? undefined : t };
}

const TRANSFORM: Record<Letters, string> = { none: "none", upper: "uppercase", title: "capitalize", sentence: "lowercase" };

/** Everything the plugin has to say to CSS. Untouched settings produce nothing. */
export function declare(settings: Settings, theme: Theme, families: Family[], mode: Mode): Declaration[] {
  const out: Declaration[] = [];
  for (const def of ELEMENTS) {
    const { id } = def;
    const own = settings.elements[id] ?? {};
    const base = theme.base[id];
    const above = chain(id).slice(1).map((e) => settings.elements[e] ?? {});
    const add = (prop: Prop, value: string) => out.push({ id, prop, value });
    const r = resolve(id, settings, theme, families, mode);

    const color = own.c?.[mode];
    if (color && id !== ALL) add("color", color);

    if (id === ALL) {
      if (own.s !== undefined) SIZES.forEach((name, i) => add(name, `${round(theme.sizes[i] * (own.s ?? 1))}px`));
    } else if (isScaled(id, settings)) add("font-size", `${round(r.size)}px`);

    // Sentence case needs a first letter to enlarge, so it is only set on elements, never on whole regions.
    const cased = own.t !== undefined || above.some((s) => s.t !== undefined);
    if (cased && !(id === ALL && r.letters === "sentence")) {
      add("text-transform", TRANSFORM[r.letters]);
      if (def.sentence && id !== ALL) add("first-letter", r.letters === "sentence" ? "uppercase" : TRANSFORM[r.letters]);
    }
    // All caps with small caps means every letter is a small capital.
    if (own.sc !== undefined || above.some((s) => s.sc !== undefined) || (cased && r.smallCaps)) add("font-variant-caps", !r.smallCaps ? "normal" : r.letters === "upper" ? "all-small-caps" : "small-caps");

    if (own.ls !== undefined || (r.spacing !== base.spacing && above.some((s) => s.ls !== undefined))) add("letter-spacing", `${round(r.spacing)}em`);

    if (id !== ALL && heightOf(def) && isStretched(id, settings)) {
      const line = Math.min(lineAt(id, settings, theme), r.height);
      if (def.rowVar) add("row-height", `${round(r.height)}px`);
      else if (def.row) {
        add("line-height", `${round(line)}px`);
        add("row-padding", `${round((r.height - line) / 2)}px`);
      } else add("line-height", `${round(r.height)}px`);
    }

    const names = familyNames(base.family).map((n) => (/^[a-z-]+$/i.test(n) ? n : `"${n}"`));
    const stack = (...first: string[]) => {
      const mine = [...new Set(first)];
      return [...mine.map((n) => `"${quoteless(n)}"`), ...names.filter((n) => !mine.includes(n.replace(/"/g, "")))].join(", ");
    };
    const touched = fontTouched(id, settings, theme);
    const chosen = [own, ...(fontParent(id, theme) ? above : [])].map((s) => s.f).find((f) => f !== undefined);
    let managed = false;
    if (touched && r.family && r.cut) {
      const { css, weight } = reach(r.family, r.cut);
      add("font-family", stack(css, r.cut.css));
      add("font-weight", String(weight));
      managed = true;
    } else if (touched) {
      if (chosen !== undefined) add("font-family", stack(r.family?.cuts[0].css ?? chosen));
      if (r.family || own.w !== undefined || above.some((s) => s.w !== undefined)) add("font-weight", String(round(r.weight)));
      managed = !!r.family;
    }

    const slant = r.axes.slnt ?? axis(r.family, "slnt")?.min;
    const slanted = r.italic && slant !== undefined && !!axis(r.family, "slnt");
    const turned = [own, ...above].some((s) => s.i !== undefined || s.a?.slnt !== undefined);
    if (turned || (own.f !== undefined && slanted)) add("font-style", !r.italic ? "normal" : slanted ? `oblique ${round(-slant)}deg` : "italic");

    if (touched && r.family?.axes) {
      if (r.axes.wdth !== undefined) add("font-stretch", `${r.axes.wdth}%`);
      const direct = Object.entries(r.axes).filter(([tag]) => !["wght", "wdth", "slnt"].includes(tag) && axis(r.family, tag));
      if (direct.length) add("font-variation-settings", direct.map(([tag, v]) => `"${tag}" ${v}`).join(", "));
    }
    // These two are inherited, so a font of the element's own has to clear the ones above it.
    if (own.f !== undefined && above.some((s) => s.a && s.f !== own.f)) {
      const has = (prop: Prop) => out.some((d) => d.id === id && d.prop === prop);
      if (!has("font-stretch")) add("font-stretch", "100%");
      if (!has("font-variation-settings")) add("font-variation-settings", "normal");
    }
    if (managed && !settings.allowSynthetic) add("font-synthesis", "small-caps");
  }
  return out;
}
