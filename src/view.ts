import { ItemView, Menu, Modal, Notice, Platform, setIcon, Setting, type App, type WorkspaceLeaf } from "obsidian";
import { hexToHsl, HARMONIES, mix, type Harmony } from "./color";
import { ALL, ELEMENTS, element, heightOf, parentOf, type Scene } from "./elements";
import type { Axis } from "./fvar";
import { versionsOf, weightsOf, widthsOf, type Cut, type Family } from "./fonts";
import type BetterAppearancePlugin from "./main";
import { MAIN } from "./profiles";
import { resolve, toggleCase, type Resolved } from "./resolve";
import { Specimen } from "./specimen";

const SCENES: [Scene, string][] = [["work", "Workspace"], ["set", "Settings"], ["pop", "Menus and dialogs"]];
export const VIEW_TYPE = "better-appearance-settings-view";
const OTHER_FONT = "\u0000other";
/** Phones and tablets get their list from a computer. */
const NO_LIST = "To see your fonts and their weights here, open this vault in Obsidian on your computer with this plugin on, then let it sync.";

/** Small caps goes with any of the others, which replace each other. */
const CASES = [["small", "Small caps"], ["upper", "All caps"], ["title", "Title case"], ["sentence", "Sentence case"]] as const;

/** Typographers' fine-tuning axes, such as XOPQ, sit apart from the ones people reach for. */
const isParametric = (a: Axis) => a.hidden || /^[XY][A-Z]{3}$/.test(a.tag);

/** Without this, dragging the control on a phone or tablet also swipes the side panels open. Obsidian ignores `touch-action` in a stylesheet. */
const NO_SWIPE = { "data-ignore-swipe": "true" };

export class EditorView extends ItemView {
  private ui!: ReturnType<EditorView["build"]>;
  private specimen!: Specimen;
  private fontsShown = "";
  private fineShown = "";
  private profilesShown = "";
  private frame = 0;

  constructor(leaf: WorkspaceLeaf, private plugin: BetterAppearancePlugin) {
    super(leaf);
  }

  getViewType(): string { return VIEW_TYPE; }
  getDisplayText(): string { return "Interface type editor"; }
  getIcon(): string { return "a-large-small"; }

