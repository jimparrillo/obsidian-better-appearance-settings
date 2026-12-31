import { ELEMENTS } from "../src/elements";
import type { Family } from "../src/fonts";
import { groupFonts } from "../src/fonts";
import type { Baseline, Theme } from "../src/resolve";
import { defaults, type Settings } from "../src/settings";

/** The theme's interface font is one cut listed as its own family. */
const stack = '"Askan ExtraLight", Askan, serif';
const WEIGHTS: Record<string, number> = { navgroup: 600, setsection: 600, dialogtitle: 600 };
const SIZES: Record<string, number> = { filetype: 9, setdesc: 12, dialogtitle: 15 };

export function theme(): Theme {
  const base: Record<string, Baseline> = {};
  for (const e of ELEMENTS) {
    const size = SIZES[e.id] ?? 13;
    base[e.id] = {
      family: e.id === "keys" ? '"Operator Mono Light", monospace' : stack,
      weight: WEIGHTS[e.id] ?? 400, italic: false, size,
      letters: e.id === "filetype" ? "upper" : "none", smallCaps: false,
      spacing: e.id === "filetype" ? 0.05 : 0, line: size * 1.3, height: e.row ? size * 1.3 + 8 : size * 1.3,
      color: "#eaf2f1", surface: "#282a3a",
    };
  }
  return { base, sizes: [12, 13, 15, 20], palette: ["#ff657a", "#9cd1bb"] };
}

export const flex: Family = {
  id: "Roboto Flex",
  cuts: [{ name: "Regular", css: "Roboto Flex", weight: 400, cssWeight: 400, upright: true, italic: false, width: 100, widthName: "Normal", version: "" }],
  axes: [
    { tag: "wght", name: "Weight", min: 100, def: 400, max: 1000, hidden: false },
    { tag: "wdth", name: "Width", min: 25, def: 100, max: 151, hidden: false },
    { tag: "slnt", name: "Slant", min: -10, def: 0, max: 0, hidden: false },
    { tag: "opsz", name: "Optical size", min: 8, def: 14, max: 144, hidden: false },
    { tag: "GRAD", name: "Grade", min: -200, def: 0, max: 150, hidden: false },
  ],
  instances: [],
};

const one = (family: string, ...styles: string[]) => styles.map((style) => ({ family, style }));
export const families: Family[] = [
  ...groupFonts([
    ...one("Askan ExtraLight", "Regular", "Italic"), ...one("Askan", "Regular", "Italic"),
    ...one("Askan Medium", "Regular"), ...one("Askan Bold", "Regular"),
    ...one("Operator Mono Light", "Light"), ...one("Operator Mono Medium", "Medium"),
    ...one("Meta Pro", "Regular"),
    ...["Regular", "Bold", "Condensed", "Bold Condensed", "Bold Condensed Italic"].map((style) => ({ family: "Mynor", style, postscriptName: `Mynor-${style.replace(/ /g, "")}` })),
  ]),
  flex,
];

export const settings = (elements: Settings["elements"]): Settings => ({ ...defaults(), elements });
