import { ALL, ELEMENTS, element, type ElementDef } from "./elements";
import { exactFaces, type ExactFace, type Family } from "./fonts";
import { declare, SIZES, type Declaration, type Prop, type Theme } from "./resolve";
import type { Settings } from "./settings";

const TYPE: Prop[] = ["font-family", "font-weight", "font-style", "font-stretch", "font-variation-settings", "font-synthesis", "text-transform", "font-variant-caps", "letter-spacing"];

export const className = (id: string, prop: Prop) => `better-appearance-settings-${id}-${prop}`;
const variable = (id: string, prop: Prop) => `--${className(id, prop)}`;

/** Repeating a selector raises its rank above themes without using !important. */
const rank = (selector: string) => `body${selector.repeat(5)}`;
const list = (scope: string, selectors: string[]) => selectors.map((s) => `${scope} ${s}`).join(",\n");

/** The rules that put one value on one element. */
function rules(def: ElementDef, prop: Prop, value: string, scope: string): string[] {
  const block = (selectors: string[], body: string) => [`${list(scope, selectors)} { ${body} }`];
  if (prop === "color") return block(def.color ?? def.font, `color: ${value};`);
  if (prop === "first-letter") return block(def.font.map((s) => `${s}::first-letter`), `text-transform: ${value};`);
  if (prop === "row-padding") return block(def.row ?? [], `height: auto; padding-block: ${value};`);
  if (prop === "row-height") return block(def.row ?? [], `${def.rowVar}: ${value};`);
  // Set on regions, not on the body, so notes and the theme's own variables stay as they are.
  if ((SIZES as readonly string[]).includes(prop)) return block(def.font, `--font-${prop}: ${value};`);
  if (def.id === ALL && prop === "font-family") return block(def.font, `--font-interface: ${value}; font-family: ${value};`);
  return block(def.font, `${prop}: ${value};`);
}

function propsOf(def: ElementDef): Prop[] {
  if (def.id === ALL) return [...TYPE, ...SIZES];
  const out: Prop[] = [...TYPE, "font-size", "color"];
  if (def.sentence) out.push("first-letter");
  if (def.rowVar) out.push("row-height");
  else if (def.row) out.push("line-height", "row-padding");
  else if (def.lines) out.push("line-height");
  return out;
}

/** The fixed stylesheet: one switched rule per element and property. */
export function switchedRules(): string {
  return ELEMENTS.flatMap((def) => propsOf(def).flatMap((prop) => rules(def, prop, `var(${variable(def.id, prop)})`, rank(`.${className(def.id, prop)}`)))).join("\n");
}

export interface Applied {
  classes: string[];
  vars: Record<string, string>;
}

export const toApplied = (declarations: Declaration[]): Applied => ({
  classes: declarations.map((d) => className(d.id, d.prop)),
  vars: Object.fromEntries(declarations.map((d) => [variable(d.id, d.prop), d.value])),
});

/** The exact fonts that a set of values refers to. */
export function facesFor(values: string[], families: Family[]): ExactFace[] {
  const used = values.filter((v) => v.startsWith('"BAS '));
  if (!used.length) return [];
  return families.flatMap((f) => (used.some((v) => v.includes(`"BAS ${f.id}`)) ? exactFaces(f) : [])).filter((face) => used.some((v) => v.startsWith(`"${face.css}"`)));
}

/** A standalone snippet that keeps the look without the plugin. */
export function snippet(settings: Settings, theme: Theme, families: Family[]): string {
  const [dark, light] = (["dark", "light"] as const).map((mode) => declare(settings, theme, families, mode));
  const isColor = (d: Declaration) => d.prop === "color";
  const shared = dark.filter((d) => !isColor(d));
  const out = ["/* Exported from Better Appearance Settings. Change it there and export again: a new export replaces this file. */"];
  const write = (declarations: Declaration[], scope: string) => {
    for (const d of declarations) out.push(...rules(element(d.id), d.prop, d.value, scope));
  };
  for (const f of facesFor(shared.map((d) => d.value), families)) out.push(`@font-face { font-family: "${f.css}"; src: ${f.src}; font-weight: ${f.weight}; font-style: ${f.style}; }`);
  write(shared, rank(":is(.theme-dark, .theme-light)"));
  write(dark.filter(isColor), rank(".theme-dark"));
  write(light.filter(isColor), rank(".theme-light"));
  return `${out.join("\n")}\n`;
}