  private get store() { return this.plugin.store; }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("better-appearance-settings-view");
    this.ui = this.build(this.contentEl);
    this.draw();
    if (!this.plugin.fonts.loaded) await this.plugin.loadFonts();
    this.draw();
  }

  async onClose(): Promise<void> {
    this.contentEl.ownerDocument.defaultView?.cancelAnimationFrame(this.frame);
    this.store.wheelOpen = false;
  }

  /** Redraws once per frame, however fast changes arrive. */
  update(): void {
    if (!this.ui) return;
    const win = this.contentEl.ownerDocument.defaultView ?? activeWindow;
    win.cancelAnimationFrame(this.frame);
    this.frame = win.requestAnimationFrame(() => this.draw());
  }

  // ---- Building ----------------------------------------------------------------

  /** A label with a reset that appears once the setting differs from the theme. */
  private label(parent: HTMLElement, text: string, reset: () => void, target?: string) {
    const row = parent.createDiv({ cls: "better-appearance-settings-label" });
    row.createEl("label", { text, attr: target ? { for: target } : {} });
    const icon = row.createDiv({ cls: "clickable-icon", attr: { role: "button", tabindex: "0", "aria-label": `Reset ${text.toLowerCase()} to the theme` } });
    setIcon(icon, "rotate-ccw");
    icon.addEventListener("click", reset);
    icon.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); reset(); } });
    return { row, icon };
  }

  private menuButton(parent: HTMLElement, icon: string, name: string, menu: () => Menu): void {
    const el = parent.createDiv({ cls: "clickable-icon", attr: { role: "button", tabindex: "0", "aria-haspopup": "menu", "aria-label": name } });
    setIcon(el, icon);
    const open = () => {
      const { bottom, left, right } = el.getBoundingClientRect();
      const atStart = left < (el.ownerDocument.defaultView?.innerWidth ?? 0) / 2;
      menu().showAtPosition({ x: atStart ? left : right, y: bottom, left: !atStart }, el.ownerDocument);
    };
    this.registerDomEvent(el, "click", open);
    this.registerDomEvent(el, "keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
  }

  private build(root: HTMLElement) {
    const { store } = this;
    const button = (parent: HTMLElement, text: string, run: () => void, cls = "") => {
      const b = parent.createEl("button", { text, cls });
      this.registerDomEvent(b, "click", run);
      return b;
    };
    const label = this.label.bind(this);
    const uid = `better-appearance-settings-${Math.random().toString(36).slice(2, 8)}`;

    const bar = root.createDiv({ cls: "better-appearance-settings-toolbar" });
    const profileBox = bar.createDiv({ cls: "better-appearance-settings-profile" });
    profileBox.createEl("label", { text: "Profile", attr: { for: `${uid}-profile` } });
    const profile = profileBox.createEl("select", { cls: "dropdown", attr: { id: `${uid}-profile` } });
    this.registerDomEvent(profile, "change", () => this.plugin.useProfile(profile.value));
    this.menuButton(profileBox, "more-horizontal", "Profile options", () => this.profileMenu());
    const mode = bar.createSpan({ cls: "better-appearance-settings-mode" });
    const original = button(bar, "Show original", () => this.plugin.setPaused(!store.data.paused));
    const undo = button(bar, "Undo", () => store.undo());
    this.menuButton(bar, "more-vertical", "More options", () => this.moreMenu());

    const preview = root.createDiv({ cls: "better-appearance-settings-preview-bar", attr: { role: "status" } });
    preview.createSpan({ text: "Previewing this palette. The wheel moves every assigned color until you keep it." });
    button(preview, "Go back", () => store.drop());
    button(preview, "Keep it", () => store.keep(), "mod-cta");

    const panes = root.createDiv({ cls: "better-appearance-settings-panes" });
    const form = panes.createDiv({ cls: "better-appearance-settings-form" });
    const divider = panes.createDiv({ cls: "better-appearance-settings-divider", attr: { role: "separator", "aria-orientation": "vertical", "aria-label": "Resize panes", tabindex: "0" } });
    const example = panes.createDiv({ cls: "better-appearance-settings-example" });
    this.dragDivider(panes, divider);

    // Element and type
    form.createDiv({ cls: "better-appearance-settings-label" }).createEl("label", { text: "Element", attr: { for: `${uid}-element` } });
    const pick = form.createEl("select", { cls: "dropdown", attr: { id: `${uid}-element` } });
    for (const group of new Set(ELEMENTS.map((e) => e.group))) {
      const box = pick.createEl("optgroup", { attr: { label: group } });
      for (const e of ELEMENTS) if (e.group === group) box.createEl("option", { value: e.id, text: e.name });
    }
    this.registerDomEvent(pick, "change", () => store.select(pick.value));

    const type = form.createDiv();
    const fontLabel = label(type, "Font", () => { void this.chooseFont(undefined); }, `${uid}-font`);
    const font = type.createEl("select", { cls: "dropdown", attr: { id: `${uid}-font` } });
    this.registerDomEvent(font, "change", () => {
      if (font.value === OTHER_FONT) new TextModal(this.app, "Use another font", "Font name", "", (name) => { const id = this.plugin.fonts.named(name); if (id) void this.chooseFont(id); }).open();
      else void this.chooseFont(font.value || undefined);
      this.update();
    });

    const trio = form.createDiv({ cls: "better-appearance-settings-trio" });
    const sizeBox = trio.createDiv();
    const sizeLabel = label(sizeBox, "Size", () => store.patch("", { s: undefined }), `${uid}-size`);
    const size = sizeBox.createEl("input", { type: "number", attr: { id: `${uid}-size`, min: "6", max: "60", step: "0.5" } });
    this.registerDomEvent(size, "input", () => {
      const px = Number(size.value);
      const overall = store.selected === ALL ? 1 : (store.data.elements[ALL]?.s ?? 1);
      if (px >= 6 && px <= 60) store.patch("size", { s: Math.round((px / (store.theme.base[store.selected].size * overall)) * 10000) / 10000 });
    });
    this.registerDomEvent(size, "blur", () => this.update());

    const styleBox = trio.createDiv();
    const styleLabel = label(styleBox, "Style", () => store.patch("", { w: undefined, i: undefined }));
    const segment = styleBox.createDiv({ cls: "better-appearance-settings-segment", attr: { role: "group", "aria-label": "Style" } });
    const bold = button(segment, "Bold", () => store.patch("", { w: this.resolved().weight >= 600 ? 400 : 700 }));
    const italic = button(segment, "Italic", () => {
      const on = !this.resolved().italic;
      const a = { ...store.data.elements[store.selected]?.a };
      delete a.slnt;
      store.patch("", { i: on, a });
    });

    const colorBox = trio.createDiv();
    const colorLabel = label(colorBox, "Color", () => store.clearColor(), `${uid}-color`);
    const swatch = colorBox.createEl("button", { cls: "better-appearance-settings-chip", attr: { id: `${uid}-color` } });
    this.registerDomEvent(swatch, "click", () => store.openWheel(!store.wheelOpen));

    const caseBox = form.createDiv();
    const caseLabel = label(caseBox, "Case", () => store.patch("", { t: undefined, sc: undefined }));
    const caseRow = caseBox.createDiv({ cls: "better-appearance-settings-chips", attr: { role: "group", "aria-label": "Case" } });
    const cases = CASES.map(([choice, name]) => ({
      choice,
      chip: button(caseRow, name, () => store.patch("", toggleCase(store.selected, choice, store.data, store.theme)), `better-appearance-settings-case-${choice}`),
    }));

    const spacing = this.slider(form, uid, "Letter spacing", { min: -5, max: 25, step: 0.5 }, (v) => store.patch("spacing", { ls: v === undefined ? undefined : v / 100 }));
    const height = this.slider(form, uid, "Row height", { min: 8, max: 64, step: 0.5 }, (v) => {
      if (v === undefined) return store.patch("height", { h: undefined });
      const overall = store.selected === ALL ? 1 : (store.data.elements[ALL]?.h ?? 1);
      store.patch("height", { h: Math.round((v / (store.theme.base[store.selected].height * overall)) * 10000) / 10000 });
    });

    const note = form.createDiv({ cls: "better-appearance-settings-note-text", attr: { "aria-live": "polite" } });
    const color = this.buildColor(form, uid, button);
    const fine = form.createEl("details", { cls: "better-appearance-settings-fine", attr: { open: "" } });
    fine.createEl("summary", { text: "Fine-tune the typeface" });
    const axes = fine.createDiv();
    const reset = button(form, "Reset this element", () => store.resetElement(), "better-appearance-settings-reset");

    // Live example
    const views = example.createDiv({ cls: "better-appearance-settings-toolbar" });
    const one = button(views, "This element", () => this.setSingle(true));
    const scenes = SCENES.map(([scene, name]) => ({ scene, tab: button(views, name, () => { store.data.ui.scene = scene; this.setSingle(false); }) }));
    this.specimen = new Specimen(example, this, (id) => store.select(id));

    return { profile, mode, original, undo, preview, panes, pick, type, fontLabel, font, trio, sizeBox, sizeLabel, size, styleBox, styleLabel, bold, italic, colorLabel, swatch, caseBox, caseLabel, cases, note, color, fine, axes, reset, one, scenes, spacing, height, colorBox };
  }

  /** A slider for one measure, with its value and a reset. */
  private slider(form: HTMLElement, uid: string, name: string, range: { min: number; max: number; step: number }, set: (value: number | undefined) => void) {
    const id = `${uid}-${name.replace(" ", "-").toLowerCase()}`;
    const box = form.createDiv();
    const label = this.label(box, name, () => set(undefined), id);
    const text = label.row.find("label");
    const value = label.row.createSpan({ cls: "better-appearance-settings-contrast" });
    label.icon.before(value);
    const input = box.createEl("input", { type: "range", attr: { ...NO_SWIPE, id, min: String(range.min), max: String(range.max), step: String(range.step) } });
    this.registerDomEvent(input, "input", () => set(Number(input.value)));
    return { box, label, text, value, input };
  }

  private buildColor(form: HTMLElement, uid: string, button: (p: HTMLElement, t: string, run: () => void, cls?: string) => HTMLButtonElement) {
    const { store } = this;
    const box = form.createDiv({ cls: "better-appearance-settings-color" });
    const top = box.createDiv({ cls: "better-appearance-settings-wheel-row" });
    const wheel = top.createDiv({ cls: "better-appearance-settings-wheel" });
    this.dragWheel(wheel);
    const side = top.createDiv({ cls: "better-appearance-settings-wheel-side" });
    const field = (text: string, id: string) => side.createDiv({ cls: "better-appearance-settings-label" }).createEl("label", { text, attr: { for: `${uid}-${id}` } });

    field("Harmony", "harmony");
    const harmony = side.createEl("select", { cls: "dropdown", attr: { id: `${uid}-harmony` } });
    for (const [value, { name }] of Object.entries(HARMONIES)) harmony.createEl("option", { value, text: name });
    const saved = harmony.createEl("option", { value: "saved", text: "Saved palette" });
    this.registerDomEvent(harmony, "change", () => store.harmony(harmony.value as Harmony | "saved"));
    field("Lightness", "light");
    const light = side.createEl("input", { type: "range", attr: { ...NO_SWIPE, id: `${uid}-light`, min: "5", max: "95", step: "1" } });
    this.registerDomEvent(light, "input", () => store.lightness(Number(light.value)));
    field("Hex", "hex");
    const hex = side.createEl("input", { type: "text", attr: { id: `${uid}-hex`, maxlength: "7", spellcheck: "false" } });
    this.registerDomEvent(hex, "input", () => { if (hex.value.replace("#", "").length === 6) store.hex(hex.value); });
    this.registerDomEvent(hex, "change", () => { store.hex(hex.value); this.update(); });

    const heading = box.createDiv({ cls: "better-appearance-settings-label" });
    const title = heading.createSpan();
    const contrast = heading.createSpan({ cls: "better-appearance-settings-contrast" });
    const swatches = box.createDiv({ cls: "better-appearance-settings-swatches" });
    const variations = box.createDiv({ cls: "better-appearance-settings-variations" });
    const actions = box.createDiv({ cls: "better-appearance-settings-actions" });
    button(actions, "Suggest assignments", () => store.suggest(), "mod-cta");
    const theme = button(actions, "Back to theme color", () => store.clearColor());
    const undo = button(actions, "Undo", () => store.undo());
    button(actions, "Close", () => { store.openWheel(false); this.ui.swatch.focus(); });

    box.createDiv({ cls: "better-appearance-settings-label", text: "Palettes" });
    const palettes = box.createDiv({ cls: "better-appearance-settings-palettes" });
    const form2 = box.createEl("form", { cls: "better-appearance-settings-actions" });
    const name = form2.createEl("input", { type: "text", placeholder: "Palette name", attr: { "aria-label": "Palette name", maxlength: "60" } });
    form2.createEl("button", { text: "Save palette", type: "submit" });
    this.registerDomEvent(form2, "submit", (e) => {
      e.preventDefault();
      store.savePalette(name.value);
      name.value = "";
    });
    return { box, wheel, harmony, saved, light, hex, title, contrast, swatches, variations, theme, undo, palettes };
  }

  // ---- Interaction -------------------------------------------------------------

  private setSingle(single: boolean): void {
    this.store.data.ui.single = single;
    this.store.onChange();
  }

  private dragDivider(panes: HTMLElement, divider: HTMLElement): void {
    divider.setAttrs(NO_SWIPE);
    const move = (split: number) => {
      this.store.data.ui.split = Math.max(28, Math.min(68, split));
      this.store.onChange();
    };
    this.registerDomEvent(divider, "pointerdown", (e) => divider.setPointerCapture(e.pointerId));
    this.registerDomEvent(divider, "pointermove", (e) => {
      if (!divider.hasPointerCapture(e.pointerId)) return;
      const b = panes.getBoundingClientRect();
      move(((e.clientX - b.left) / b.width) * 100);
    });
    this.registerDomEvent(divider, "keydown", (e) => {
      const step = { ArrowLeft: -2, ArrowRight: 2 }[e.key];
      if (step) move(this.store.data.ui.split + step);
    });
  }

  private dragWheel(wheel: HTMLElement): void {
    const { store } = this;
    let handle = 0;
    wheel.setAttrs(NO_SWIPE);
    const move = (e: PointerEvent) => {
      const b = wheel.getBoundingClientRect();
      const x = e.clientX - b.left - b.width / 2;
      const y = e.clientY - b.top - b.height / 2;
      store.turn(handle, ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360, Math.min(100, (Math.hypot(x, y) / b.width) * 200));
    };
    this.registerDomEvent(wheel, "pointerdown", (e) => {
      const at = (e.target as HTMLElement).dataset.handle;
      // A click on open wheel moves the color this element uses.
      handle = at !== undefined ? Number(at) : store.previewing ? 0 : (store.data.wheel.active ?? 0);
      wheel.setPointerCapture(e.pointerId);
      move(e);
    });
    this.registerDomEvent(wheel, "pointermove", (e) => { if (wheel.hasPointerCapture(e.pointerId)) move(e); });
    this.registerDomEvent(wheel, "keydown", (e) => {
      const step = { ArrowRight: [3, 0], ArrowLeft: [-3, 0], ArrowUp: [0, 3], ArrowDown: [0, -3] }[e.key];
      const at = (e.target as HTMLElement).dataset.handle;
      if (!step || at === undefined) return;
      e.preventDefault();
      const i = Number(at);
      const w = store.data.wheel;
      const [h, s] = i === 0 && !w.list ? [w.h, w.s] : hexToHsl(store.swatches()[i]);
      store.turn(i, (h + step[0] + 360) % 360, Math.max(0, Math.min(100, s + step[1])));
    });
  }

  private async chooseFont(id: string | undefined): Promise<void> {
    if (id) await this.plugin.fonts.check(id);
    const next = this.plugin.fonts.get(id ?? this.themeFamily());
    // Condensed stays condensed when the next font has widths too.
    const widths = next && !next.axes ? widthsOf(next) : [];
    const width = { tag: "wdth", name: "Width", min: 50, def: 100, max: 200, hidden: false };
    this.store.setFont(id, next?.axes ?? (widths.length > 1 ? [width] : []));
  }

  private themeFamily(): string {
    const { elements } = this.store.data;
    const own = elements[this.store.selected];
    return resolve(this.store.selected, { ...this.store.data, elements: { ...elements, [this.store.selected]: { ...own, f: undefined } } }, this.store.theme, this.plugin.fonts.families, this.store.mode).familyName;
  }

  private profileMenu(): Menu {
    const { plugin, store } = this;
    const { profile: id } = store.data;
    const name = store.profileName;
    return new Menu()
      .addItem((i) => i.setTitle("New profile…").setIcon("plus").onClick(() => new ProfileModal(this.app, plugin, null).open()))
      .addItem((i) => i.setTitle("Rename…").setIcon("pencil").onClick(() => new ProfileModal(this.app, plugin, id).open()))
      .addItem((i) => i.setTitle("Delete…").setIcon("trash-2").setDisabled(id === MAIN).onClick(() => {
        const first = store.data.profiles[MAIN].name;
        new ConfirmModal(this.app, `Delete ${name}?`, `Devices that use it switch to ${first}. You can't undo this.`, "Delete profile", () => plugin.deleteProfile(id)).open();
      }));
  }

  private moreMenu(): Menu {
    const { store } = this;
    return new Menu()
      .addItem((i) => i.setTitle("Export as CSS snippet").setIcon("download").onClick(() => void this.plugin.exportSnippet()))
      .addItem((i) => i.setTitle("Copy palettes as JSON").setIcon("copy").onClick(() => {
        void navigator.clipboard.writeText(store.exportPalettes()).then(() => new Notice("Palettes copied."), () => new Notice("Couldn't reach the clipboard."));
      }))
      .addItem((i) => i.setTitle("Import palettes").setIcon("upload").onClick(() => {
        new TextModal(this.app, "Import palettes", "Paste palette JSON", "", (json) => {
          const n = store.importPalettes(json);
          new Notice(n ? `Added ${n} ${n === 1 ? "palette" : "palettes"}.` : "No palettes found. Paste JSON copied from this plugin.");
        }, true).open();
      }))
      .addSeparator()
      .addItem((i) => i.setTitle(`Reset every element in ${store.profileName}`).setIcon("rotate-ccw").onClick(() => store.resetAll()));
  }

  // ---- Drawing -----------------------------------------------------------------

  private resolved(id = this.store.selected): Resolved {
    return resolve(id, this.store.effective(), this.store.theme, this.plugin.fonts.families, this.store.mode);
  }

  private draw(): void {
    const { ui, store } = this;
    const { data } = store;
    const id = store.selected;
    const def = element(id);
    const own = data.elements[id] ?? {};
    const r = this.resolved();

    const profiles = store.profileList();
    const shownProfiles = JSON.stringify(profiles);
    if (shownProfiles !== this.profilesShown) {
      this.profilesShown = shownProfiles;
      ui.profile.empty();
      for (const p of profiles) ui.profile.createEl("option", { value: p.id, text: p.name });
    }
    ui.profile.value = data.profile;
    ui.mode.setText(store.mode === "dark" ? "Dark mode colors" : "Light mode colors");
    press(ui.original, data.paused);
    ui.undo.disabled = ui.color.undo.disabled = !store.canUndo;
    ui.preview.toggle(store.previewing);
    ui.panes.setCssProps({ "--better-appearance-settings-split": `${data.ui.split}%` });

    ui.pick.value = id;
    this.drawFonts(own.f === undefined ? undefined : r.familyName);
    if (!ui.size.isActiveElement()) ui.size.value = String(Math.round(r.size * 2) / 2);
    press(ui.bold, r.weight >= 600);
    press(ui.italic, r.italic);
    for (const { choice, chip } of ui.cases) {
      if (choice === "sentence") chip.disabled = !def.sentence;
      press(chip, choice === "small" ? r.smallCaps : r.letters === choice);
    }
    ui.caseLabel.icon.toggleVisibility(own.t !== undefined || own.sc !== undefined);
    ui.fontLabel.icon.toggleVisibility(own.f !== undefined);
    ui.sizeLabel.icon.toggleVisibility(own.s !== undefined);
    ui.styleLabel.icon.toggleVisibility(own.w !== undefined || own.i !== undefined);
    ui.colorLabel.icon.toggleVisibility(own.c?.[store.mode] !== undefined);
    ui.reset.disabled = !data.elements[id];

    ui.spacing.input.value = String(r.spacing * 100);
    ui.spacing.value.setText(`${Math.round(r.spacing * 1000) / 10}%`);
    ui.spacing.label.icon.toggleVisibility(own.ls !== undefined);
    const height = heightOf(def);
    ui.height.box.toggle(!!height);
    ui.height.text.setText(id === ALL ? "Row and line height" : height === "lines" ? "Line height" : "Row height");
    ui.height.input.value = String(r.height);
    ui.height.value.setText(id === ALL ? `${Math.round((own.h ?? 1) * 100)}%` : `${Math.round(r.height * 2) / 2} px`);
    ui.height.label.icon.toggleVisibility(own.h !== undefined);

    const shown = store.color(id);
    ui.colorBox.toggle(id !== ALL);
    ui.swatch.setCssProps({ "--better-appearance-settings-chip": shown });
    ui.swatch.setAttrs({ "aria-expanded": String(store.wheelOpen), "aria-label": `Color ${shown}` });
    const notes = [r.note];
    if (r.missing && this.plugin.fonts.loaded) notes.unshift(`${r.missing} isn't on this ${deviceKind()}, so you see the theme's font. Your choice is kept for devices that have it.`);
    if (data.paused) notes.unshift("Showing the original theme. Your changes are saved and will return when you switch this off.");
    if (id === ALL) notes.push("Every element follows these settings until you change it. Color is set on each element.");
    if (def.from) notes.push(`Follows ${element(def.from).name.toLowerCase()} for everything but color, until you change it here.`);
    if (def.scene === "pop" && id === "menu" && usesNativeMenus(this.app)) notes.push("Native menus are on, so your system draws the menus. Turn them off in Settings → Appearance to style them.");
    ui.note.setText(notes.filter(Boolean).join(" "));

    const wheel = store.wheelOpen && id !== ALL;
    ui.color.box.toggle(wheel);
    if (wheel) this.drawColor(shown, r);
    this.drawFine(r);

    press(ui.one, data.ui.single);
    for (const { scene, tab } of ui.scenes) press(tab, !data.ui.single && data.ui.scene === scene);
    this.specimen.show(id, data.ui.single, data.ui.scene);

    if (r.family && !this.plugin.fonts.isChecked(r.family.id))
      void this.plugin.fonts.check(r.family.id).then(() => { this.plugin.apply(); this.update(); });
  }

  private drawFonts(own: string | undefined): void {
    const { font } = this.ui;
    const { families } = this.plugin.fonts;
    const { base } = this.store.theme;
    const up = parentOf(element(this.store.selected));
    const from = up && base[up].family === base[this.store.selected].family ? element(up).name.toLowerCase() : "theme";
    const key = [this.plugin.fonts.revision, families.length, families.filter((f) => f.axes).length, own, from, this.themeFamily()].join("|");
    if (key !== this.fontsShown) {
      this.fontsShown = key;
      font.empty();
      font.createEl("option", { value: "", text: `Same as ${from} (${this.themeFamily()})` });
      if (own && !families.some((f) => f.id === own)) font.createEl("option", { value: own, text: this.plugin.fonts.loaded ? `${own} (not on this ${deviceKind()})` : own });
      for (const f of families) font.createEl("option", { value: f.id, text: f.axes ? `${f.id} (variable)` : f.id });
      font.createEl("option", { value: OTHER_FONT, text: "Another font…" });
    }
    font.value = own ?? "";
  }

  /** Real weights for a static font, or a slider for every axis of a variable one. */
  private drawFine(r: Resolved): void {
    const { axes: box } = this.ui;
    const { store } = this;
    const { family } = r;
    const key = [store.selected, this.plugin.fonts.loaded, family?.id, family?.axes?.length, family?.cuts.length, r.cut?.width, r.cut?.version].join("|");
    if (key !== this.fineShown) {
      this.fineShown = key;
      box.empty();
      if (family?.axes) this.buildAxes(box, family, family.axes);
      else if (family && r.cut) {
        this.buildCuts(box, family, r.cut);
      } else box.createDiv({ cls: "better-appearance-settings-note-text", text: this.plugin.fonts.loaded ? "Choose a font from the list to see its weights and axes." : NO_LIST });
    }
    for (const b of box.findAll("[data-weight]")) press(b, Number(b.dataset.weight) === r.cut?.weight);
    const own = store.data.elements[store.selected];
    const changed: Record<string, boolean> = { width: own?.a?.wdth !== undefined, weight: own?.w !== undefined, version: own?.v !== undefined };
    for (const row of box.findAll("[data-reset]")) row.find(".clickable-icon").toggleVisibility(changed[row.dataset.reset ?? ""]);
    for (const row of box.findAll("[data-axis]")) {
      const axis = family?.axes?.find((a) => a.tag === row.dataset.axis);
      const input = row.find("input") as HTMLInputElement | null;
      if (!axis || !input) continue;
      const set = axis.tag === "wght" ? own?.w !== undefined : own?.a?.[axis.tag] !== undefined;
      const value = axis.tag === "wght" ? r.weight : axis.tag === "slnt" && r.italic && r.axes.slnt === undefined ? axis.min : axis.tag === "opsz" && r.axes.opsz === undefined ? Math.max(axis.min, Math.min(axis.max, r.size)) : (r.axes[axis.tag] ?? axis.def);
      if (Number(input.value) !== value) input.value = String(value);
      row.find("output").setText(axis.tag === "opsz" && r.axes.opsz === undefined ? "Auto" : String(Math.round(value * 100) / 100));
      row.find(".clickable-icon").toggleVisibility(set);
    }
  }

  /** The widths, weights, and versions that a static family really has. */
  private buildCuts(box: HTMLElement, family: Family, shown: Cut): void {
    const { store } = this;
    const group = (name: string, key: string, reset: () => void) => {
      this.label(box, name, reset).row.dataset.reset = key;
      return box.createDiv({ cls: "better-appearance-settings-chips", attr: { role: "group", "aria-label": name } });
    };
    const chip = (row: HTMLElement, text: string, run: () => void) => {
      const b = row.createEl("button", { text });
      b.addEventListener("click", run);
      return b;
    };
    const widths = widthsOf(family);
    if (widths.length > 1) {
      const row = group("Width", "width", () => store.setAxis("wdth", undefined));
      for (const w of widths) press(chip(row, w.widthName, () => store.patch("", { a: { ...store.data.elements[store.selected]?.a, wdth: w.width } })), w.width === shown.width);
    }
    const weights = group("Weight", "weight", () => store.patch("", { w: undefined }));
    for (const cut of weightsOf(family, shown)) {
      const only = !cut.upright;
      chip(weights, only ? `${cut.name} Italic` : cut.name, () => store.patch("", only ? { w: cut.weight, i: true } : { w: cut.weight })).dataset.weight = String(cut.weight);
    }
    const versions = versionsOf(family);
    if (versions.length > 1) {
      const row = group("Version", "version", () => store.patch("", { v: undefined }));
      for (const v of versions) press(chip(row, v || "Standard", () => store.patch("", { v })), v === shown.version);
    }
  }

  private buildAxes(box: HTMLElement, family: Family, axes: Axis[]): void {
    const { store } = this;
    if (family.instances?.length) {
      const chips = box.createDiv({ cls: "better-appearance-settings-actions" });
      for (const style of family.instances.filter((s) => !/italic|oblique/i.test(s.name))) {
        const b = chips.createEl("button", { text: style.name });
        b.addEventListener("click", () => {
          // Optical size stays automatic, and axes at their default need no entry.
          const a = Object.fromEntries(Object.entries(style.at).filter(([tag, v]) => tag !== "wght" && tag !== "opsz" && v !== axes.find((x) => x.tag === tag)?.def));
          store.patch("", { w: style.at.wght, a });
        });
      }
    }
    const row = (parent: HTMLElement, axis: Axis) => {
      const el = parent.createDiv({ cls: "better-appearance-settings-axis", attr: { "data-axis": axis.tag } });
      const name = el.createEl("label", { text: axis.name, attr: { title: axis.tag } });
      const step = axis.max - axis.min <= 2 ? "0.01" : axis.max - axis.min <= 30 ? "0.5" : "1";
      const input = name.createEl("input", { type: "range", attr: { ...NO_SWIPE, min: String(axis.min), max: String(axis.max), step } });
      el.createEl("output");
      const set = (v: number | undefined) => (axis.tag === "wght" ? store.patch("axis-wght", { w: v }) : store.setAxis(axis.tag, v));
      input.addEventListener("input", () => set(Number(input.value)));
      const icon = el.createEl("button", { cls: "clickable-icon", attr: { "aria-label": `Reset ${axis.name.toLowerCase()}` } });
      setIcon(icon, "rotate-ccw");
      icon.addEventListener("click", () => set(undefined));
    };
    const [main, extra] = [axes.filter((a) => !isParametric(a)), axes.filter(isParametric)];
    for (const a of main) row(box, a);
    if (extra.length) {
      const details = box.createEl("details");
      details.createEl("summary", { text: `${extra.length} more ${extra.length === 1 ? "axis" : "axes"} in this font` });
      for (const a of extra) row(details, a);
    }
    if (main.some((a) => a.tag === "opsz")) box.createDiv({ cls: "better-appearance-settings-note-text", text: "Optical size follows the text size until you move it." });
  }

  private drawColor(shown: string, r: Resolved): void {
    const { store } = this;
    const { color } = this.ui;
    const id = store.selected;
    const w = store.data.wheel;
    const set = store.swatches();

    color.wheel.setCssProps({ "--better-appearance-settings-l": `${w.l}%` });
    while (color.wheel.childElementCount > set.length) color.wheel.lastElementChild?.remove();
    set.forEach((hex, i) => {
      let dot = color.wheel.children[i] as HTMLElement | undefined;
      dot ??= color.wheel.createDiv({ cls: "better-appearance-settings-handle", attr: { role: "slider", tabindex: "0", "aria-valuemin": "0", "aria-valuemax": "360", "data-handle": String(i) } });
      const [h, s] = i === 0 && !w.list ? [w.h, w.s] : hexToHsl(hex);
      const angle = (h * Math.PI) / 180;
      dot.setCssProps({ "--better-appearance-settings-x": `${50 + (s / 2) * Math.sin(angle)}%`, "--better-appearance-settings-y": `${50 - (s / 2) * Math.cos(angle)}%`, "--better-appearance-settings-chip": hex });
      dot.setAttrs({ "aria-label": set.length > 1 ? `Hue of color ${i + 1}` : "Hue", "aria-valuenow": String(Math.round(h)), "aria-valuetext": hex });
    });

    color.saved.toggle(!!w.saved);
    color.saved.disabled = !w.saved;
    color.harmony.value = w.list ? "saved" : w.harmony;
    color.light.value = String(w.l);
    if (!color.hex.isActiveElement()) color.hex.value = store.previewing ? set[0] : (set[w.active ?? -1] ?? shown);

    color.title.setText(`Color for ${element(id).name.toLowerCase()}`);
    color.contrast.setText(contrastText(store.contrast(id), r));
    color.theme.disabled = !store.data.elements[id]?.c?.[store.mode];

    const swatch = (parent: HTMLElement, hex: string, on: boolean, use: () => void) => {
      const b = parent.createEl("button", { cls: "better-appearance-settings-swatch", attr: { "aria-label": `Use ${hex}` } });
      b.setCssProps({ "--better-appearance-settings-chip": hex });
      b.toggleClass("is-active", on);
      b.addEventListener("click", use);
    };
    color.swatches.empty();
    const linked = store.data.elements[id]?.c?.[store.mode];
    set.forEach((hex, i) => swatch(color.swatches, hex, store.previewing ? linked === `w${i}` : hex === shown && w.active === i, () => store.useSwatch(i)));
    color.variations.empty();
    for (const [name, to] of [["Tints", "#ffffff"], ["Tones", "#808080"], ["Shades", "#000000"]]) {
      const line = color.variations.createDiv();
      line.createSpan({ text: name });
      for (const amount of [0.12, 0.26, 0.4, 0.54, 0.68, 0.82]) {
        const hex = mix(shown, to, amount);
        swatch(line, hex, false, () => store.useColor(hex));
      }
    }
    this.drawPalettes(color.palettes);
  }

  private drawPalettes(box: HTMLElement): void {
    const { store } = this;
    box.empty();
    const row = (name: string, colors: string[]) => {
      const line = box.createDiv();
      const load = line.createEl("button", { cls: "better-appearance-settings-palette" });
      const strip = load.createSpan({ cls: "better-appearance-settings-strip" });
      for (const c of colors) strip.createSpan().setCssProps({ "--better-appearance-settings-chip": c });
      load.createSpan({ text: name });
      load.addEventListener("click", () => store.loadPalette(colors));
      return line;
    };
    row("Theme colors", store.theme.palette);
    store.data.palettes.forEach((p, i) => {
      const more = row(p.name, p.colors).createEl("button", { cls: "clickable-icon", attr: { "aria-label": `Options for ${p.name}` } });
      setIcon(more, "more-horizontal");
      more.addEventListener("click", (e) => {
        new Menu()
          .addItem((m) => m.setTitle("Rename").setIcon("pencil").onClick(() => new TextModal(this.app, "Rename palette", "Palette name", p.name, (name) => store.renamePalette(i, name)).open()))
          .addItem((m) => m.setTitle("Duplicate").setIcon("copy").onClick(() => store.duplicatePalette(i)))
          .addItem((m) => m.setTitle("Delete").setIcon("trash-2").onClick(() => store.deletePalette(i)))
          .showAtMouseEvent(e);
      });
    });
  }
}

