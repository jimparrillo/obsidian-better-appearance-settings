import { Platform, setIcon, type Component } from "obsidian";
import { ALL, ELEMENTS, element, sampleFor, type Scene } from "./elements";
import { buildSample } from "./measure";

const FILES = "div.workspace-leaf-content[data-type=file-explorer]>div.nav-files-container";

/**
 * The live example: a small version of the app, built from Obsidian's own class names so that the
 * theme and the plugin's styles both reach it. It has no behavior of its own.
 */
export class Specimen {
  readonly root: HTMLElement;
  private shown = "";
  private marked = "";

  constructor(parent: HTMLElement, private owner: Component, pick: (id: string) => void) {
    this.root = parent.createDiv({ cls: "better-appearance-settings-note" });
    // Captured first, so nothing in the example acts like the real control it copies.
    for (const type of ["click", "auxclick", "mousedown", "contextmenu"] as const)
      this.owner.registerDomEvent(this.root, type, (event) => {
        event.preventDefault();
        event.stopPropagation();
        const id = type === "click" ? this.identify(event.target as Element) : null;
        if (id) pick(id);
      }, { capture: true });
    this.owner.registerDomEvent(this.root, "mouseover", (event) => event.stopPropagation(), { capture: true });
  }

  /** The element at a point. A click on a row's edge counts as its text. */
  identify(from: Element): string | null {
    for (let node: Element | null = from; node && node !== this.root; node = node.parentElement) {
      const at = node;
      const def = ELEMENTS.find((e) => e.id !== ALL && e.font.some((s) => at.matches(s)));
      if (def) return def.id;
      const row = ELEMENTS.find((e) => !e.rowVar && e.row?.some((s) => at.matches(s)));
      const inside = row && ELEMENTS.find((e) => at.querySelector(e.font.join(",")) && (e.id === row.id || e.from === row.id));
      if (inside) return inside.id;
    }
    return null;
  }

  /** Shows one part of the app, or one element by itself. */
  show(selected: string, single: boolean, scene: Scene): void {
    const key = single ? selected : `scene:${scene}`;
    if (key !== this.shown) {
      this.shown = key;
      this.marked = "";
      this.root.empty();
      this.root.toggleClass("better-appearance-settings-single", single);
      if (single) this.fill(buildSample(this.root.createDiv({ cls: "better-appearance-settings-alone" }), sampleFor(element(selected), Platform.isMobile)), element(selected).name);
      else SCENES[scene](this.root.createDiv({ cls: `better-appearance-settings-scene better-appearance-settings-${scene}` }));
      for (const field of this.root.findAll("input, button")) field.tabIndex = -1;
    }
    this.mark(selected);
  }

  private fill(el: HTMLElement, text: string): void {
    if (el.instanceOf(HTMLInputElement)) el.value = text;
    else el.setText(text);
  }

  private mark(selected: string): void {
    for (const n of this.root.findAll(".better-appearance-settings-selected")) n.removeClass("better-appearance-settings-selected");
    if (selected === ALL) return;
    const chosen = this.root.findAll(element(selected).font.join(","));
    for (const n of chosen) n.addClass("better-appearance-settings-selected");
    if (this.marked !== selected) chosen[0]?.scrollIntoView({ block: "nearest" });
    this.marked = selected;
  }
}

/** Adds markup from a path, with text in the innermost element. */
function put(parent: HTMLElement, path: string, text = ""): HTMLElement {
  const el = buildSample(parent, path);
  if (el.instanceOf(HTMLInputElement)) el.value = text;
  else if (text) el.setText(text);
  return el;
}

