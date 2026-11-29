# Tab Manager

Organize open Chrome tabs, save tab groups in your browser’s local extension storage, and carry them between devices in a JSON file. Tab Manager runs without an account, a server, or network requests of its own. Reopening an archive loads the saved URLs normally.

| Browser | Save | Restore |
| --- | --- | --- |
| Chrome desktop | Save a native group or a selection of ungrouped tabs from the current window | Recreate a native group in the current window |
| Safari on Mac, iPhone, and iPad | Name an archive and paste tab URLs | Open the URLs as tabs in the current Safari window |
| Chrome on Android and iPhone | The standard mobile Chrome app has no extension install support | — |

Safari's public Web Extension APIs leave native Tab Groups inaccessible. For a Safari archive, copy the URLs from your tabs and paste them into **Save from links**. To organize a restored archive in Safari, select or create a native Safari Tab Group before opening Tab Manager. [WebKit extension APIs](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/WebProcess/Extensions/Interfaces/WebExtensionAPINamespace.idl) · [Chrome Web Store device compatibility](https://support.google.com/chrome_webstore/answer/1698338?hl=en)

## Build and run

Use Node.js 22 or newer. The build has zero dependencies.

```sh
npm run check
```

This builds `dist/chrome` and `dist/safari` and runs the Node tests. You can also build directly with `node scripts/build.mjs` and run tests with `node --test`.

### Chrome desktop

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select `dist/chrome`.
3. Open a few ungrouped web pages and a tab group in the same window. Use the extension toolbar menu to open Tab Manager.
4. In **Ungrouped tabs**, select a few pages and try **Save tabs**. The archive should appear under **Saved groups** while the selected tabs stay ungrouped. Use **Group and save** with a new name, then select another tab and use **Group tabs** to add it to an existing group.
5. Save a native group from **Open groups**, then export the library, import the file, and try **Restore**. The restored group should preserve tab order, title, color, and collapsed state.

Tab Manager lists ungrouped tabs from its current window. Pinned tabs can be saved while they stay pinned. Unpin them in Chrome before grouping them. Browser pages such as Chrome Settings are skipped when saving.

### Safari on Mac, iPhone, and iPad

On Mac, enable developer features in Safari Settings, then choose **Add Temporary Extension** on the **Developer** tab and select `dist/safari`. Enable Tab Manager in **Extensions** and open it from Safari's toolbar. [Apple’s Safari testing guide](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension)

For iPhone or iPad, generate the containing app with Xcode, then run its iOS scheme on a device or simulator. Pick a development team in Xcode if device signing requires it. Enable Tab Manager in Safari after the app installs. [Apple’s Safari packaging guide](https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari)

```sh
xcrun safari-web-extension-packager "$PWD/dist/safari" --project-location "$PWD/dist/safari-app"
```

To exercise the Safari build, save a pair of HTTP or HTTPS URLs, export from the library, import [the example](examples/archive.v1.json), and open its tabs. **View export JSON** lets you copy the file contents if the browser's download flow gets in the way.

## Archive format

The [version 1 example](examples/archive.v1.json) is a ready-to-import file. It stores a stable archive ID, group title, UTC save time, ordered URLs and tab titles, and optional group color and collapsed state. The importer validates the whole file before writing, merges groups by ID, and skips IDs already in the library. It opens tabs only when you choose a restore action.

Only HTTP and HTTPS URLs can be saved and restored. Treat exports as private because they contain full URLs and page titles. Device-local extension storage can be cleared by uninstalling the extension or removing its data. Export a JSON copy for a backup.

## Project layout

| Path | Purpose |
| --- | --- |
| `src/archive.js` | Portable archive model, JSON validation, and paste-links capture |
| `src/browser.js` | WebExtension tab and group operations |
| `src/storage.js` | Local library backed by `storage.local` |
| `src/open.*`, `src/index.html`, `src/main.js`, `src/style.css` | Toolbar launcher and archive workspace |
| `manifests/`, `scripts/` | Browser manifests and build script |
| `test/`, `examples/` | Automated checks and a shareable sample archive |

The first version saves copies of open groups. Automatic save-and-close and a Chrome drag-and-drop workspace for organizing live tabs are follow-up features. The Safari build is ready for packaging and device testing.

## License

Tab Manager is released under the [MIT License](LICENSE).