/** Obsidian leaves this unset until someone changes it, and Macs start with it on. */
function usesNativeMenus(app: App): boolean {
  const set = (app.vault as typeof app.vault & { getConfig?: (key: string) => unknown }).getConfig?.("nativeMenus");
  return typeof set === "boolean" ? set : Platform.isMacOS;
}

function press(button: HTMLElement, on: boolean): void {
  button.setAttribute("aria-pressed", String(on));
}

function contrastText(ratio: number, r: Resolved): string {
  const large = r.size >= 24 || (r.size >= 18.66 && r.weight >= 700);
  return `${ratio.toFixed(1)}:1, ${ratio >= (large ? 3 : 4.5) ? "passes" : "fails"} AA${large ? " for large text" : ""}`;
}

/** Asks for one piece of text. */
class TextModal extends Modal {
  constructor(app: App, private heading: string, private label: string, private value: string, private done: (text: string) => void, private long = false) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.heading);
    const submit = () => {
      this.close();
      if (this.value.trim()) this.done(this.value.trim());
    };
    const setting = new Setting(this.contentEl).setName(this.label);
    if (this.long) setting.addTextArea((t) => t.setValue(this.value).onChange((v) => (this.value = v)));
    else
      setting.addText((t) => {
        t.setValue(this.value).onChange((v) => (this.value = v));
        t.inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); submit(); } });
      });
    new Setting(this.contentEl).addButton((b) => b.setButtonText("Done").setCta().onClick(submit));
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

