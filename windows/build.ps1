# Build one x64 Windows application. No npm install or installed Node is used.
[CmdletBinding()]
param(
    [string]$NodeArchive,
    [string]$OutputDirectory
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -Raw -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Expected a numeric Sidecar version.' }
if (!$OutputDirectory) { $OutputDirectory = Join-Path $root 'dist' }
$dest = [IO.Directory]::CreateDirectory($OutputDirectory).FullName
$work = [IO.Directory]::CreateDirectory((Join-Path $dest 'build')).FullName
$utf8 = [Text.UTF8Encoding]::new($false)

# This is the upstream OpenJS Foundation build. Verify the whole official ZIP,
# then include just its original signed runtime and license, without npm.
$runtime = 'v24.24.0'
$platform = "node-$runtime-win-x64"
$expectedArchive = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
if (!$NodeArchive) {
    $NodeArchive = Join-Path $work "$platform.zip"
    if (!(Test-Path -LiteralPath $NodeArchive -PathType Leaf)) {
        Write-Host "Getting $platform from nodejs.org"
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/$runtime/$platform.zip" -OutFile $NodeArchive
    }
}
$archivePath = (Resolve-Path -LiteralPath $NodeArchive).Path
if ((Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash -ne $expectedArchive) {
    throw 'The Node archive does not match the pinned SHA-256 checksum.'
}

$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$dotnet = (Get-Command dotnet.exe -ErrorAction Stop).Source
$sdk = & $dotnet --list-sdks | Where-Object { $_ -match '^(?:[89]|\d{2,})\.' } | Select-Object -Last 1
if (!$sdk -or $sdk -notmatch '^(\S+) \[(.+)\]$') { throw 'Building requires the .NET SDK 8 or newer.' }
$compiler = Join-Path $Matches[2] ($Matches[1] + '\Roslyn\bincore\csc.dll')
$manifestPath = Join-Path $work 'hashes.txt'
$payloadPath = Join-Path $work 'Sidecar.zip'
$buildInfo = Join-Path $work 'Version.cs'
$exe = Join-Path $dest 'Sidecar.exe'
$lines = [System.Collections.Generic.List[string]]::new()
$timestamp = [DateTimeOffset]::new(2026, 1, 1, 0, 0, 0, [TimeSpan]::Zero)

function Add-SidecarFile([string]$Name, [IO.Stream]$Stream) {
    try {
        $digest = (Get-FileHash -InputStream $Stream -Algorithm SHA256).Hash
        $Stream.Position = 0
        $lines.Add($digest + [char]9 + $Name)
        $entry = $outputZip.CreateEntry($Name, [IO.Compression.CompressionLevel]::Optimal)
        $entry.LastWriteTime = $timestamp
        $target = $entry.Open()
        try { $Stream.CopyTo($target) } finally { $target.Dispose() }
    } finally { $Stream.Dispose() }
}

Write-Host "Packaging Sidecar $version for Windows x64"
$zipStream = [IO.File]::Create($payloadPath)
try {
    $outputZip = [IO.Compression.ZipArchive]::new($zipStream, [IO.Compression.ZipArchiveMode]::Create)
    try {
        $sourceZip = [IO.Compression.ZipFile]::OpenRead($archivePath)
        try {
            foreach ($item in @('node.exe', 'LICENSE')) {
                $runtimeEntry = $sourceZip.GetEntry("$platform/$item")
                $runtimeStream = $runtimeEntry.Open()
                $memory = [IO.MemoryStream]::new([int]$runtimeEntry.Length)
                try { $runtimeStream.CopyTo($memory) } finally { $runtimeStream.Dispose() }
                $memory.Position = 0
                $targetName = if ($item -eq 'LICENSE') { 'NODE-LICENSE.txt' } else { 'node.exe' }
                Add-SidecarFile $targetName $memory
            }
        } finally { $sourceZip.Dispose() }
        # The allowlist is checked into source control. Local extras, logs and tests
        # cannot appear in the executable just because they exist in the checkout.
        foreach ($name in (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'files.txt'))) {
            if ($name -notmatch '^[a-zA-Z0-9_.-]+(/[a-zA-Z0-9_.-]+)*$' -or $name.Contains('..')) {
                throw "Unexpected package path $name"
            }
            $file = Get-Item -LiteralPath (Join-Path $root $name)
            if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Unexpected link $name" }
            Add-SidecarFile $name ([IO.File]::OpenRead($file.FullName))
        }
    } finally { $outputZip.Dispose() }
} finally { $zipStream.Dispose() }

[IO.File]::WriteAllLines($manifestPath, $lines, $utf8)
$metadata = @(
    'using System.Reflection;'
    ('[assembly: AssemblyVersion("' + $version + '.0")]')
    ('[assembly: AssemblyFileVersion("' + $version + '.0")]')
    ('[assembly: AssemblyInformationalVersion("' + $version + '")]')
)
[IO.File]::WriteAllLines($buildInfo, [string[]]$metadata, $utf8)

# Roslyn builds a deterministic .NET Framework GUI executable. The SDK is
# needed only here. The packaged app uses the framework included in Windows.
$references = @('mscorlib', 'System', 'System.Core', 'System.Drawing', 'System.IO.Compression', 'System.Windows.Forms')
$compilerArgs = @(
    '/noconfig', '/nostdlib+', '/nologo', '/deterministic+', '/warnaserror+', '/optimize+',
    '/target:winexe', '/platform:x64', '/langversion:7.3', '/utf8output',
    "/out:$exe", "/win32icon:$root\sidecar.ico", "/win32manifest:$PSScriptRoot\Sidecar.manifest",
    "/resource:$manifestPath,Sidecar.files", "/resource:$payloadPath,Sidecar.zip"
)
foreach ($name in $references) { $compilerArgs += "/reference:$framework\$name.dll" }
$compilerArgs += @("$PSScriptRoot\Package.cs", "$PSScriptRoot\Sidecar.cs", $buildInfo)
& $dotnet $compiler @compilerArgs
if ($LASTEXITCODE -ne 0) { throw 'C# compilation failed.' }

$sha = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText("$exe.sha256", $sha + '  Sidecar.exe' + [char]10, $utf8)
Write-Host "$exe  ($($lines.Count) files)"
Write-Host "SHA-256  $sha"
