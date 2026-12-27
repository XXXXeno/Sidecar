# Windows build smoke test. Work in isolated directories with no installed Node on PATH.
[CmdletBinding()]
param([string]$Exe)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (!$Exe) { $Exe = Join-Path $root 'dist\Sidecar.exe' }
$Exe = (Resolve-Path -LiteralPath $Exe).Path
$expected = (Get-Content -LiteralPath "$Exe.sha256" -Raw).Split(' ')[0]
if ((Get-FileHash -LiteralPath $Exe -Algorithm SHA256).Hash -ne $expected) {
    throw 'Executable checksum mismatch.'
}

$base = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$name = 'Sidecar-check-' + [Guid]::NewGuid().ToString('N')
$work = [IO.Directory]::CreateDirectory((Join-Path $base $name)).FullName
$testDir = [IO.Directory]::CreateDirectory((Join-Path $work ('Desktop & caf' + [char]233))).FullName
$testApp = Join-Path $testDir 'Sidecar.exe'
$vars = @('PATH', 'NODE_PATH', 'NODE_OPTIONS', 'CLAUDE_CONFIG_DIR', 'LOCALAPPDATA')
$before = @{}
foreach ($key in $vars) { $before[$key] = [Environment]::GetEnvironmentVariable($key) }

function Test-SidecarLaunch {
    $app = Start-Process -FilePath $testApp -WorkingDirectory $testDir -ArgumentList '--self-test' -WindowStyle Hidden -PassThru -Wait
    if ($app.ExitCode -ne 0) { throw "Packaged self-test failed with code $($app.ExitCode)." }
    if (@(Get-ChildItem -LiteralPath $testDir -Force).Count -ne 1) { throw 'Launch created files beside the EXE.' }
}

try {
    Copy-Item -LiteralPath $Exe -Destination $testApp
    $env:LOCALAPPDATA = Join-Path $work 'Local App Data'
    $env:CLAUDE_CONFIG_DIR = Join-Path $work 'No Claude installation'
    $env:PATH = "$env:windir\system32;$env:windir"
    $env:NODE_PATH = $null
    $env:NODE_OPTIONS = '--require=must-not-load-external-modules.js'
    Test-SidecarLaunch
    $appCache = @(Get-ChildItem -LiteralPath (Join-Path $env:LOCALAPPDATA 'Sidecar\app') -Directory)
    if ($appCache.Count -ne 1) { throw 'Expected one version of the application.' }
    $folder = $appCache[0].FullName
    $files = @(Get-Content -LiteralPath (Join-Path $root 'windows\files.txt'))
    $count = @(Get-ChildItem -LiteralPath $folder -File -Recurse -Force).Count
    if ($count -ne $files.Count + 2) { throw 'Unexpected packaged files.' }
    foreach ($file in $files) {
        $from = (Get-FileHash -LiteralPath (Join-Path $root $file) -Algorithm SHA256).Hash
        $to = (Get-FileHash -LiteralPath (Join-Path $folder $file) -Algorithm SHA256).Hash
        if ($from -ne $to) { throw "Distribution differs from source at $file." }
    }
    $runtime = Join-Path $folder 'node.exe'
    $digest = (Get-FileHash -LiteralPath $runtime -Algorithm SHA256).Hash
    if ($digest -ne '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e') {
        throw 'Packaged runtime differs from the pinned official binary.'
    }
    $created = (Get-Item -LiteralPath $runtime).LastWriteTimeUtc
    Test-SidecarLaunch
    if ((Get-Item -LiteralPath $runtime).LastWriteTimeUtc -ne $created) { throw 'Clean runtime was rewritten.' }
    # Damage only a disposable style sheet, then verify offline repair.
    $style = Join-Path $folder 'public\style.css'
    [IO.File]::WriteAllText($style, 'test')
    Test-SidecarLaunch
    $reference = (Get-FileHash -LiteralPath (Join-Path $root 'public\style.css')).Hash
    if ((Get-FileHash -LiteralPath $style).Hash -ne $reference) { throw 'Cache repair failed.' }
    if (Test-Path -LiteralPath $env:CLAUDE_CONFIG_DIR) { throw 'Self-test touched the Claude directory.' }
    Write-Host "Windows package passed. $count files, single EXE, first run, relaunch and cache repair."
} finally {
    foreach ($key in $vars) { [Environment]::SetEnvironmentVariable($key, $before[$key]) }
    $actual = (Resolve-Path -LiteralPath $work).Path
    if ($actual -eq [IO.Path]::GetFullPath((Join-Path $base $name)) -and $name -match '^Sidecar-check-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $actual -Recurse -Force
    }
}
