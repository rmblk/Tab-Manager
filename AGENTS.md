# Tab Manager agent instructions

Tab Manager is a device-local WebExtension for saving tab groups and moving them with versioned JSON files. Read `README.md` for the platform matrix and browser smoke tests.

## Project boundaries

- Use shared, dependency-free JavaScript in `src/` and browser-specific Manifest V3 files in `manifests/`. Put live browser API calls in `src/browser.js` and local storage operations in `src/storage.js`.
- Keep archived URLs and titles on the device in `storage.local`. Keep account, sync, analytics, and external requests out of the extension. Request only the browser permissions needed for the behavior you implement.
- Chrome desktop supports native groups. Safari uses named archives from pasted links. Verify public API support before adding a native-group feature for Safari or a mobile Chrome target.
- Treat exported JSON as a portable public contract. Keep existing supported files importable when the schema evolves. Use archive UUIDs for stored identities and keep live tab, window, and group IDs transient.
- Validate imported URLs and other fields before writing or reopening an archive. Render untrusted values as text. Keep real exports and browsing data out of the repository.
- Saving is non-destructive. When implementing a save-and-close action, require an explicit user choice, persist the archive before closing tabs, and account for tabs that could not be saved. Treat drag-and-drop for live Chrome tabs as follow-up work.

## Verification

- Run `npm run check` to build both targets and run the Node tests. You can run `node scripts/build.mjs` and `node --test` directly.
- Change source files and manifests. Rebuild generated files under `dist/`.
- For browser-facing changes, use the README smoke tests for the affected targets and report device coverage accurately.
