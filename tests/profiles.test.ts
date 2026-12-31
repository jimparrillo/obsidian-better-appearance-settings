import { describe, expect, it } from "vitest";
import { MAIN, merge, type Profiles } from "../src/profiles";
import { readProfiles, repair, rereadProfiles, toFile } from "../src/settings";
import { Store } from "../src/store";
import { settings, theme } from "./helpers";

const p = (name: string, s?: number) => ({ name, elements: s ? { folder: { s } } : {} });
const seen: Profiles = { main: p("Main", 1), p1: p("Mobile", 1.2) };

describe("two devices sharing one file", () => {
  it("keeps edits that each made to a different profile", () => {
    expect(merge(seen, { ...seen, p1: p("Mobile", 1.5) }, { ...seen, main: p("Main", 2) })).toEqual({ main: p("Main", 2), p1: p("Mobile", 1.5) });
  });
  it("keeps profiles that each made", () => {
    expect(Object.keys(merge(seen, { ...seen, p2: p("A") }, { ...seen, p3: p("B") })).sort()).toEqual(["main", "p1", "p2", "p3"]);
  });
  it("deletes on both sides, unless the profile was edited here", () => {
    const { p1: _, ...rest } = seen;
    expect(merge(seen, rest, seen)).toEqual(rest);
    expect(merge(seen, seen, rest)).toEqual(rest);
    expect(merge(seen, { ...seen, p1: p("Mobile", 3) }, rest).p1).toEqual(p("Mobile", 3));
  });
  it("doesn't take key order for an edit", () => {
    const a: Profiles = { main: { name: "Main", elements: { folder: { s: 1, w: 700 } } } };
    const b: Profiles = { main: { elements: { folder: { w: 700, s: 1 } }, name: "Main" } };
    const file: Profiles = { main: p("Main", 4) };
    expect(merge(a, b, file)).toEqual(file);
  });
});

describe("reading the file again", () => {
  it("keeps profiles that an older version dropped", () => {
    expect(rereadProfiles({ version: 1, elements: { folder: { s: 2 } } }, seen)).toEqual({ main: p("Main", 2), p1: p("Mobile", 1.2) });
  });
  it("learns nothing from an empty or unreadable file", () => {
    for (const raw of [null, undefined, {}, [], "x"]) expect(rereadProfiles(raw, seen)).toBeNull();
  });
  it("skips damaged profiles and keeps the rest", () => {
    const all = readProfiles({ mainName: 5, elements: null, "profile:p1": p("Mobile", 1.2), "profile:p2": null, "profile:p3": { elements: { folder: { s: "x" }, file: { w: 700 } } }, "profile:__proto__": p("x"), "profile:main": p("y") });
    expect(all).toEqual({ main: p("Main"), p1: p("Mobile", 1.2), p3: { name: "Profile", elements: { file: { w: 700 } } } });
  });
});

describe("profiles in the editor", () => {
  const start = () => new Store(repair(toFile(settings({}), { main: p("Main", 1.1), p1: p("Mobile", 1.2) })), theme());
  it("changes only the profile in use", () => {
    const s = start();
    s.useProfile("p1"); s.select("folder"); s.patch("", { s: 2 });
    expect(s.profiles()).toEqual({ main: p("Main", 1.1), p1: p("Mobile", 2) });
    s.useProfile(MAIN);
    expect(s.data.elements).toEqual({ folder: { s: 1.1 } });
    s.resetAll();
    expect(s.profiles().p1).toEqual(p("Mobile", 2));
  });
  it("forgets undo steps and previews on a switch", () => {
    const s = start();
    s.select("folder"); s.patch("", { s: 2 }); s.openWheel(true); s.suggest();
    s.useProfile("p1");
    expect([s.canUndo, s.previewing]).toEqual([false, false]);
    expect(s.profiles()).toEqual({ main: p("Main", 2), p1: p("Mobile", 1.2) });
  });
  it("starts a new profile from a copy or from the theme", () => {
    const s = start();
    const a = s.createProfile(" Tablet ", "p1");
    expect(s.data.profile).toBe(a);
    expect(s.profiles()[a]).toEqual(p("Tablet", 1.2));
    s.patch("", { w: 700 });
    expect(s.profiles().p1).toEqual(p("Mobile", 1.2));
    const b = s.createProfile("Plain", null);
    expect(s.profiles()[b]).toEqual(p("Plain"));
    expect([s.isNameTaken("mobile "), s.isNameTaken("Mobile", "p1")]).toEqual([true, false]);
  });
  it("returns to the first profile when one is deleted, and never deletes the first", () => {
    const s = start();
    s.useProfile("p1"); s.deleteProfile("p1"); s.deleteProfile(MAIN);
    expect([s.data.profile, Object.keys(s.profiles())]).toEqual([MAIN, [MAIN]]);
  });
  it("keeps undo when another device changes a profile this one isn't using", () => {
    const s = start();
    s.select("folder"); s.patch("", { s: 2 });
    s.takeProfiles({ ...s.profiles(), p1: p("Mobile", 9) }, MAIN);
    expect(s.canUndo).toBe(true);
    s.undo();
    expect(s.data.elements).toEqual({ folder: { s: 1.1 } });
  });
});
