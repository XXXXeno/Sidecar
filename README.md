# Sidecar

A local 3D office for watching Claude Code. Claude has the center desk. Subagents use the side desks, and the team list includes workers who don't fit on screen. Click a worker to inspect their assignment, actions and confirmed edits.

![Sidecar showing a synthetic session in the office](docs/office.png)

See the [iPhone preview](docs/iphone.png). Both previews use test records. The app opens in **Live** mode and never seeds your history with example work.

## Start on Windows

Double-click **Start Sidecar.cmd**. Move the window to your monitor and press **F** for full screen. Sidecar prefers an Edge app window and falls back to the default browser. The launcher checks the local Codex runtime first, then uses Node.js on PATH. Node 22 or newer is required. No package installation, Claude API key, GitHub account or internet connection is needed to run the office.

If you prefer a browser tab, run `node launch.js --browser`. For a foreground server with diagnostics, run `node server.js` here, then open [the office](http://127.0.0.1:47831/). Stop the foreground server with Ctrl+C. The Windows launcher reuses an existing listener and shuts down a server it started after five minutes without a connected display.

Start a regular Claude Code task on this computer. Sidecar picks up new records within a few seconds. **Auto-follow** switches to the most recently active session. Open the folder selector to pin a session. **Live** resets auto-follow. **Replay** animates the captured history of the selected session. Pauses between events are compressed, and you can scrub, step, pause and change speed. Fresh live work takes priority over a replay.

## Watch on iPhone

Sidecar runs in Safari while Claude Code stays on the PC. You can watch activity, explore the room and replay work from your phone. All controls are read-only.

1. Connect the iPhone and PC to the same trusted home network. Keep the PC awake with Sidecar running.
2. On Windows, double-click **Connect iPhone.cmd** or select the phone icon in Sidecar. If the window is narrow, use **Settings → Connect phone**.
3. Choose the connection that reaches your phone. Sidecar follows the latest session by default. Clear **Show names and task text** to strip identifying labels on the PC. Select **Include other recent sessions** only if you want to browse history on the phone.
4. Click **Show pairing code**. On iPhone, [open Camera in Photo mode, point it at the code and tap the link](https://support.apple.com/en-ie/guide/iphone/iphe8bda8762/27/ios/27). Keep the code and link private. The invitation works once and expires in five minutes.
5. Keep the Safari tab open. Tap a worker for details, swipe to orbit, pinch to zoom or try **Views → Walk** and use the thumbstick. Swipe down on a panel heading to dismiss it. Rotate the phone for a wide view of the room.

Use **Stop sharing** on the PC or **Settings → Disconnect phone** on the phone when finished. Sharing expires after 15 minutes without an update from the phone or 12 hours in total. Closing the Safari tab can discard its pairing. Start a fresh code to reconnect.

### If the phone cannot connect

- Check that both devices are on the same local network and the correct PC connection is selected. Guest Wi-Fi may isolate devices. A VPN can also block local traffic. Use a new code if the old one has expired or was already claimed.
- Windows Firewall may block the temporary phone listener. If this is your own trusted network, check its Windows network profile and [Windows Firewall rules](https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/rules). A rule, if needed, should be limited to the Sidecar Node executable, inbound TCP port 47832, the Private profile and your local subnet. Leave the firewall enabled. Sidecar never changes Windows settings or needs router port forwarding.
- A sleeping PC, suspended phone tab or Wi-Fi change can interrupt the link. Bring the tab forward and let Sidecar retry. If sharing ended, open the phone panel on the PC and scan a new code.

## Explore

- **Office** resets the camera. Drag to orbit, scroll to zoom, or press **O** for a higher view.
- **Walk** uses WASD, mouse drag or the arrow keys. Hold Shift to move faster. Click a desk or the physical project board.
- **Director** moves between workers and the full room. **Lounge** shows resting agents and the studio cat.
- **Team** lists agents for the selected session. The nicknames are assigned locally. Additional workers can be brought to a desk by selecting them.
- **Board** shows task and to-do updates, confirmed changed files and recorded line counts. Without a task list, it shows worker statuses. **Activity** filters recent events by edits, tests and errors.
- **Settings** controls lighting, graphics, motion, labels and privacy. Use Eco for a lower GPU load. A tall display shows a recent-activity strip in Office view.
- **1**, **2**, **3** inspect the center, left and right desks. **H** toggles ambient view. **Space** toggles replay. **Esc** dismisses the current view. Use **F** for full screen.

## What the office can see

Sidecar reads timestamped events from the local [Claude Code session transcripts](https://code.claude.com/docs/en/how-claude-code-works) in `~/.claude/projects`, or `$CLAUDE_CONFIG_DIR/projects` if configured. It supports ordinary and workflow subagent files. It cannot see a web chat, remote VM or other session that does not write logs on this computer. If using WSL or a custom config folder, set `CLAUDE_CONFIG_DIR` to a readable local config directory before starting the server. It does not launch Claude, spend tokens or approve actions.

Statuses are estimates from observed events. Animations show recorded activity. A completed reply may be one step in a longer project. After two minutes without a fresh event an unfinished task shows **No update**. A long command may still be running. A recent tool failure can be followed by an automatic retry. The clocks show local time or the current replay time.

Counts reflect a **recent window**. At startup the reader samples up to 8 MiB per main transcript and 4 MiB per worker. It retains up to 240 normalized events per stream in memory. It selects up to 20 recently modified sessions plus recently active ones, and prioritizes recent agents. Very large single records over 3 MiB and malformed lines may be skipped. A replay can begin mid-task. Confirmed edits require successful file tool results. Line counts cover available patch hunks and can include multiple revisions of the same line. Shell edits, background jobs and individual test assertions may not be visible. A test run is recognized from common test commands and their tool results.

## Privacy

- The desktop listener uses IPv4 loopback at 127.0.0.1 on port 47831. Phone sharing starts **off**. All graphics, scripts and fonts are local. There is no telemetry or third-party service. As with any localhost application, other programs with access to this PC may reach the listener.
- **Show pairing code** starts a separate listener on the selected private IPv4 address at port 47832. It accepts only devices on that subnet. Only the paired device can read the activity feed. Other devices on the subnet can load the static phone page. The phone cannot start sharing or send notification hooks.
- The feed uses [authenticated encryption](https://doc.libsodium.org/secret-key_cryptography/secretbox) with a fresh key in the QR link's [URL fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment). The page removes the fragment and keeps pairing credentials in tab session storage for reloads. The initial page and scripts travel over HTTP. A network attacker could modify those files, so only pair on a trusted network. Never publish or forward a pairing link.
- Browser data contains short session titles, project and file names, task labels, tool categories, outcomes and timestamps. Code, raw message bodies, thinking text, shell commands and tool output are excluded. The patch counter reads diff lines locally and forwards counts only.
- Turn on **Privacy mode** before sharing your screen. It hides names of projects, files and tasks, and custom roles. This changes what is shown on screen. Use the phone sharing options to limit which data leaves the PC. Only display preferences are stored in browser local storage. Transcripts remain in the Claude Code directory.
- The app does not edit your Claude settings, tasks, projects or transcripts. Keep personal data and locally generated hook snippets out of version control.

## Optional permission notifications

Questions and errors recorded in transcripts work by default. For permission dialogs that don't appear in the transcript, an optional [Claude Code Notification hook](https://code.claude.com/docs/en/hooks#notification) can send a short signal while Sidecar is running.

1. Double-click **Show optional hook.cmd** or run `node hook-settings.js`. This prints a configuration example for your local paths, assuming Claude's Bash command hook shell.
2. If you want these alerts, merge the printed Notification entry into your Claude Code settings. Preserve any existing settings and hooks. Review it in Claude Code's `/hooks` menu. Restart Claude Code if needed.
3. Remove only the Sidecar entry to disable it. Regenerate the paths if you move this folder or change Node installations.

The hook forwards only the session identifier and a fixed notification category to loopback. It produces no output or approval decision, and exits quietly if Sidecar isn't running. A prompt may take a few seconds to signal. Respond in Claude Code.

## Troubleshooting

- **No activity** — check that the session is writing local JSONL records. Select Live to leave a pinned session or replay. If port 47831 is occupied by a different application, free that port before starting Sidecar.
- **Disconnected** — reopen the launcher. If a display was suspended for several minutes, refresh it after the server starts.
- **Activity monitor without 3D** — check that WebGL 2 and graphics acceleration are available in your browser. Use an up-to-date Edge or Chrome window.
- **The launcher cannot find Node** — install Node.js 22+ or point PATH at an existing Node runtime.

## Development

- `node --test tests/*.test.js` runs parser, replay, server and pairing tests with no dependencies.
- `node tests/browser.cjs` runs an optional browser test with Playwright and Edge on Windows or Playwright Chromium elsewhere. Both browser tests use synthetic, temporary logs.
- `node tests/phone-browser.cjs` also needs Playwright WebKit. It pairs over an isolated loopback adapter and exercises the iPhone layout, live updates, rotation, touch controls, replay and disconnection.
- `monitor/` reads and normalizes logs. `server.js` serves the local app. `public/model.js` derives statuses and playback, `public/app.js` manages controls, and the scene modules construct the room and animate the characters.
- Bundled [Three.js r174](public/vendor/THREE-LICENSE.txt) includes RoundedBoxGeometry with a local import. [Manrope](public/vendor/MANROPE-LICENSE.txt) is from @fontsource-variable/manrope 5.2.5. Phone pairing uses [qrcode-generator 2.0.4](public/vendor/QRCODE-LICENSE.txt) and [TweetNaCl.js 1.0.3](public/vendor/TWEETNACL-LICENSE.txt) packaged as local modules. Third-party license notices travel with the assets.
