import { afterEach, describe, expect, it, vi } from "vitest";
import { FontBook } from "../src/fontbook";

describe("choosing a font", () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("goes ahead when the font's file never opens", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", globalThis);
    const file = { family: "Meta Pro", style: "Regular", postscriptName: "MetaPro", blob: () => new Promise<Blob>(() => {}) };
    const book = new FontBook([]);
    await book.load({ queryLocalFonts: () => Promise.resolve([file]) } as never);
    const chosen = vi.fn();
    void book.check("Meta Pro").then(chosen);
    await vi.advanceTimersByTimeAsync(2000);
    expect(chosen).toHaveBeenCalled();
  });
});
