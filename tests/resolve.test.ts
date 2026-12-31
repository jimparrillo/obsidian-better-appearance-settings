import { describe, expect, it } from "vitest";
import { ALL, ELEMENTS } from "../src/elements";
import { groupFonts } from "../src/fonts";
import { declare, resolve, toggleCase } from "../src/resolve";
import type { Settings } from "../src/settings";
import { families, settings, theme } from "./helpers";

type Elements = Settings["elements"];
const css = (elements: Elements, id: string, extra: Partial<Settings> = {}, t = theme()) =>
  Object.fromEntries(declare({ ...settings(elements), ...extra }, t, families, "dark").filter((d) => d.id === id).map((d) => [d.prop, d.value]));
const changed = (elements: Elements) => [...new Set(declare(settings(elements), theme(), families, "dark").map((d) => d.id))];

describe("what an edit reaches", () => {
  it("changes nothing until a control is used", () => {
    expect(declare(settings({}), theme(), families, "dark")).toEqual([]);
    expect(declare(settings({ folder: {}, [ALL]: {} }), theme(), families, "dark")).toEqual([]);
  });
  it("stays on the one element", () => {
    const every = { f: "Mynor", w: 700, i: true, s: 1.2, t: "upper" as const, sc: true, ls: 0.1, h: 1.4, c: { dark: "#112233" } };
    for (const e of ELEMENTS.filter((e) => ![ALL, "file", "tab"].includes(e.id))) expect(changed({ [e.id]: every })).toEqual([e.id]);
  });
  it("carries a file's type to the active file, but not its color", () => {
    expect(changed({ file: { w: 700 } })).toEqual(["file", "active"]);
    expect(changed({ file: { c: { dark: "#112233" } } })).toEqual(["file"]);
    expect(changed({ active: { w: 700 } })).toEqual(["active"]);
  });
  it("emits only the property that was edited", () => {
    expect(css({ folder: { s: 2 } }, "folder")).toEqual({ "font-size": "26px" });
    expect(css({ folder: { i: true } }, "folder")).toEqual({ "font-style": "italic" });
    expect(css({ folder: { ls: 0.02 } }, "folder")).toEqual({ "letter-spacing": "0.02em" });
    expect(css({ folder: { c: { light: "#112233" } } }, "folder")).toEqual({});
  });
});

describe("all interface text", () => {
  it("scales every element from its own size, and the sizes other plugins use", () => {
    expect(css({ [ALL]: { s: 2 } }, ALL)).toEqual({ "ui-smaller": "24px", "ui-small": "26px", "ui-medium": "30px", "ui-large": "40px" });
    expect(css({ [ALL]: { s: 2 } }, "setdesc")["font-size"]).toBe("24px");
    expect(css({ [ALL]: { s: 2 }, setdesc: { s: 1.5 } }, "setdesc")["font-size"]).toBe("36px");
  });
  it("gives heavier elements a bold cut of the new font", () => {
    expect(css({ [ALL]: { f: "Mynor", w: 400 } }, "navgroup")).toMatchObject({ "font-family": expect.stringMatching(/^"BAS Mynor"/), "font-weight": "700" });
    expect(css({ [ALL]: { f: "Mynor", w: 400 } }, "folder")["font-weight"]).toBe("400");
  });
  it("leaves an element its own font when the theme gives it one", () => {
    expect(css({ [ALL]: { f: "Mynor" } }, "keys")).toEqual({});
  });
  it("carries widths and axes to elements in the same font", () => {
    expect(css({ [ALL]: { f: "Mynor", a: { wdth: 75 } }, folder: { w: 700 } }, "folder")["font-family"]).toMatch(/^"BAS Mynor Condensed"/);
    const d = css({ [ALL]: { f: "Roboto Flex", a: { GRAD: 50, wdth: 75 } }, folder: { a: { opsz: 100 } } }, "folder");
    expect(d).toMatchObject({ "font-variation-settings": '"GRAD" 50, "opsz" 100', "font-stretch": "75%" });
  });
  it("clears those axes when an element uses another font", () => {
    const d = css({ [ALL]: { f: "Roboto Flex", a: { GRAD: 50, wdth: 75 } }, folder: { f: "Meta Pro" } }, "folder");
    expect(d).toMatchObject({ "font-variation-settings": "normal", "font-stretch": "100%" });
  });
  it("passes on letter spacing, except where the theme has its own", () => {
    expect(css({ [ALL]: { ls: 0.02 } }, "folder")).toEqual({ "letter-spacing": "0.02em" });
    expect(css({ [ALL]: { ls: 0.02 } }, "filetype")).toEqual({});
  });
});

