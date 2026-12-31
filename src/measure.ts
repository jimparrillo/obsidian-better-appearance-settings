import { mix, parseHex } from "./color";
import { ALL, ELEMENTS, sampleFor } from "./elements";
import { SIZES, type Baseline, type Theme } from "./resolve";

export const CLASS = "better-appearance-settings-";

/** Builds markup from a path such as `ul>li.task[data-task=x]` and returns the innermost element. */
export function buildSample(parent: HTMLElement, path: string): HTMLElement {
  let at = parent;
  for (const step of path.split(">")) {
    const [, tag, classes, attr] = /^([a-z0-9]+)((?:\.[\w-]+)*)(?:\[(.+)\])?$/.exec(step) ?? [];
    at = at.createEl(tag as keyof HTMLElementTagNameMap, { cls: classes ? classes.slice(1).split(".") : [] });
    if (attr) at.setAttribute(attr.split("=")[0], attr.split("=")[1]);
  }
  return at;
}

/** Turns any CSS color into hex, laying see-through colors over the page. */
function painter(doc: Document): (css: string, under?: string) => string {
  const canvas = doc.createElement("canvas");
  canvas.width = canvas.height = 1;
  const cx = canvas.getContext("2d", { willReadFrequently: true });
  return (css, under = "#000000") => {
    if (!cx) return parseHex(css) ?? "#808080";
    cx.clearRect(0, 0, 1, 1);
    cx.fillStyle = "#808080";
    cx.fillStyle = css;
    cx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data;
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    return a === 255 ? hex : mix(under, hex, a / 255);
  };
}

const OFFSTAGE = { position: "absolute", top: "0", left: "0", width: "900px", height: "0", overflow: "hidden", visibility: "hidden" };

/** Reads the theme as it looks without the plugin. Runs in one go, so nothing flickers. */
export function measureTheme(doc: Document): Theme {
  const body = doc.body;
  const ours = [...body.classList].filter((c) => c.startsWith(CLASS));
  body.removeClasses(ours);
  const host = body.createDiv();
  // Set here because this can run before the plugin's stylesheet has loaded.
  host.setCssProps(OFFSTAGE);
  try {
    const win = doc.defaultView ?? activeWindow;
    const paint = painter(doc);
    const probe = host.createSpan();
    const variable = (name: string) => {
      probe.setCssStyles({ color: `var(${name})` });
      return win.getComputedStyle(probe).color;
    };
    const size = (name: string, fallback: number) => {
      probe.setCssStyles({ fontSize: `var(--font-${name}, ${fallback}px)` });
      return parseFloat(win.getComputedStyle(probe).fontSize) || fallback;
    };
    const page = paint(variable("--background-primary"));
    const base: Record<string, Baseline> = {};
    for (const def of ELEMENTS) {
      const el = buildSample(host, sampleFor(def, body.hasClass("is-mobile")));
      if (!(el.instanceOf(HTMLInputElement))) el.setText("Hg");
      const css = win.getComputedStyle(el);
      const px = parseFloat(css.fontSize) || 13;
      const line = parseFloat(css.lineHeight) || px * 1.2;
      const surface = paint(variable(def.on), page);
      const row = def.row && el.closest<HTMLElement>(def.id === ALL ? ".tree-item-self" : def.row.join(","));
      const height = def.rowVar ? parseFloat(css.height) : row ? row.getBoundingClientRect().height : line;
      base[def.id] = {
        family: css.fontFamily,
        weight: Number(css.fontWeight) || 400,
        italic: css.fontStyle !== "normal",
        size: px,
        letters: css.textTransform === "uppercase" ? "upper" : css.textTransform === "capitalize" ? "title" : "none",
        smallCaps: /small-caps/.test(css.fontVariantCaps),
        spacing: Math.round(((parseFloat(css.letterSpacing) || 0) / px) * 1000) / 1000,
        line,
        height: height || line,
        color: paint(css.color, surface),
        surface,
      };
    }
    const names = ["red", "orange", "yellow", "green", "cyan", "blue", "purple", "pink"];
    return {
      base,
      sizes: SIZES.map((name, i) => size(name, [12, 13, 15, 20][i])),
      palette: [...new Set(names.map((n) => paint(variable(`--color-${n}`), page)))],
    };
  } finally {
    host.remove();
    body.addClasses(ours);
  }
}
