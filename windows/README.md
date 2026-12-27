# Building Sidecar.exe

For normal use, [download the Windows executable](https://github.com/XXXXeno/Sidecar/releases/latest/download/Sidecar.exe). The build instructions below are for maintainers.

## Build from a clean checkout

Use an x64 Windows PC with Windows PowerShell 5.1, .NET Framework 4.8 and a .NET SDK 8 or newer. The SDK supplies the Roslyn compiler. The released EXE runs on the Windows framework and needs no SDK, npm package installation or global Node installation.

From the repository root, run these commands in PowerShell.

```powershell
powershell.exe -NoProfile -File .\windows\build.ps1
powershell.exe -NoProfile -File .\tests\windows-package.ps1
```

The first command writes `dist\Sidecar.exe` and `dist\Sidecar.exe.sha256`. The second runs the EXE from a new folder with only Windows directories on its search path. It checks the contents, relaunches, and tests repair of a damaged stylesheet in that disposable folder.

The build reads the [official Node.js v24.24.0 Windows x64 archive](https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip) and compares it with the digest pinned from the [upstream checksum list](https://nodejs.org/dist/v24.24.0/SHASUMS256.txt). Use `-NodeArchive C:\path\to\node-v24.24.0-win-x64.zip` for a local copy. The unmodified runtime and its license are the only files included from that archive. The remaining payload comes from [files.txt](files.txt). No files are discovered by recursively packing the checkout.

## Check the build

```powershell
Get-FileHash .\dist\Sidecar.exe -Algorithm SHA256
Get-Content .\dist\Sidecar.exe.sha256
(Get-AuthenticodeSignature .\dist\Sidecar.exe).Status
```

The outer EXE is unsigned. The bundled Node executable retains its upstream signature. The build fixes archive timestamps and uses the compiler's deterministic output mode. Comparing independently built EXEs also requires matching source bytes, SDK, framework and compression environment.

## Run and maintain

| Command | Result |
| --- | --- |
| `Sidecar.exe` | Open the live office |
| `Sidecar.exe --phone` | Open the pairing dialog with sharing still under user control |
| `Sidecar.exe --demo` | Open a sample replay |
| `Sidecar.exe --browser` | Open the default browser instead of an Edge app window |
| `Sidecar.exe --self-test` | Verify the package and start an isolated local test with no project records or visible window. A zero exit code indicates success. |

- [Package.cs](Package.cs) checks files in a per-build folder under the user's local application data. It uses the embedded file hashes to repair incomplete or changed files.
- [Sidecar.cs](Sidecar.cs) coordinates launches, opens the window and provides the Windows tray menu. If a compatible source-based reader is already listening, it simply opens that reader.
- [host.js](host.js) starts the same reader as the source build. The tray's Quit command closes the input pipe of its own child process. Other running monitors cannot be stopped through an HTTP request.
- Keep the file list in sync with the browser and monitor modules. Run `node --test tests/*.test.js` and the [browser tests](../README.md#development) before publishing.
- Each release should target the tested source commit and attach `Sidecar.exe` plus `Sidecar.exe.sha256` under those exact names. The download links use those names.
