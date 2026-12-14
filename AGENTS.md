# Repository Guidelines

## Project Structure

Memora is a WXT and TypeScript extension that adds project folders to Gemini. `entrypoints/background.ts` serializes storage writes and tracks project drafts by tab. `entrypoints/content.ts` mounts the Projects sidebar. The toolbar popup's HTML, CSS, and event handlers live in `entrypoints/popup/`.

Keep project and shortcut rules in `lib/model.ts`, Gemini selectors and navigation logic in `lib/gemini.ts`, and sidebar controls and styles in `lib/sidebar.ts` and `lib/sidebar.css`. Edit manifest settings in `wxt.config.ts`. Rebuild the unpacked extension after changing its source.

## Development Commands

Use Node.js 24 LTS and npm. Run these commands from the project root.

- `npm ci` installs the versions recorded in the lockfile.
- `npm run dev` starts WXT in development mode.
- `npm run check` generates WXT types and runs the TypeScript checker.
- `npm run build` produces the unpacked extension in `outputs/chrome-mv3/`.
- `npx playwright install chromium` installs the browser for integration tests. Run `npm test` after building so the tests exercise the latest bundle.

## Coding Style

Use two-space indentation, single-quoted strings, camelCase functions, and PascalCase types such as `Library` and `Shortcut`. Follow neighboring modules for formatting. The package scripts provide type checking and have no dedicated lint or formatting command.

## Testing

Name tests `tests/*.test.mjs` and use Node's built-in test runner. Put storage and URL cases in `model.test.mjs`. Put interactions involving tabs, browser restarts, or sidebar redraws in `browser.test.mjs`, which uses Playwright with a local HTTPS fixture. For a focused model run, use `node --test tests/model.test.mjs`.

## Commits and Pull Requests

The short Git history uses lowercase summaries such as `implemented phase 1`. Use a concise subject that names the behavior changed. In a pull request, describe the user-visible effect and how you verified it. Link the relevant issue when available and include a screenshot for visible sidebar or popup changes.
