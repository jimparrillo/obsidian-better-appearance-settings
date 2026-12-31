import { debounce, FuzzySuggestModal, normalizePath, Notice, Platform, Plugin, PluginSettingTab, Setting, type App, type WorkspaceLeaf } from "obsidian";
import { ALL } from "./elements";
import { facesFor, snippet, toApplied, type Applied } from "./css";
import { FontBook } from "./fontbook";
import { findFace, type ExactFace, type Family } from "./fonts";
import { CLASS, measureTheme } from "./measure";
import { declare, resolve } from "./resolve";
import { merge, same, type Profiles } from "./profiles";
import { readProfiles, repair, rereadProfiles, toFile } from "./settings";
import { Store } from "./store";
import { EditorView, VIEW_TYPE } from "./view";

/** Where this device keeps its choice of profile. It never goes in the settings file, which syncs. */
const DEVICE_PROFILE = "better-appearance-settings-profile";
const RIBBON_TITLE = "Open interface type editor";

export default class BetterAppearancePlugin extends Plugin {
  store!: Store;
  fonts!: FontBook;
  private faces = new Map<Document, Map<string, FontFace>>();
  private tab!: BetterAppearanceSettingTab;
  /** The profiles as the settings page last showed them. */
  private listed = "";
  private ribbonEl: HTMLElement | null = null;
  /** The profiles as they were when the settings file was last read or written. */
  private seen!: Profiles;
  private saving: Promise<void> = Promise.resolve();
  private unloaded = false;
  private settled = "[]";
  private settingsDoc: Document | null = null;
  private saveSoon = debounce(() => void this.save(), 400, true);

  async onload(): Promise<void> {
    const data = repair(await this.loadData(), this.deviceProfile());
    this.fonts = new FontBook(data.fonts);
    this.store = new Store(data, measureTheme(this.mainDoc()));
    this.seen = this.store.profiles();
    this.store.mode = this.currentMode();
    this.store.onChange = () => {
      this.apply();
      this.saveSoon();
      this.views((v) => v.update());
      this.refreshTab();
    };

    this.registerView(VIEW_TYPE, (leaf) => new EditorView(leaf, this));
    this.drawRibbon();
    this.addCommand({ id: "open-editor", name: "Open editor", callback: () => void this.open(false) });
    this.addCommand({ id: "open-sidebar", name: "Open editor in the sidebar", callback: () => void this.open(true) });
    this.addCommand({ id: "toggle-original", name: "Show or hide the original theme", callback: () => this.setPaused(!this.store.data.paused) });
    this.addCommand({ id: "switch-profile", name: "Switch profile", callback: () => new ProfileSwitcher(this.app, this).open() });
    this.addCommand({ id: "export-snippet", name: "Export as CSS snippet", callback: () => void this.exportSnippet() });
    this.tab = new BetterAppearanceSettingTab(this.app, this);
    this.addSettingTab(this.tab);
    this.listed = this.profileState();

    this.registerEvent(this.app.workspace.on("css-change", () => this.refreshTheme()));
    this.registerEvent(this.app.workspace.on("window-open", () => this.apply()));
    // Older versions of Obsidian style a new window again once it holds a note.
    this.registerEvent(this.app.workspace.on("layout-change", () => this.apply()));
    this.watchBody();
    // Settings can open in a window of its own, and Obsidian has no event for it. The new window lacks the exact fonts.
    this.registerInterval(window.setInterval(() => {
      const doc = this.settingsWindow();
      if (doc === this.settingsDoc) return;
      this.settingsDoc = doc;
      if (doc) this.apply();
    }, 250));
    this.apply();
    this.app.workspace.onLayoutReady(() => {
      this.refreshTheme();
      // A phone or tablet checks which fonts it has. A computer shares its list the first time.
      if (Platform.isMobile || !this.store.data.catalog) void this.loadFonts();
    });
  }

