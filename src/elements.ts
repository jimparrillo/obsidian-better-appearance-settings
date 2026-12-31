/**
 * The one list of editable interface elements. It drives the panel, the live styles, the
 * example, and the exported snippet, so adding an element means adding one entry.
 */

export type Scene = "work" | "set" | "pop";

/** "row" is the height of a list row. "lines" is the distance between lines of text. */
export type Height = "row" | "lines";

export interface ElementDef {
  id: string;
  name: string;
  group: string;
  /** Which view of the example shows it. */
  scene: Scene;
  /** Where type settings apply. */
  font: string[];
  /** Where color applies, if that differs from `font`. */
  color?: string[];
  /** The rows whose height can change. */
  row?: string[];
  /** Rows sized by an Obsidian variable instead of by padding. */
  rowVar?: string;
  /** Text that can wrap, so the distance between its lines can change. */
  lines?: boolean;
  /** Markup that shows the element with the parents that theme styles look for: `tag.class[attr=value]`. */
  sample: string;
  /** Obsidian variable for the background behind it. */
  on: string;
  /** The element it follows, when that isn't all interface text. */
  from?: string;
  /** Holds what someone types, so it doesn't take its letter case from all interface text. */
  typed?: boolean;
  /** One short label in a block, where CSS can find the first letter. */
  sentence?: boolean;
}

/** Everything follows this one until it is changed. */
export const ALL = "all";

const PAGE = "--background-primary";
const SIDE = "--background-secondary";
const DOCK = "div.workspace-split.mod-primary-split.mod-left-split.mod-sidedock";
const DRAWER = "div.workspace-drawer.mod-primary.mod-left";
const FILES = `${DOCK}>div.workspace-leaf-content[data-type=file-explorer]>div.nav-files-container`;
const ROOT = "div.workspace-split.mod-root";
/** Property sizes grow with the note's own text. */
const NOTE = `${ROOT}>div.markdown-preview-view`;
const PROPS = `${NOTE}>div.metadata-container>div.metadata-content>div.metadata-properties>div.metadata-property`;
const SETTINGS = "div.modal.mod-settings>div.modal-content.vertical-tabs-container";
const SETTING = `${SETTINGS}>div.vertical-tab-content>div.setting-item`;
const PROMPT = "div.prompt>div.prompt-results>div.suggestion-item.mod-complex";

/**
 * The parts of the app that hold interface text. Notes are left out, wherever they are open.
 * Elements that aren't listed below, such as those of other plugins, take the overall font from here.
 */
const CONTAINERS = [
  ":is(.mod-sidedock, .workspace-drawer) .workspace-leaf-content:not([data-type=\"markdown\"])", ".workspace-sidedock-vault-profile", ".workspace-drawer-header", ".workspace-drawer-tab-options", ".workspace-ribbon", ".workspace-tab-header-container",
  ".view-header", ".status-bar", ".titlebar", ".metadata-container", ".empty-state", ".modal", ".prompt", ".menu", ".notice", ".tooltip", ".suggestion-container",
];

const heading = (pane: string) => `.${pane} > .tree-item-self`;
const HEADINGS = [heading("backlink-pane"), heading("outgoing-link-pane")];
const FIELDS = [".modal input:is([type=\"text\"], [type=\"search\"], [type=\"number\"])", ".modal .dropdown", ".modal textarea"];
const VALUES = [".metadata-input-longtext", ".metadata-input-text", ".metadata-input-number", ".metadata-link-inner"].map((s) => `.metadata-property-value ${s}`);

const inGroup = (group: string, scene: Scene, defs: Omit<ElementDef, "group" | "scene">[]): ElementDef[] => defs.map((d) => ({ ...d, group, scene }));

