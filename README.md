# Memora

Memora adds personal project folders to Gemini's desktop sidebar. Each shortcut stores a conversation title, its Gemini link and its assigned project in this browser profile.

## Install

1. Open `chrome://extensions` in Chrome 126 or newer. In Brave, open `brave://extensions`.
2. Enable **Developer mode**, choose **Load unpacked**, and select **outputs/chrome-mv3**, the directory containing `manifest.json`. Keep the directory in place while the extension is installed.
3. Refresh Gemini and open its main menu to see **Projects**. You can also find **Memora** in the browser's Extensions menu.

## Use

- Select **+** beside **Projects**, enter a name, then expand the folder.
- **Add current chat** saves the open conversation once. The toolbar popup also supports creating a project and saving the current conversation if the sidebar is unavailable.
- **New chat** opens Gemini’s composer in a separate tab for that project. Send the first message there. Memora checks the new conversation link and the rendered first turn before filing it. Opening an existing chat, reloading the draft or leaving the page ends automatic filing. If a layout change prevents filing, open the resulting chat and choose **Add current chat**.
- Select a saved title to reopen it. The shortcut’s **⋯** menu lets you move it to another project or remove it. The project’s **⋯** menu lets you rename or delete the folder.

Deleting a folder removes its local shortcuts. The conversations remain in Gemini. Projects belong to one Gemini account per browser profile. Uninstalling Memora clears its local library.

## Build and test

The source uses WXT, TypeScript and Chrome Manifest V3. With Node.js 24 LTS and npm, run:

```sh
npm ci
npm run check
npm run build
npx playwright install chromium
npm test
```

The build writes the unpacked extension to `outputs/chrome-mv3`. After rebuilding an installed copy, use **Reload** on the extension card, then refresh Gemini.

Browser tests use a temporary profile and a local HTTPS Gemini fixture. To use an installed Microsoft Edge on Windows, set `$env:MEMORA_BROWSER = 'msedge'` in PowerShell before running `npm test`. The tests cover browser restart, duplicate saves, two simultaneous drafts, abandonment, moving and deleting shortcuts, theme changes and sidebar remounting.