function work(box: HTMLElement): void {
  const mobile = Platform.isMobile;
  const left = box.createDiv({ cls: mobile ? "workspace-drawer mod-primary mod-left" : "workspace-split mod-primary-split mod-left-split mod-sidedock" });
  const files = put(left, FILES);
  const row = (depth: number, kind: "folder" | "file", name: string, extra = "") => {
    const self = put(files, `div.tree-item.nav-${kind}>div.tree-item-self.nav-${kind}-title.is-clickable${extra}`);
    self.setCssProps({ "--better-appearance-settings-depth": String(depth) });
    self.addClass("better-appearance-settings-depth");
    put(self, `div.tree-item-inner.nav-${kind}-title-content`, name);
    return self;
  };
  row(0, "folder", "Reading");
  row(1, "file", "Field notes");
  row(0, "folder", "Studio");
  row(1, "folder", "Prints");
  row(2, "file", "Reduction woodcut", ".is-active");
  row(2, "file", "Ink mixing chart");
  put(row(2, "file", "Press layout"), "div.nav-file-tag", "canvas");
  row(0, "folder", "Teaching");
  put(left, mobile ? "div.workspace-drawer-header>div.workspace-drawer-header-name>span.workspace-drawer-header-name-text" : "div.workspace-sidedock-vault-profile>div.workspace-drawer-vault-switcher>div.workspace-drawer-vault-name", "Studio vault");

  const main = box.createDiv({ cls: "workspace-split mod-root mod-visible" });
  const tabs = put(main, "div.workspace-tabs.mod-active.mod-visible.mod-top>div.workspace-tab-header-container>div.workspace-tab-header-container-inner");
  put(tabs, "div.workspace-tab-header.is-active.mod-active>div.workspace-tab-header-inner>div.workspace-tab-header-inner-title", "Reduction woodcut");
  put(tabs, "div.workspace-tab-header>div.workspace-tab-header-inner>div.workspace-tab-header-inner-title", "Edition log");
  const title = put(main, "div.workspace-leaf.mod-active>div.view-header>div.view-header-title-container");
  const path = put(title, "div.view-header-title-parent");
  for (const folder of ["Studio", "Prints"]) {
    put(path, "span.view-header-breadcrumb", folder);
    put(path, "span.view-header-breadcrumb-separator", "/");
  }
  put(title, "div.view-header-title", "Reduction woodcut");
  const props = put(main, "div.metadata-container");
  put(props, "div.metadata-properties-heading>div.metadata-properties-title", "Properties");
  const list = put(props, "div.metadata-content>div.metadata-properties");
  for (const [name, value, icon] of [["status", "Proofing", "text"], ["medium", "Relief print", "text"], ["edition", "24", "binary"]]) {
    const line = put(list, "div.metadata-property");
    const key = put(line, "div.metadata-property-key");
    setIcon(put(key, "span.metadata-property-icon"), icon);
    put(key, "input.metadata-property-key-input[type=text]", name);
    put(line, "div.metadata-property-value>div.metadata-input-longtext", value);
  }
  const lines = main.createDiv({ cls: "better-appearance-settings-lines", attr: { "aria-hidden": "true" } });
  for (let i = 0; i < 6; i++) lines.createDiv();
  const status = put(main, "div.status-bar");
  for (const text of ["3 backlinks", "412 words"]) put(status, "div.status-bar-item", text);

  const right = box.createDiv({ cls: mobile ? "workspace-drawer mod-secondary mod-right" : "workspace-split mod-right-split mod-sidedock" });
  const pane = (type: string, cls: string) => put(right, `div.workspace-leaf-content[data-type=${type}]>div.${cls}`);
  const outline = pane("outline", "better-appearance-settings-pane");
  for (const text of ["Planning the colors", "Materials", "Ink per layer"]) put(outline, "div.tree-item>div.tree-item-self.is-clickable>div.tree-item-inner", text);
  const tags = pane("tag", "tag-container");
  for (const [text, count] of [["printmaking", "18"], ["studio", "9"]]) {
    const self = put(tags, "div.tree-item>div.tree-item-self.tag-pane-tag.is-clickable");
    put(self, "div.tree-item-inner", text);
    put(self, "div.tree-item-flair-outer>span.tree-item-flair", count);
  }
  const links = pane("backlink", "backlink-pane");
  const head = put(links, "div.tree-item-self.is-clickable");
  put(head, "div.tree-item-inner", "Linked mentions");
  put(head, "div.tree-item-flair-outer>span.tree-item-flair", "1");
  const result = put(links, "div.search-result-container>div.tree-item.search-result");
  put(result, "div.tree-item-self.search-result-file-title.is-clickable>div.tree-item-inner", "Ink mixing chart");
  put(result, "div.search-result-file-matches>div.search-result-file-match", "Yellow ochre goes down first in the reduction woodcut.");
}