describe("fonts", () => {
  it("picks a real cut when only the weight changes", () => {
    const d = css({ folder: { w: 500 } }, "folder");
    expect(d["font-family"]).toBe('"Askan Medium", "Askan ExtraLight", Askan, serif');
    expect(d["font-synthesis"]).toBe("small-caps");
    expect(css({ folder: { f: "Askan" } }, "folder", { allowSynthetic: true })["font-synthesis"]).toBeUndefined();
  });
  it("uses the exact condensed font", () => {
    expect(css({ folder: { f: "Mynor", w: 700, a: { wdth: 75 } } }, "folder")).toMatchObject({ "font-family": expect.stringMatching(/^"BAS Mynor Condensed", "Mynor", /), "font-weight": "700" });
  });
  it("applies variable axes with the matching CSS property", () => {
    expect(css({ folder: { f: "Roboto Flex", w: 437, i: true, a: { wdth: 75, GRAD: 40 } } }, "folder")).toMatchObject({ "font-weight": "437", "font-stretch": "75%", "font-variation-settings": '"GRAD" 40', "font-style": "oblique 10deg" });
  });
  it("keeps a family name saved before its widths were joined", () => {
    const joined = groupFonts([{ family: "Futura", style: "Bold" }, { family: "Futura Cond", style: "Bold" }]);
    expect(resolve("folder", settings({ folder: { f: "Futura Cond", w: 700 } }), theme(), joined, "dark")).toMatchObject({ familyName: "Futura", cut: { width: 75, css: "Futura Cond" }, note: "" });
  });
  it("still names a font that this device doesn't have", () => {
    expect(css({ folder: { f: "Missing Sans", w: 600 } }, "folder")).toMatchObject({ "font-family": '"Missing Sans", "Askan ExtraLight", Askan, serif', "font-weight": "600" });
    expect(css({ [ALL]: { f: "Missing Sans" } }, "folder")["font-family"]).toMatch(/^"Missing Sans"/);
  });
  it("says when a font has no real bold or italic", () => {
    const note = (o: Elements[string]) => resolve("folder", settings({ folder: o }), theme(), families, "dark").note;
    expect(note({ f: "Meta Pro", w: 700 })).toMatch(/no true bold/);
    expect(note({ f: "Meta Pro", i: true })).toMatch(/no true italic/);
  });
});

describe("row and line height", () => {
  const px = (v: string | undefined) => parseFloat(v ?? "NaN");
  it("adds space around a row's text and keeps wrapped lines together", () => {
    const d = css({ folder: { h: 2 } }, "folder");
    expect(px(d["line-height"])).toBeCloseTo(16.9);
    expect(px(d["line-height"]) + 2 * px(d["row-padding"])).toBeCloseTo((16.9 + 8) * 2);
  });
  it("never gets shorter than the text", () => {
    expect(css({ folder: { h: 0.25 } }, "folder")).toEqual({ "line-height": "13px", "row-padding": "0px" });
  });
  it("moves the lines of text that wraps", () => {
    expect(css({ setdesc: { h: 1.5 } }, "setdesc")).toEqual({ "line-height": "23.4px" });
  });
  it("changes every row with one overall setting", () => {
    expect(changed({ [ALL]: { h: 1.2 } })).toEqual(ELEMENTS.filter((e) => e.row || e.lines).map((e) => e.id));
  });
});

describe("letter case", () => {
  const toggle = (elements: Elements, id: string, choice: Parameters<typeof toggleCase>[1], t = theme()) => toggleCase(id, choice, settings(elements), t);
  it("combines small caps with one other case", () => {
    expect(css({ menu: { sc: true } }, "menu")).toEqual({ "font-variant-caps": "small-caps" });
    expect(css({ menu: { sc: true, t: "upper" } }, "menu")["font-variant-caps"]).toBe("all-small-caps");
  });
  it("lowercases for sentence case only where the first letter can be found", () => {
    expect(css({ folder: { t: "sentence" } }, "folder")).toEqual({ "text-transform": "lowercase", "first-letter": "uppercase" });
    expect(css({ [ALL]: { t: "sentence" } }, "notice")).toEqual({ "text-transform": "none" });
    expect(css({ [ALL]: { t: "sentence" } }, ALL)).toEqual({});
  });
  it("leaves what someone types alone when all interface text changes", () => {
    expect(css({ [ALL]: { t: "upper", sc: true } }, "value")).toEqual({ "text-transform": "none", "font-variant-caps": "normal" });
    expect(css({ [ALL]: { t: "upper" } }, "folder")["text-transform"]).toBe("uppercase");
  });
  it("turns off what is on, leaving nothing behind when the theme agrees", () => {
    expect(toggle({}, "folder", "upper")).toEqual({ t: "upper" });
    expect(toggle({ folder: { t: "upper" } }, "folder", "upper")).toEqual({ t: undefined });
    expect(toggle({}, "filetype", "upper")).toEqual({ t: "none" });
    expect(toggle({ [ALL]: { sc: true } }, "folder", "small")).toEqual({ sc: false });
  });
});
