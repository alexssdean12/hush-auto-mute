# Hush: Auto-Mute Tabs (Firefox)

Every tab starts muted. You allow audio when you want it.

## What it does
- **Mutes every new tab** and every tab that navigates to a new site.
- **Allow this tab**: unmutes the current tab until it leaves that site or closes.
  Clicking the speaker icon on the tab does the same thing.
- **Always allow a site**: e.g. `youtube.com` (this also covers `www.` and `m.` subdomains).
  You can remove sites from the list in the popup.
- **Shortcut**: Alt+Shift+M allows or re-mutes the current tab
  (you can change it in `about:addons` → ⚙ → Manage Extension Shortcuts).
- **On/off switch**: turning auto-mute off unmutes only the tabs Hush muted, not tabs you muted yourself.

Needs Firefox 140 or newer, on desktop. Firefox for Android doesn't support muting tabs from an extension.

## Install

**Quick test (removed when Firefox restarts)**
1. Go to `about:debugging#/runtime/this-firefox`
2. Click **Load Temporary Add-on…** and pick `hush-auto-mute.xpi` (or `manifest.json` from the unzipped folder)

**Permanent, option A: sign it (free)**
1. Sign in at https://addons.mozilla.org/developers/
2. Submit a new add-on, choose **"On your own"** (unlisted), and upload the `.xpi`
3. Mozilla signs it automatically, usually within minutes. Download the signed file and open it in Firefox.

**Permanent, option B: Firefox Developer Edition or Nightly**
1. In `about:config`, set `xpinstall.signatures.required` to `false`
2. Open the `.xpi` file in Firefox (drag it in, or File → Open)

## Files
- `manifest.json`: extension config (Manifest V3)
- `background.js`: muting logic
- `popup.html` / `popup.js`: the toolbar popup
- `icon.svg`: toolbar icon

## License
MIT. See [LICENSE](LICENSE).
