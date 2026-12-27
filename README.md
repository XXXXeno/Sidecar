# Sidecar

Watch Claude Code work in a little 3D office. Claude takes the center desk, subagents work beside it, and a bell lights up when a session needs you. Click a worker to inspect its assignment, recent tools and confirmed edits.

**[Download Sidecar.exe for Windows x64](https://github.com/XXXXeno/Sidecar/releases/latest/download/Sidecar.exe)** · [All releases](https://github.com/XXXXeno/Sidecar/releases) · [macOS or Linux](#run-from-source) · [Connect an iPhone](#watch-on-iphone)

Double-click **Sidecar.exe** to open the office. The Windows download includes the runtime and graphics. No installer, terminal or API key is required.

![Three animated workers editing a gallery, searching the project and running tests in Sidecar](docs/office.webp)

[Still image](docs/office.png) · [Recap preview](docs/recap.png) · [iPhone preview](docs/iphone.png)

The previews use synthetic records. Sidecar opens in **Live** mode. It reads local activity and leaves your projects, Claude settings and transcripts alone.

## Windows quick start

1. Save **[Sidecar.exe](https://github.com/XXXXeno/Sidecar/releases/latest/download/Sidecar.exe)** somewhere convenient on a 64-bit Windows 10 or 11 PC. Double-click it. The first launch takes a few seconds.
2. Start a local Claude Code session. The room follows your latest session automatically. For a tour without Claude, choose **Settings → Try the demo**.
3. Right-click the orange Sidecar robot near the clock to open another view, connect an iPhone, start the demo, open a browser tab or quit. Look under the hidden icons arrow if necessary.

Sidecar opens an Edge app window when available and otherwise uses your default browser. Closing the window lets the reader exit after five minutes without a connected display if phone sharing is off. **Quit Sidecar** in the tray stops the reader and phone link immediately. Launching the EXE again reuses any running local reader.

### Verify, update or remove

- The Windows executable is **unsigned**. Download it from this repository's [Releases](https://github.com/XXXXeno/Sidecar/releases) page. Compare `Get-FileHash .\Sidecar.exe -Algorithm SHA256` in PowerShell with the [published checksum](https://github.com/XXXXeno/Sidecar/releases/latest/download/Sidecar.exe.sha256) for that version.
- The EXE unpacks and verifies its application files in `%LOCALAPPDATA%\Sidecar\app` (about 88 MiB per build). It leaves your Claude installation alone. It doesn't register a service or start with Windows.
- To update, choose **Quit Sidecar** and replace the EXE with the new download. If you used the source launcher first, close all Sidecar windows and let the old reader exit before opening the new version.
- To remove it, quit Sidecar and delete the EXE and its Sidecar app cache. If you configured a notification hook, remove the Sidecar hook from your Claude settings too. Browser preferences are separate.

## Run from source

1. [Download the source ZIP](https://github.com/XXXXeno/Sidecar/archive/refs/heads/main.zip) and extract it. Keep the files together. The source version needs [Node.js](https://nodejs.org/) 22 or newer.
2. On macOS or Linux, run `node launch.js` or `node launch.js --demo` in the extracted folder. Windows users running from source can double-click **Start Sidecar.cmd** or **Try demo.cmd**. The scripts also look for the runtime bundled with Codex.
3. Use Claude Code on the same computer. Choose a session from the folder menu to pin it. **Live** resumes auto-follow.

No dependency install, Claude API key or cloud account is needed. The demo loops through an example edit, a failed check, a retry and a question. It never writes to your logs or triggers a desktop notification. New Claude activity takes you back to live work.

To use a browser tab, run `node launch.js --browser`. To see server messages, run `node server.js` and open [the local office](http://127.0.0.1:47831/). Stop a foreground server with Ctrl+C. The launcher reuses a running server. A server it started shuts down after five minutes without a connected display once phone sharing is off.

## While you work

<img src="docs/mini.png" width="320" align="right" alt="Mini monitor with three live workers and shortcuts to the board, activity and recap" />

**Keep a small window nearby.** Press **M** to toggle the mini monitor. In browsers with [Document Picture-in-Picture](https://developer.mozilla.org/en-US/docs/Web/API/Document_Picture-in-Picture_API), it floats above your editor. Other browsers open a regular popup. Select a worker to inspect the desk in the main window.

**Use a second monitor.** Press **H** to hide controls. If supported, choose **Settings → Keep screen awake** for 30 minutes to four hours. This optional [screen wake lock](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API) can delay automatic locking. It runs only while the main desktop window is visible and ends on reload or close. The timer keeps counting while the window is hidden. Normal power settings apply by default.

**See what needs you.** Press **N** or click the bell. Prompts and recent failures across sessions stay visible even when a different session is pinned. Select one to jump to the relevant desk. Respond in Claude Code.

**Choose when to be interrupted.** Desktop alerts start off. Choose a level in the bell panel to receive [browser notifications](https://developer.mozilla.org/en-US/docs/Web/API/Notification/requestPermission_static) for questions, errors or finished replies. They omit file names and task text. Keep Sidecar running. Permission dialogs can require the [optional hook](#optional-permission-notifications).

<br clear="right" />

## Catch up after a break

- **Before you leave**, press **R** and choose **Mark reviewed**. The Recap badge counts new events for that session. You can undo the most recent mark in the panel.
- **When you return**, choose **Since review** to see confirmed edits, recorded line changes, failures and the latest test, build and lint results. You can also review the latest request, the last 15 minutes or all loaded records.
- **Inspect a change** by clicking a result or file. The office pauses at that moment in replay. Press **Space** to continue, scrub the timeline or step one event at a time. Replay compresses long gaps. Pausing on a real event holds your place when new activity arrives. **Live** lights up so you can catch up when ready. An uninterrupted replay returns automatically when fresh activity comes in. A pinned session follows only its own updates.
- **Find a specific action** with **/**. Search by worker, tool, file or outcome. For example, try `test failed` or `Scout read`. Search covers all loaded events. Use **Show older events** for more results.
- **Copy recap** puts a plain-text summary on your clipboard. Turn on Privacy mode first to omit project and file names. If the browser restricts clipboard access, Sidecar shows selectable text.

![Recap showing successful checks, a previous failure and confirmed edits](docs/recap.png)

## Watch on iPhone

Sidecar runs in Safari while Claude Code stays on the PC. You can watch activity, explore the room and replay work from your phone. All controls are read-only.

1. Connect the iPhone and PC to the same trusted home network. Keep the PC awake with Sidecar running.
2. Select the phone icon in Sidecar or choose **Connect iPhone** from the Windows tray menu. If the window is narrow, use **Settings → Connect phone**.
3. Choose the connection that reaches your phone. Sidecar follows the latest session by default. Clear **Show names and task text** to strip identifying labels on the PC. Select **Include other recent sessions** only if you want to browse history on the phone.
4. Click **Show pairing code**. On iPhone, [open Camera in Photo mode, point it at the code and tap the link](https://support.apple.com/en-ie/guide/iphone/iphe8bda8762/27/ios/27). Keep the code and link private. The invitation works once and expires in five minutes.
5. Keep the Safari tab open. Tap a worker for details, swipe to orbit, pinch to zoom or try **Views → Walk** and use the thumbstick. Swipe down on a panel heading to dismiss it. Rotate the phone for a wide view of the room. Use **Recap** and the bell to review the sessions you shared. Keep the tab visible for live updates.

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
- **Settings** controls lighting, graphics, motion, labels and privacy. On a PC, walking, turning, dragging and zooming follow your display’s refresh rate. While you watch, Eco targets 20 fps, Balanced 30 fps and High 60 fps. Save power when idle lowers the target to 10 fps after 20 seconds without interaction in a quiet office. A tall display shows a recent-activity strip in Office view.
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
- Turn on **Privacy mode** before sharing your screen. It hides names of projects, files and tasks, and custom roles. This changes what is shown on screen. Use the phone sharing options to limit which data leaves the PC. Browser local storage holds preferences and up to 40 desktop review points. A review point contains an opaque session ID, an event time and a count. Phone review points stay in the paired tab and clear on disconnect. Transcripts remain in the Claude Code directory.
- The app does not edit your Claude settings, tasks, projects or transcripts. Keep personal data and locally generated hook snippets out of version control.

## Optional permission notifications

Questions and errors recorded in transcripts work by default. For permission dialogs that don't appear in the transcript, an optional [Claude Code Notification hook](https://code.claude.com/docs/en/hooks#notification) can send a short signal while Sidecar is running.

1. With the EXE, open the current version folder under `%LOCALAPPDATA%\Sidecar\app` and run `.\node.exe hook-settings.js` in PowerShell. From source, double-click **Show optional hook.cmd** or run `node hook-settings.js`. This prints a configuration example for your local paths, assuming Claude's Bash command hook shell.
2. If you want these alerts, merge the printed Notification entry into your Claude Code settings. Preserve any existing settings and hooks. Review it in Claude Code's `/hooks` menu. Restart Claude Code if needed.
3. Remove only the Sidecar entry to disable it. Regenerate the paths if you move this folder or change Node installations.

The hook forwards only the session identifier and a fixed notification category to loopback. It produces no output or approval decision, and exits quietly if Sidecar isn't running. A prompt may take a few seconds to signal. Respond in Claude Code.

## Troubleshooting

- **No activity** — check that the session is writing local JSONL records. Select Live to leave a pinned session or replay. If port 47831 is occupied by a different application, free that port before starting Sidecar.
- **Disconnected** — reopen the launcher. If a display was suspended for several minutes, refresh it after the server starts.
- **Activity monitor without 3D** — check that WebGL 2 and graphics acceleration are available in your browser. Use an up-to-date Edge or Chrome window.
- **The source launcher cannot find Node** — use the Windows EXE or install Node.js 22+ to run from source.
- **Mini monitor won't open** — use the button in the desktop browser and check whether popups are blocked. The floating mode depends on browser support.
- **Counts look different from a full project log** — reports reflect the selected range of loaded events. One failed test command and a successful rerun both count. The latest result appears alongside the totals.

## Development

- [Build and verify the Windows EXE](windows/README.md) using the pinned runtime and an explicit list of packaged files.

- `node --test tests/*.test.js` runs parser, replay, server and pairing tests with no dependencies.
- `npm run test:browser` runs four optional integration tests with Playwright, WebKit and either Edge on Windows or Playwright Chromium elsewhere. To prepare a development checkout, use `npm install --no-save --package-lock=false playwright` and `npx playwright install chromium webkit`.
- Run `node tests/review-browser.cjs` for the review and alert flows or `node tests/mini-browser.cjs` for the second window. The browser tests use temporary synthetic logs. The phone test pairs over an isolated loopback adapter.
- `monitor/` reads and normalizes logs. `server.js` serves the local app. `public/model.js` derives statuses and playback, `public/app.js` manages controls, and the scene modules construct the room and animate the characters.
- Bundled [Three.js r174](public/vendor/THREE-LICENSE.txt) includes RoundedBoxGeometry with a local import. [Manrope](public/vendor/MANROPE-LICENSE.txt) is from @fontsource-variable/manrope 5.2.5. Phone pairing uses [qrcode-generator 2.0.4](public/vendor/QRCODE-LICENSE.txt) and [TweetNaCl.js 1.0.3](public/vendor/TWEETNACL-LICENSE.txt) packaged as local modules. Third-party license notices travel with the assets.