function deviceKind(): string {
  if (!Platform.isMobile) return "computer";
  if (Platform.isIosApp) return Platform.isPhone ? "iPhone" : "iPad";
  return Platform.isPhone ? "phone" : "tablet";
}

/** Names a new profile, or renames the one with `id`. */
class ProfileModal extends Modal {
  constructor(app: App, private plugin: BetterAppearancePlugin, private id: string | null) {
    super(app);
  }

  onOpen(): void {
    const { plugin, id, contentEl } = this;
    const { store } = plugin;
    const suggested = Platform.isPhone ? "Phone" : Platform.isMobile ? "Tablet" : "Desktop";
    let name = id ? store.data.profiles[id].name : store.isNameTaken(suggested) ? "" : suggested;
    let from: string = store.data.profile;
    this.setTitle(id ? "Rename profile" : "New profile");
    if (!id) contentEl.createEl("p", { text: `This ${deviceKind()} will switch to it. Your other devices keep the profile they use now.` });

    let done: HTMLButtonElement | undefined;
    const problem = () => (!name.trim() ? "Enter a name." : store.isNameTaken(name, id ?? undefined) ? "Another profile has this name." : "");
    const submit = () => {
      if (problem()) return;
      this.close();
      if (id) store.renameProfile(id, name);
      else plugin.createProfile(name, from === THEME ? null : from);
    };
    new Setting(contentEl).setName("Name").addText((t) => {
      t.inputEl.maxLength = 40;
      t.setValue(name).onChange((v) => { name = v; check(); });
      t.inputEl.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); submit(); } });
      window.setTimeout(() => t.inputEl.select());
    });
    const message = contentEl.createDiv({ cls: "better-appearance-settings-note-text", attr: { "aria-live": "polite" } });
    if (!id)
      new Setting(contentEl).setName("Start from").addDropdown((d) => {
        for (const p of store.profileList()) d.addOption(p.id, `A copy of ${p.name}`);
        d.addOption(THEME, "The theme, with no changes").setValue(from).onChange((v) => (from = v));
      });
    new Setting(contentEl)
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((b) => { done = b.setButtonText(id ? "Rename" : "Create profile").setCta().onClick(submit).buttonEl; });
    const check = () => {
      message.setText(problem());
      if (done) done.disabled = !!problem();
    };
    check();
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
const THEME = "\u0000theme";

class ConfirmModal extends Modal {
  constructor(app: App, private heading: string, private text: string, private action: string, private run: () => void) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.heading);
    this.contentEl.createEl("p", { text: this.text });
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((b) => {
        b.setButtonText(this.action).onClick(() => { this.close(); this.run(); });
        b.buttonEl.addClass("mod-warning");
      });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