  onunload(): void {
    this.unloaded = true;
    this.saveSoon.run();
    for (const body of this.bodies()) this.paint(body, { classes: [], vars: {} });
    for (const [doc, faces] of this.faces) for (const face of faces.values()) doc.fonts.delete(face);
  }

  // ---- Profiles ----------------------------------------------------------------

  private deviceProfile(): string | undefined {
    const id: unknown = this.app.loadLocalStorage(DEVICE_PROFILE);
    return typeof id === "string" ? id : undefined;
  }

  /** Remembers a choice someone made here. A profile that went missing isn't a choice, so it isn't recorded. */
  private remember(): void {
    this.app.saveLocalStorage(DEVICE_PROFILE, this.store.data.profile);
  }

  useProfile(id: string): void {
    this.store.useProfile(id);
    this.remember();
  }

  createProfile(name: string, from: string | null): void {
    this.store.createProfile(name, from);
    this.remember();
  }

  deleteProfile(id: string): void {
    this.store.deleteProfile(id);
    this.remember();
  }

  private profileState(): string {
    return JSON.stringify([this.store.data.profile, this.store.profileList()]);
  }

  /** The settings page names profiles, so it follows changes to them. Other changes leave it alone, since this runs during drags. */
  private refreshTab(): void {
    const now = this.profileState();
    if (now === this.listed) return;
    this.listed = now;
    this.tab.refresh();
  }

  /** Adds or removes the ribbon icon to match the setting. */
  drawRibbon(): void {
    const { ribbon } = this.store.data;
    if (ribbon === !!this.ribbonEl) return;
    if (ribbon) {
      this.ribbonEl = this.addRibbonIcon("a-large-small", RIBBON_TITLE, () => void this.open(false));
      return;
    }
    // Phones list the ribbon's actions in a menu, so removing the button alone would leave one there.
    const { leftRibbon } = this.app.workspace as unknown as { leftRibbon?: { removeRibbonAction?: (id: string) => void } };
    leftRibbon?.removeRibbonAction?.(`${this.manifest.id}:${RIBBON_TITLE}`);
    this.ribbonEl?.detach();
    this.ribbonEl = null;
  }

  /** The main window, which stays open. The active one can be Settings, and what that window lends stops working once it closes. */
  private mainDoc(): Document {
    return this.app.workspace.containerEl.ownerDocument;
  }

  currentMode(): "dark" | "light" {
    return this.mainDoc().body.hasClass("theme-light") ? "light" : "dark";
  }

  /** Other plugins and Obsidian's own font size write to the body without saying so, which changes the sizes to start from. */
  private watchBody(): void {
    const { body } = this.app.workspace.containerEl.ownerDocument;
    const others = () => [...body.classList].filter((c) => !c.startsWith(CLASS) && !/^(is-focused|is-grabbing|is-hovering)/.test(c)).sort().join(" ") + [...body.style].filter((n) => !n.startsWith(`--${CLASS}`)).map((n) => n + body.style.getPropertyValue(n)).join(";");
    let last = others();
    const observer = new MutationObserver(() => {
      const now = others();
      if (now === last) return;
      last = now;
      this.refreshSoon();
    });
    observer.observe(body, { attributes: true, attributeFilter: ["class", "style"] });
    this.register(() => observer.disconnect());
  }

  private refreshSoon = debounce(() => { if (!this.unloaded) this.refreshTheme(); }, 300, true);

  /** Re-reads the theme after it, the mode, or a snippet changes. */
  refreshTheme(): void {
    this.store.setTheme(measureTheme(this.app.workspace.containerEl.ownerDocument), this.currentMode());
    this.apply();
    this.views((v) => v.update());
  }

  setPaused(paused: boolean): void {
    this.store.data.paused = paused;
    this.store.onChange();
  }