function set(box: HTMLElement): void {
  const modal = put(box, "div.modal.mod-settings.mod-sidebar-layout>div.modal-content.vertical-tabs-container");
  const nav = put(modal, "div.vertical-tab-header");
  for (const [name, items] of [["Options", ["General", "Editor", "Appearance", "Hotkeys"]], ["Core plugins", ["Backlinks", "Daily notes"]], ["Community plugins", ["Better Appearance Settings"]]] as const) {
    const group = put(nav, "div.vertical-tab-header-group");
    put(group, "div.vertical-tab-header-group-title", name);
    const list = put(group, "div.vertical-tab-header-group-items");
    for (const item of items) put(list, `div.vertical-tab-nav-item${item === "Appearance" ? ".is-active" : ""}>div.vertical-tab-nav-item-title`, item);
  }
  const page = put(modal, "div.vertical-tab-content-container>div.vertical-tab-content");
  const setting = (name: string, desc: string, control: string, text: string) => {
    const item = put(page, "div.setting-item");
    const info = put(item, "div.setting-item-info");
    put(info, "div.setting-item-name", name);
    put(info, "div.setting-item-description", desc);
    put(item, `div.setting-item-control>${control}`, text);
  };
  setting("Themes", "Manage installed themes and browse community themes.", "button", "Manage");
  put(page, "div.setting-item.setting-item-heading>div.setting-item-info>div.setting-item-name", "Font");
  setting("Interface font", "Set base font for all of Obsidian.", "button", "Manage");
  setting("Text font", "Set font for editing and reading views.", "button", "Manage");
  setting("Font size", "Font size in pixels that affects editing and reading views.", "input[type=text]", "16");
}

function pop(box: HTMLElement): void {
  const menu = put(box, "div.menu>div.menu-scroll");
  for (const group of [["Open in new tab", "Open to the right"], ["Rename…", "Move file to…", "Bookmark…"], ["Copy path"]]) {
    if (menu.childElementCount) put(menu, "div.menu-separator");
    const part = put(menu, "div.menu-group");
    for (const text of group) put(part, `div.menu-item.tappable${text === "Rename…" ? ".selected" : ""}>div.menu-item-title`, text);
  }
  const dialog = put(box, "div.modal");
  put(dialog, "div.modal-header>div.modal-title", "Delete file");
  put(dialog, "div.modal-content>p", "Are you sure you want to delete “Edition log”?");
  const buttons = put(dialog, "div.modal-button-container");
  for (const text of ["Delete", "Cancel"]) put(buttons, "button", text);
  const prompt = put(box, "div.prompt");
  put(prompt, "div.prompt-input-container>input.prompt-input[type=text]", "open");
  const results = put(prompt, "div.prompt-results");
  for (const [text, keys] of [["Open quick switcher", "Ctrl O"], ["Open graph view", "Ctrl G"], ["Open today’s daily note", ""]]) {
    const item = put(results, `div.suggestion-item.mod-complex${text.includes("quick") ? ".is-selected" : ""}`);
    put(item, "div.suggestion-content>div.suggestion-title", text);
    if (keys) put(item, "div.suggestion-aux>kbd.suggestion-hotkey", keys);
  }
  const hints = put(prompt, "div.prompt-instructions");
  for (const [key, text] of [["↑↓", "to navigate"], ["↵", "to use"], ["esc", "to dismiss"]]) {
    const hint = put(hints, "div.prompt-instruction");
    put(hint, "span.prompt-instruction-command", key);
    put(hint, "span", text);
  }
  put(box, "div.notice", "Saved to the snippets folder.");
  put(box, "div.tooltip", "New note");
}

const SCENES: Record<Scene, (box: HTMLElement) => void> = { work, set, pop };
