# GitHub Copilot instructions

Use the root `AGENTS.md` for project conventions and `README.md` for setup and the supported browser workflows.

- Keep archives device-local and preserve the versioned JSON format across browser targets.
- Put native tab group calls behind the browser adapter. Safari uses the paste-links workflow.
- Keep capture non-destructive and validate imports before writing storage or opening tabs.
- Run `npm run check` after changes. Edit `src/` and `manifests/`, then regenerate `dist/` with the build script.