  private views(use: (view: EditorView) => void): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) if (leaf.view instanceof EditorView) use(leaf.view);
  }

  /** Finds this device's fonts, and keeps the list that phones and tablets rely on up to date. */
  async loadFonts(): Promise<void> {
    const source = await this.fonts.load(this.mainDoc().defaultView ?? window, this.store.data.catalog);
    if (this.unloaded) return;
    this.apply();
    this.views((v) => v.update());
    if (source === "device") await this.shareFonts();
  }

  private async shareFonts(): Promise<void> {
    const catalog = await this.fonts.catalog();
    if (this.unloaded || JSON.stringify(catalog) === JSON.stringify(this.store.data.catalog)) return;
    this.store.data.catalog = catalog;
    this.saveSoon();
  }

  // ---- Styling ---------------------------------------------------------------

  apply(): void {
    const { store } = this;
    const applied = store.data.paused ? { classes: [], vars: {} } : toApplied(declare(store.effective(), store.theme, this.fonts.families, store.mode));
    const needed = facesFor(Object.values(applied.vars), this.fonts.families);
    for (const body of this.bodies()) {
      this.addFaces(body.ownerDocument, needed);
      this.paint(body, applied);
    }
    this.settle();
  }

  /** Gives exact fonts a name that CSS can use, in each window. They stay until the plugin is turned off. */
  private addFaces(doc: Document, needed: ExactFace[]): void {
    const win = doc.defaultView;
    if (!win) return;
    const added = this.faces.get(doc) ?? new Map<string, FontFace>();
    this.faces.set(doc, added);
    for (const { css, src, weight, style } of needed) {
      const key = [css, src, weight, style].join("|");
      if (added.has(key)) continue;
      const face = new win.FontFace(css, src, { weight, style });
      doc.fonts.add(face);
      added.set(key, face);
    }
  }

  /** Long lists remember how tall their rows were, so they need to measure again. */
  private settle = debounce(() => {
    const now = JSON.stringify([...this.app.workspace.containerEl.ownerDocument.body.style].filter((n) => n.startsWith(`--${CLASS}`) && /(size|height|padding|family|spacing)$/.test(n)).map((n) => [n, this.app.workspace.containerEl.ownerDocument.body.style.getPropertyValue(n)]));
    if (now === this.settled) return;
    this.settled = now;
    this.app.workspace.iterateAllLeaves((leaf) => {
      type Scroller = { infinityScroll?: { invalidateAll?: () => void } };
      const view = leaf.view as typeof leaf.view & { tree?: Scroller; dom?: Scroller };
      for (const list of [view.tree, view.dom]) list?.infinityScroll?.invalidateAll?.();
    });
  }, 150, true);

  private settingsWindow(): Document | null {
    const modal = (this.app as App & { setting?: { modalEl?: HTMLElement } }).setting?.modalEl;
    return modal?.isShown() ? modal.ownerDocument : null;
  }

  private bodies(): Set<HTMLElement> {
    const bodies = new Set([this.app.workspace.containerEl.ownerDocument.body]);
    const settings = this.settingsWindow();
    if (settings) bodies.add(settings.body);
    this.app.workspace.iterateAllLeaves((leaf) => bodies.add(leaf.view.containerEl.ownerDocument.body));
    return bodies;
  }

  /** Touches only what changed, since this runs on every step of a drag. */
  private paint(body: HTMLElement, { classes, vars }: Applied): void {
    const wanted = new Set(classes);
    const stale = [...body.classList].filter((c) => c.startsWith(CLASS) && !wanted.has(c));
    if (stale.length) body.removeClasses(stale);
    for (const c of wanted) if (!body.hasClass(c)) body.addClass(c);
    const set = [...body.style].filter((name) => name.startsWith(`--${CLASS}`));
    for (const name of set) if (!(name in vars)) body.style.removeProperty(name);
    for (const [name, value] of Object.entries(vars)) if (body.style.getPropertyValue(name) !== value) body.style.setProperty(name, value);
  }

  // ---- Saving ----------------------------------------------------------------

  /** One save at a time, so each starts from what the last one wrote. */
  private save(): Promise<void> {
    this.saving = this.saving.then(() => this.write()).catch((error) => console.error("Better Appearance Settings could not save", error));
    return this.saving;
  }

  private async write(): Promise<void> {
    const raw: unknown = await this.loadData().catch(() => null);
    const mine = this.store.profiles();
    const file = rereadProfiles(raw, this.seen);
    const all = file ? merge(this.seen, mine, file) : mine;
    const data = this.store.snapshot();
    if (!same(all, mine)) this.takeProfiles(all);
    data.fonts = this.fontsInUse();
    await this.saveData(toFile(data, all));
    this.seen = all;
  }

  /** Shows profiles that came from another device. */
  private takeProfiles(all: Profiles): void {
    this.store.takeProfiles(all, this.deviceProfile() ?? this.store.data.profile);
    if (this.unloaded) return;
    this.apply();
    this.views((v) => v.update());
    this.refreshTab();
  }

  private fontsInUse(): Family[] {
    const { data, theme, mode } = this.store;
    const used = new Set<string>();
    for (const { elements } of Object.values(this.store.profiles())) {
      for (const id of new Set([ALL, ...Object.keys(elements)])) {
        if (!theme.base[id]) continue;
        const own = resolve(id, { ...data, elements }, theme, this.fonts.families, mode).family;
        const themed = findFace(this.fonts.families, theme.base[id].family)?.family;
        for (const name of [own?.id ?? elements[id]?.f, themed?.id]) if (name) used.add(name);
      }
    }
    // A chosen font that this device lacks keeps its details for the devices that have it.
    return [...used].flatMap((name) => this.fonts.details(name) ?? []);
  }

  async onExternalSettingsChange(): Promise<void> {
    const before = JSON.stringify(this.store.data.catalog);
    const raw: unknown = await this.loadData().catch(() => null);
    const file = rereadProfiles(raw, this.seen);
    if (!file) return;
    const mine = this.store.profiles();
    const all = merge(this.seen, mine, file);
    this.seen = file;
    this.store.replace(repair(raw), all, this.deviceProfile() ?? this.store.data.profile);
    // Edits made here in the last moment, or profiles an older version dropped, still need saving.
    if (!same(all, readProfiles(raw))) this.saveSoon();
    this.fonts.learn(this.store.data.fonts);
    this.drawRibbon();
    this.refreshTheme();
    this.refreshTab();
    const { catalog } = this.store.data;
    // Another device can save settings from before the list existed, or bring a newer list.
    if (Platform.isMobile ? catalog && JSON.stringify(catalog) !== before : !catalog) await this.loadFonts();
  }

  // ---- Actions ---------------------------------------------------------------

  async open(sidebar: boolean): Promise<void> {
    const { workspace } = this.app;
    let leaf: WorkspaceLeaf | null = workspace.getLeavesOfType(VIEW_TYPE)[0] ?? null;
    if (!leaf) {
      // Beside the current note, so changes show on both sides. Phones have room for one pane.
      const beside = !Platform.isPhone && !!workspace.getActiveFile();
      leaf = sidebar ? workspace.getRightLeaf(false) : beside ? workspace.getLeaf("split") : workspace.getLeaf("tab");
      await leaf?.setViewState({ type: VIEW_TYPE, active: true });
    }
    if (leaf) await workspace.revealLeaf(leaf);
  }

  async exportSnippet(): Promise<void> {
    const { store } = this;
    if (!Object.keys(store.effective().elements).length) {
      new Notice("Nothing to export yet. Change an element first.");
      return;
    }
    const { adapter, configDir } = this.app.vault;
    const folder = normalizePath(`${configDir}/snippets`);
    try {
      if (!(await adapter.exists(folder))) await adapter.mkdir(folder);
      await adapter.write(`${folder}/better-appearance-settings.css`, snippet(store.effective(), store.theme, this.fonts.families));
      new Notice("Saved better-appearance-settings.css. Turn it on in Settings → Appearance → CSS snippets, then pause or disable this plugin.", 9000);
    } catch (error) {
      console.error("Better Appearance Settings could not save the snippet", error);
      new Notice("Couldn't save the snippet. Check that the vault's snippets folder can be changed.");
    }
  }
}

class BetterAppearanceSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: BetterAppearancePlugin) {
    super(app, plugin);
  }

  /** Shows a profile chosen or changed elsewhere, and keeps settings search current. */
  refresh(): void {
    // Obsidian 1.13 and later draw the page from getSettingDefinitions(). Earlier versions use display().
    const { update } = this as { update?: () => void };
    if (update) update.call(this);
    else if (this.containerEl.isConnected && this.containerEl.childElementCount) this.display();
  }

  getSettingDefinitions(): { name: string; desc: string; render: (setting: Setting) => void }[] {
    return this.rows().map(({ name, desc, control }) => ({ name, desc, render: (setting) => void control(setting) }));
  }

  display(): void {
    this.containerEl.empty();
    for (const { name, desc, control } of this.rows()) control(new Setting(this.containerEl).setName(name).setDesc(desc));
  }

  private rows(): { name: string; desc: string; control: (setting: Setting) => Setting }[] {
    const { plugin } = this;
    const { store } = plugin;
    return [
      {
        name: "Interface type editor",
        desc: "Edit the type and color of each part of the app, with a live example.",
        control: (s) => s.addButton((b) => b.setButtonText("Open editor").setCta().onClick(() => void plugin.open(false))),
      },
      {
        name: "Show icon in the left sidebar",
        desc: "You can still open the editor from the command palette or from here.",
        control: (s) =>
          s.addToggle((t) =>
            t.setValue(store.data.ribbon).onChange((v) => {
              store.data.ribbon = v;
              plugin.drawRibbon();
              store.onChange();
            })
          ),
      },
      {
        name: "Profile on this device",
        desc: "Profiles sync. Each device remembers its own choice.",
        control: (s) =>
          s.addDropdown((d) => {
            for (const { id, name } of store.profileList()) d.addOption(id, name);
            d.setValue(store.data.profile).onChange((id) => plugin.useProfile(id));
          }),
      },
      {
        name: "Show the original theme",
        desc: "Pauses your changes without losing them.",
        control: (s) => s.addToggle((t) => t.setValue(store.data.paused).onChange((v) => plugin.setPaused(v))),
      },
      {
        name: "Allow imitation bold and italic",
        desc: "When a font you choose lacks a true bold or italic, let the app thicken or slant the regular one.",
        control: (s) =>
          s.addToggle((t) =>
            t.setValue(store.data.allowSynthetic).onChange((v) => {
              store.data.allowSynthetic = v;
              store.onChange();
            })
          ),
      },
      {
        name: "Export as CSS snippet",
        desc: "Keeps your look without this plugin. The fonts must be installed wherever you use it.",
        control: (s) => s.addButton((b) => b.setButtonText("Export").onClick(() => void plugin.exportSnippet())),
      },
      {
        name: `Reset every element in ${store.profileName}`,
        desc: "Returns to the theme. Saved palettes stay, and undo in the editor brings your changes back.",
        control: (s) =>
          s.addButton((b) => {
            b.setButtonText("Reset").onClick(() => {
              store.resetAll();
              new Notice(`Every element in ${store.profileName} matches the theme again.`);
            });
            b.buttonEl.addClass("mod-warning");
          }),
      },
    ];
  }
}

class ProfileSwitcher extends FuzzySuggestModal<{ id: string; name: string }> {
  constructor(app: App, private plugin: BetterAppearancePlugin) {
    super(app);
    this.setPlaceholder("Profile to use on this device");
  }

  getItems() { return this.plugin.store.profileList(); }
  getItemText({ id, name }: { id: string; name: string }): string { return id === this.plugin.store.data.profile ? `${name} (in use)` : name; }
  onChooseItem({ id }: { id: string }): void { this.plugin.useProfile(id); }
}
