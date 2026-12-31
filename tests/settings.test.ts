import { describe, expect, it } from "vitest";
import { defaults, repair, toFile } from "../src/settings";

describe("loading saved settings", () => {
  it("starts clean with nothing saved", () => {
    expect(repair(null)).toEqual(defaults());
  });
  it("round-trips its own format", () => {
    const s = defaults();
    s.elements = { folder: { f: "Askan", w: 700, i: true, s: 1.5, ls: 0.02, h: 1.2, a: { GRAD: 10 }, t: "sentence", sc: true, c: { dark: "#ff657a" } } };
    s.palettes = [{ name: "Woodcut", colors: ["#112233"] }];
    const all = { main: { name: "Desktop", elements: s.elements }, p1: { name: "Mobile", elements: { file: { s: 1.2 } } } };
    s.profiles = all;
    const file = JSON.parse(JSON.stringify(toFile(s, all)));
    expect(repair(file)).toEqual(s);
    expect(file).not.toHaveProperty("profile");
    expect(repair(file, "p1")).toMatchObject({ profile: "p1", elements: { file: { s: 1.2 } } });
    expect(repair(file, "gone").profile).toBe("main");
  });
  it("drops damaged values and keeps the rest", () => {
    const s = repair({
      version: 1, paused: "yes",
      elements: { folder: { w: "bold", s: 1.5, ls: "wide", h: -4, t: "camel", sc: "yes", c: { dark: "blue", light: "#ABCDEF" } }, nope: { w: 400 }, file: null },
      palettes: [{ name: 4, colors: ["#fff", "zzz"] }, "x"],
      wheel: { h: null, harmony: "None (one color)" }, ui: { selected: "zzz", split: 900 },
    });
    expect(s.elements).toEqual({ folder: { s: 1.5, h: 0.25, c: { light: "#abcdef" } } });
    expect(s.palettes).toEqual([{ name: "Palette", colors: ["#ffffff"] }]);
    expect(s.wheel).toEqual(defaults().wheel);
    expect(s.ui.selected).toBe("folder");
    expect(s.ui.split).toBeLessThanOrEqual(70);
    expect(s.paused).toBe(false);
  });
  it("keeps the sidebar icon unless it was turned off", () => {
    expect(repair({ version: 1, paused: false }).ribbon).toBe(true);
    expect(repair({ ribbon: false }).ribbon).toBe(false);
  });
});