export const ELEMENTS: ElementDef[] = [
  { id: ALL, name: "All interface text", group: "Everything", scene: "work", font: CONTAINERS, sample: `${DOCK}>div.workspace-leaf-content>div.tree-item-self>div.tree-item-inner`, on: SIDE, sentence: true },
  ...inGroup("Sidebars", "work", [
    { id: "folder", name: "Folder", font: [".nav-folder-title-content"], row: [".nav-folder-title"], sample: `${FILES}>div.tree-item.nav-folder>div.tree-item-self.nav-folder-title.is-clickable>div.tree-item-inner.nav-folder-title-content`, on: SIDE, sentence: true },
    { id: "file", name: "File", font: [".nav-file-title:not(.is-active) .nav-file-title-content"], row: [".nav-file-title"], sample: `${FILES}>div.tree-item.nav-file>div.tree-item-self.nav-file-title.is-clickable>div.tree-item-inner.nav-file-title-content`, on: SIDE, sentence: true },
    { id: "active", name: "Active file", from: "file", font: [".nav-file-title.is-active .nav-file-title-content"], sample: `${FILES}>div.tree-item.nav-file>div.tree-item-self.nav-file-title.is-clickable.is-active>div.tree-item-inner.nav-file-title-content`, on: SIDE, sentence: true },
    { id: "filetype", name: "File type label", font: [".nav-file-tag"], sample: `${FILES}>div.tree-item.nav-file>div.tree-item-self.nav-file-title.is-clickable>div.nav-file-tag`, on: SIDE },
    { id: "section", name: "Section heading", font: HEADINGS.map((s) => `${s} .tree-item-inner`), row: HEADINGS, sample: `${DOCK}>div.workspace-leaf-content[data-type=backlink]>div.backlink-pane>div.tree-item-self.is-clickable>div.tree-item-inner`, on: SIDE, sentence: true },
    { id: "outline", name: "Outline item", font: ["[data-type=\"outline\"] .tree-item-inner"], row: ["[data-type=\"outline\"] .tree-item-self"], sample: `${DOCK}>div.workspace-leaf-content[data-type=outline]>div.tree-item>div.tree-item-self.is-clickable>div.tree-item-inner`, on: SIDE, sentence: true },
    { id: "taglist", name: "Tag in the tag list", font: [".tag-pane-tag .tree-item-inner"], row: [".tag-pane-tag"], sample: `${DOCK}>div.workspace-leaf-content[data-type=tag]>div.tag-container>div.tree-item>div.tree-item-self.tag-pane-tag.is-clickable>div.tree-item-inner`, on: SIDE, sentence: true },
    { id: "count", name: "Count", font: [".tree-item-flair"], sample: `${DOCK}>div.workspace-leaf-content[data-type=tag]>div.tag-container>div.tree-item>div.tree-item-self.tag-pane-tag.is-clickable>div.tree-item-flair-outer>span.tree-item-flair`, on: SIDE },
    { id: "result", name: "Search result title", font: [".search-result-file-title .tree-item-inner"], row: [".search-result-file-title"], sample: `${DOCK}>div.workspace-leaf-content[data-type=search]>div.search-result-container>div.tree-item.search-result>div.tree-item-self.search-result-file-title.is-clickable>div.tree-item-inner`, on: SIDE, sentence: true },
    { id: "match", name: "Search result text", font: [".search-result-file-match"], lines: true, sample: `${DOCK}>div.workspace-leaf-content[data-type=search]>div.search-result-container>div.tree-item.search-result>div.search-result-file-matches>div.search-result-file-match`, on: PAGE },
    { id: "vault", name: "Vault name", font: [".workspace-drawer-vault-name", ".workspace-drawer.mod-left .workspace-drawer-header-name-text"], sample: `${DOCK}>div.workspace-sidedock-vault-profile>div.workspace-drawer-vault-switcher>div.workspace-drawer-vault-name`, on: SIDE, sentence: true },
  ]),
  ...inGroup("Tabs and status bar", "work", [
    { id: "tab", name: "Tab", font: [".workspace-tab-header-container .workspace-tab-header:not(.is-active) .workspace-tab-header-inner-title"], sample: `${ROOT}>div.workspace-tab-header-container>div.workspace-tab-header-container-inner>div.workspace-tab-header>div.workspace-tab-header-inner>div.workspace-tab-header-inner-title`, on: SIDE, sentence: true },
    { id: "activetab", name: "Active tab", from: "tab", font: [".workspace-tab-header-container .workspace-tab-header.is-active .workspace-tab-header-inner-title"], sample: `${ROOT}>div.workspace-tabs.mod-active>div.workspace-tab-header-container>div.workspace-tab-header-container-inner>div.workspace-tab-header.is-active>div.workspace-tab-header-inner>div.workspace-tab-header-inner-title`, on: PAGE, sentence: true },
    { id: "path", name: "Folder path", font: [".view-header-breadcrumb"], sample: `${ROOT}>div.view-header>div.view-header-title-container>div.view-header-title-parent>span.view-header-breadcrumb`, on: PAGE, sentence: true },
    { id: "title", name: "Note title in the header", font: [".view-header-title"], sample: `${ROOT}>div.workspace-leaf.mod-active>div.view-header>div.view-header-title-container>div.view-header-title`, on: PAGE, sentence: true },
    { id: "status", name: "Status bar", font: [".status-bar-item"], sample: "div.status-bar>div.status-bar-item", on: SIDE },
  ]),
  ...inGroup("Properties", "work", [
    { id: "props", name: "Properties heading", font: [".metadata-properties-title"], sample: `${NOTE}>div.metadata-container>div.metadata-properties-heading>div.metadata-properties-title`, on: PAGE, sentence: true },
    { id: "prop", name: "Property name", font: [".metadata-property-key-input"], row: [".metadata-container"], rowVar: "--metadata-input-height", sample: `${PROPS}>div.metadata-property-key>input.metadata-property-key-input[type=text]`, on: PAGE },
    { id: "value", name: "Property value", typed: true, font: [...VALUES, ".metadata-property-value .multi-select-pill-content"], color: VALUES, sample: `${PROPS}>div.metadata-property-value>div.metadata-input-longtext`, on: PAGE },
  ]),
  ...inGroup("Settings", "set", [
    { id: "navgroup", name: "Settings menu heading", font: [".vertical-tab-header-group-title"], lines: true, sample: `${SETTINGS}>div.vertical-tab-header>div.vertical-tab-header-group>div.vertical-tab-header-group-title`, on: SIDE, sentence: true },
    { id: "nav", name: "Settings menu item", font: [".vertical-tab-nav-item", ".vertical-tab-nav-item-title"], color: [".vertical-tab-nav-item:not(.is-active)"], row: [".vertical-tab-nav-item"], sample: `${SETTINGS}>div.vertical-tab-header>div.vertical-tab-header-group>div.vertical-tab-header-group-items>div.vertical-tab-nav-item>div.vertical-tab-nav-item-title`, on: SIDE },
    { id: "setsection", name: "Settings section", font: [".setting-item-heading .setting-item-name"], lines: true, sample: `${SETTING}.setting-item-heading>div.setting-item-info>div.setting-item-name`, on: PAGE, sentence: true },
    { id: "setname", name: "Setting name", font: [".setting-item:not(.setting-item-heading) .setting-item-name"], lines: true, sample: `${SETTING}>div.setting-item-info>div.setting-item-name`, on: PAGE, sentence: true },
    { id: "setdesc", name: "Setting description", font: [".setting-item-description"], lines: true, sample: `${SETTING}>div.setting-item-info>div.setting-item-description`, on: PAGE },
    { id: "button", name: "Button", font: [".modal button:not(.clickable-icon)"], color: [".modal button:not(.clickable-icon, .mod-cta, .mod-warning, .mod-destructive)"], sample: `${SETTING}>div.setting-item-control>button`, on: "--interactive-normal" },
    { id: "field", name: "Text field and dropdown", typed: true, font: FIELDS, sample: `${SETTING}>div.setting-item-control>input[type=text]`, on: "--background-modifier-form-field" },
  ]),
  ...inGroup("Menus and dialogs", "pop", [
    { id: "menu", name: "Menu item", font: [".menu-item:not(.is-label) .menu-item-title"], color: [".menu-item:not(.is-label, .is-warning, .is-disabled) .menu-item-title"], row: [".menu-item"], sample: "div.menu>div.menu-scroll>div.menu-group>div.menu-item>div.menu-item-title", on: SIDE, sentence: true },
    { id: "dialogtitle", name: "Dialog title", font: [".modal:not(.mod-settings) .modal-title"], lines: true, sample: "div.modal>div.modal-header>div.modal-title", on: PAGE, sentence: true },
    { id: "dialogtext", name: "Dialog text", font: [".modal:not(.mod-settings) .modal-content > p"], lines: true, sample: "div.modal>div.modal-content>p", on: PAGE },
    { id: "search", name: "Command palette field", typed: true, font: ["input.prompt-input"], sample: "div.prompt>div.prompt-input-container>input.prompt-input[type=text]", on: PAGE },
    { id: "command", name: "Command palette result", font: [".prompt .suggestion-item"], row: [".prompt .suggestion-item"], sample: PROMPT, on: PAGE },
    { id: "keys", name: "Keyboard shortcut", font: [".suggestion-hotkey", ".setting-hotkey"], sample: `${PROMPT}>div.suggestion-aux>kbd.suggestion-hotkey`, on: PAGE },
    { id: "hint", name: "Command palette hint", font: [".prompt-instructions"], sample: "div.prompt>div.prompt-instructions", on: PAGE },
    { id: "notice", name: "Notice", font: [".notice"], lines: true, sample: "div.notice-container>div.notice", on: "--background-modifier-message" },
    { id: "tooltip", name: "Tooltip", font: [".tooltip"], lines: true, sample: "div.tooltip", on: "--background-modifier-message" },
  ]),
];

/** Phones and tablets keep side panes in drawers, and hide the parts of the workspace that aren't in use. */
export function sampleFor(def: ElementDef, mobile: boolean): string {
  if (!mobile) return def.sample;
  if (def.id === "vault") return `${DRAWER}>div.workspace-drawer-header>div.workspace-drawer-header-name>span.workspace-drawer-header-name-text`;
  return def.sample.replace(DOCK, DRAWER).replace(ROOT, `${ROOT}.mod-visible`).replace("div.workspace-tabs", "div.workspace-tabs.mod-visible");
}

const byId = new Map(ELEMENTS.map((e) => [e.id, e]));
export const isElement = (id: string) => byId.has(id);
export function element(id: string): ElementDef {
  const e = byId.get(id);
  if (!e) throw new Error(`Unknown element: ${id}`);
  return e;
}

/** What height means for an element, or null where its surroundings set the height. */
export const heightOf = (def: ElementDef): Height | null => (def.row || def.id === ALL ? "row" : def.lines ? "lines" : null);
/** What an element takes its missing settings from. */
export const parentOf = (def: ElementDef): string | null => (def.id === ALL ? null : (def.from ?? ALL));
