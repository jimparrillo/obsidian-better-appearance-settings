# Better Appearance Settings

A live editor for the type and color of Obsidian's own interface. Settings → Appearance gives you one interface font. This plugin lets you set the font, width, weight, size, letter spacing, row height, case, and color of 35 parts of the app, one at a time. An example beside the controls updates as you go, and so does the real interface.

Works with Obsidian 1.8.0 and later.

![The editor in a tab, with controls on the left and an example of the app on the right](images/screenshot.png)

## Features

- **Start with everything, then refine.** *All interface text* sets the overall font, size, weight, spacing, and case. Every other element follows it until you change that element.
- **35 elements.** Folders, files, the active file, outline, tags, search results, tabs, the note header, the status bar, properties, setting names and descriptions, buttons, menus, dialogs, the command palette, notices, tooltips, and more.
- **Every real font in a family.** Choose among the weights, widths (such as compressed, condensed, and expanded), and versions (such as caption and display) that are installed. Members listed separately, such as "Futura Cond", are joined into one family.
- **Variable fonts.** A slider for each axis in the font, plus the font's named styles. Optical size stays automatic until you move it.
- **Letter spacing and row height.** Spacing is a share of the text size. Lists use row height, and text that wraps uses line height.
- **Color wheel and palettes**, with a contrast reading for each element. Dark and light colors are stored separately.

## Use

1. Run **Open editor** from the command palette, or select the type icon in the ribbon. **Open editor in the sidebar** puts it in the right sidebar. To hide the icon, turn off **Show icon in the left sidebar** in the plugin's settings.
2. Choose an element from the menu, or select it in the example. The example has three views: Workspace, Settings, and Menus and dialogs.
3. Change it. The reset icon beside each setting returns that setting to your theme.

**Show original** pauses your changes for comparison. **Export as CSS snippet**, in the editor's menu, writes `better-appearance-settings.css` to your vault's snippets folder. Exporting again replaces that file.

## How it works with your theme

Better Appearance Settings never edits your theme, its settings, or your notes. It adds classes and CSS variables to the app's windows and removes them when you pause or disable it. An element you haven't changed keeps its theme styling.

- Text in your notes doesn't change. For that, use a plugin such as Live Theme Editor. The two can run together.
- Sizes and heights are saved in proportion to your theme's own, so a phone or tablet keeps its larger text and rows.
- The active file and active tab follow File and Tab for type, but keep their own color.
- System menus can't be styled. If menus don't change, turn off **Native menus** in Settings → Appearance.
- Tabs, the status bar, and text fields have no height setting, because Obsidian fixes their height.
- Phones have no tabs or status bar, so those elements have no effect there.
- Phones and tablets need fonts of their own. See [Fonts on iPhone and iPad](#fonts-on-iphone-and-ipad).

## Profiles for different devices

A profile is a named set of changes, such as Desktop or Mobile. Your profiles sync with your vault, and each device remembers which one it uses.

- To make one, choose **Profile options** (the three dots beside **Profile**), then **New profile…**. Start from a copy of another profile, or from the theme with no changes.
- To change the profile a device uses, choose it from the **Profile** menu in the editor, from **Profile on this device** in the plugin's settings, or with the **Switch profile** command.
- Editing a profile changes it on every device that uses it. Two devices can edit different profiles without losing either one's changes. If both edit the same profile before they sync, one device's version is kept.
- Your saved palettes and the list of fonts are shared by all profiles.
- If a device doesn't have a font you chose, it shows the theme's font. Your choice is kept for devices that have it.

You start with one profile, **Main**. You can rename it, but not delete it.

## Fonts on iPhone and iPad

**Fonts don't travel between devices.** Installing a font on your Mac, or syncing your vault, doesn't put the font on your iPhone or iPad. This plugin syncs the *names* of your fonts and the choices you make, never the font files. Each device needs its own copy, and your font's license has to allow that.

**iOS doesn't let plugins list its fonts.** So the plugin on your computer saves its font list with your settings. Your iPhone or iPad then checks each name and shows only the fonts it has, with their widths and weights.

### Set it up

1. Install the fonts on your iPhone or iPad. They come from an app: get one that contains fonts, open it, and install them from there. See Apple's [Install and manage fonts on iPad](https://support.apple.com/guide/ipad/install-and-manage-fonts-ipad952422ba/ipados).
2. For your own font files, use a font installer app, or a configuration profile, which is how organizations do it. Apple documents the [Fonts payload](https://support.apple.com/guide/deployment/depeba084b8/web), which takes TrueType and OpenType fonts. 9to5Mac [walks through both routes](https://9to5mac.com/2019/06/12/ios-13-how-to-use-custom-fonts-on-iphone-and-ipad/). Only install profiles from a source you trust.
3. Check that the font appears in **Settings → General → Fonts**. Fonts installed with a profile may be listed with the profile instead.
4. Open the vault in Obsidian on your computer with this plugin on, and let it sync.
5. Quit and reopen Obsidian on your iPhone or iPad.

If you use Obsidian Sync, turn on **Active community plugin list** and **Installed community plugin list** on each device, because those choices don't sync. See [Sync settings](https://obsidian.md/help/sync/settings).

### If something looks wrong

| What you see | What to try |
| --- | --- |
| A message about opening the vault on your computer | The font list hasn't arrived. Repeat steps 4 and 5, and check your sync settings. |
| A font is missing from the menu | Make sure it's installed on this device, then quit and reopen Obsidian. For a font your computer doesn't have, choose **Another font…** and type its name. Its weights and widths won't be listed. |
| The font is installed, but text still uses the theme's font | Some fonts work in Apple's apps but not in others. Apple's web engine has an [open report](https://bugs.webkit.org/show_bug.cgi?id=200627) about this, and there's an [Obsidian forum report](https://forum.obsidian.md/t/trouble-using-3rd-party-fonts-on-ios/102974) too. Try installing the font another way, or keep its file in your vault with a plugin such as [Custom Font Loader](https://github.com/pourmand1376/obsidian-custom-font). |
| Some weights or widths are missing | Each one is a separate font file unless the font is variable. Install the missing files on this device. |
| Obsidian quits while you type | People reported this in 2024 with [custom fonts on iOS](https://forum.obsidian.md/t/ios-mobile-app-crashes-on-title-editing-custom-font/83859), and the thread doesn't confirm a fix. Update iOS and Obsidian, then try a non-variable version of the font or go back to the default. |

## Privacy and access

- **Installed fonts.** On desktop, the plugin reads the names of the fonts on your computer, which are outside your vault, to fill the font menu. It opens a font's file only to find out whether the font is variable and which axes it has. Your settings store the names of those fonts and any variable axes, never the font files, so that your phone or tablet can use the list. Nothing is sent anywhere except by whatever syncs your vault.
- **Network.** Better Appearance Settings makes no network requests and collects no data.
- **Your vault.** It writes its own settings and, when you ask for it, the exported CSS snippet.
- **Clipboard.** **Copy palettes as JSON** puts your palettes on the clipboard. The plugin never reads the clipboard.

## Install by hand

Copy `main.js`, `manifest.json`, and `styles.css` into `<vault>/.obsidian/plugins/better-appearance-settings/`, then turn on Better Appearance Settings in **Settings → Community plugins**.

## Develop

```bash
npm install
npm run dev     # rebuild on change
npm test
npm run lint
npm run build   # type-check and production bundle
```

`src/elements.ts` lists every editable element. The panel, live styles, example, and exported snippet all read from it. `styles.css` is generated by the build, so edit `src/panel.css` or `src/css.ts` instead.

## License

[MIT](LICENSE)
