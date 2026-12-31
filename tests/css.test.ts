import { describe, expect, it } from "vitest";
import { className, snippet, switchedRules } from "../src/css";
import { ALL, ELEMENTS } from "../src/elements";
import { declare } from "../src/resolve";
import { families, settings, theme } from "./helpers";

const everything = { f: "Roboto Flex", w: 500, i: true, s: 1.2, a: { wdth: 80, GRAD: 10 }, t: "sentence" as const, sc: true, ls: 0.02, h: 1.3, c: { dark: "#123456" } };

describe("styles", () => {
  it("has a switched rule for every declaration the resolver can make", () => {
    const rules = switchedRules();
    for (const e of ELEMENTS)
      for (const t of ["sentence", "upper"] as const)
        for (const d of declare(settings({ [e.id]: { ...everything, t } }), theme(), families, "dark")) expect(rules).toContain(`.${className(d.id, d.prop)}.`);
  });
  it("never reaches outside its own switch", () => {
    for (const line of switchedRules().split("\n").filter((l) => l.includes("{"))) expect(line).toMatch(/^body\.better-appearance-settings-/);
  });
  it("leaves note content and the app-wide variables alone", () => {
    const rules = switchedRules();
    expect(rules).not.toMatch(/markdown-(rendered|preview|source)|\.cm-|inline-title/);
    expect(rules).not.toMatch(/^body[^ ]* \{/m);
    expect(rules).toContain('.workspace-leaf-content:not([data-type="markdown"])');
  });
  it("exports literal values, with colors kept to their mode", () => {
    const css = snippet(settings({ folder: { f: "Roboto Flex", w: 640, ls: 0.03, h: 1.5, c: { dark: "#ff657a", light: "#7852ee" } }, [ALL]: { s: 1.1 } }), theme(), families);
    expect(css).not.toContain("var(--better-appearance-settings");
    expect(css).toMatch(/theme-dark[^{]*nav-folder[^{]*\{[^}]*#ff657a/);
    expect(css).toMatch(/theme-light[^{]*nav-folder[^{]*\{[^}]*#7852ee/);
    expect(css).toContain("letter-spacing: 0.03em;");
    expect(css).toMatch(/nav-folder-title \{ height: auto; padding-block: [\d.]+px; \}/);
  });
  it("exports the exact fonts behind a width", () => {
    const css = snippet(settings({ folder: { f: "Mynor", w: 700, a: { wdth: 75 } } }), theme(), families);
    expect(css).toContain('@font-face { font-family: "BAS Mynor Condensed"; src: local("Mynor-BoldCondensed"); font-weight: 700; font-style: normal; }');
    expect(css).not.toContain('font-family: "BAS Mynor";');
  });
});
