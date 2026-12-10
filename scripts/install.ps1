<#
.SYNOPSIS
Installs PDD Kit on Windows, or updates it.

.DESCRIPTION
Downloads the release for this machine, with its native module built in, checks it against the release's SHA-256 sums,
installs it in ~\.pdd-kit\app,
installs the pdd-kit command in %LOCALAPPDATA%\pdd-kit\bin and puts that folder on your PATH, then runs pdd-kit setup,
which sets up PDD Kit for each coding agent on this machine. Run from a checkout, it installs that checkout in place.

  irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1 | iex
  & ([scriptblock]::Create((irm https://raw.githubusercontent.com/githubnext/pdd-kit/main/scripts/install.ps1))) -Minimal

To remove PDD Kit, run: pdd-kit uninstall

It installs the latest stable release, or the newest prerelease while there is no stable release.

.PARAMETER Version
Installs this release, such as v0.2.0, instead of the latest.

.PARAMETER Prerelease
Installs the newest release, even when it is a prerelease.

.PARAMETER Minimal
Installs only PDD Kit and the pdd-kit command, and sets up no agent.

.PARAMETER Agents
Sets up only these agents, comma-separated (pdd-kit setup --help lists them).

.PARAMETER DryRun
Prints what the installer would change, and changes nothing.
#>
[CmdletBinding()]
param(
  [string] $Version = '',
  [switch] $Prerelease,
  [switch] $Minimal,
  [string[]] $Agents = @(),
  [switch] $DryRun
)

Set-StrictMode -Version 3
$ErrorActionPreference = 'Stop'

# Windows PowerShell can't load its own commands from PowerShell 7's module folders, which are on PSModulePath in
# anything a pwsh session starts, such as cmd running install.cmd. Under Windows PowerShell the installer leaves those
# folders out, for itself and the programs it starts.
if ($PSVersionTable.PSEdition -ne 'Core' -and $env:PSModulePath) {
  $env:PSModulePath = (@($env:PSModulePath -split ';' | Where-Object { $_ -and $_ -notmatch '\\PowerShell\\(7[^\\]*\\)?Modules\\?$' }) -join ';')
}

$Repo = 'githubnext/pdd-kit'
# The platforms each release has a build for, in its file names.
$Platforms = 'darwin-x64, darwin-arm64, linux-x64, linux-arm64, linux-x64-musl, linux-arm64-musl, win32-x64 and win32-arm64'
$ContributingUrl = "https://github.com/$Repo/blob/main/CONTRIBUTING.md"
$PackageName = '@githubnext/pdd-kit'
$NodeMin = [version]'24.20.0'
$BinDir = Join-Path $env:LOCALAPPDATA 'pdd-kit\bin'
$CommandPath = Join-Path $BinDir 'pdd-kit.cmd'
$CommandMark = "@REM Installed by PDD Kit's installer."
$ScriptPath = Join-Path $BinDir 'pdd-kit.mjs'
$ScriptMark = "// Installed by PDD Kit's installer."
# Marks that this installer put $BinDir on the user's PATH, so pdd-kit uninstall takes off only what it put there.
$PathMark = Join-Path $env:LOCALAPPDATA 'pdd-kit\added-to-path'
$ManagedApp = Join-Path $HOME '.pdd-kit\app'
# The record of what this installer put in its copy of PDD Kit, a release it unpacked or a clone: it marks the copy as
# the installer's, and the installer's next update and pdd-kit uninstall remove only the files it lists.
$ReleaseMark = '.pdd-kit-installer'
# The mark of a clone that an earlier installer made, which this one replaces with a release.
$CloneMark = '.git\pdd-kit-installer'

# Stops the installer. Run as a file it exits with $Code; run with iex or as a script block, it returns to the person's
# session instead of closing it.
class InstallStop : System.Exception {
  [int] $Code
  InstallStop([string] $message, [int] $code) : base($message) { $this.Code = $code }
}
function Fail([string] $Text, [int] $Code = 1) { throw [InstallStop]::new($Text, $Code) }

function Say([string] $Text) { Write-Host $Text }
function Warn([string] $Text) { Write-Warning $Text }

$AgentList = (@($Agents | ForEach-Object { $_ -split ',' } | Where-Object { $_ -ne '' }) -join ',')
if ($Version -and -not $Version.StartsWith('v')) { $Version = "v$Version" }

# A release tag, such as v0.2.0 or v0.3.0-rc.1: nothing else is ever put in a file name or a URL.
$ReleaseTag = '^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$'

# Every program the installer runs comes from a fully qualified PATH folder: a relative entry resolves inside whatever
# folder the installer runs in. This changes this run's PATH only.
$env:Path = (@($env:Path -split ';' | Where-Object { $_ -match '^([A-Za-z]:\\|\\\\)' }) -join ';')

# The first $Name in a fully qualified PATH folder, with each of PATHEXT's extensions when $Name has none: never one
# that a relative PATH entry finds in the current folder.
function Find-AbsoluteCommand([string] $Name) {
  $names = if ([IO.Path]::GetExtension($Name)) { @($Name) } else { @(($env:PATHEXT -split ';') | Where-Object { $_ } | ForEach-Object { "$Name$_" }) }
  foreach ($folder in ($env:Path -split ';')) {
    if ($folder -notmatch '^([A-Za-z]:\\|\\\\)') { continue }
    foreach ($candidate in $names) {
      $file = Join-Path $folder $candidate
      if (Test-Path -LiteralPath $file -PathType Leaf) { return $file }
    }
  }
  return $null
}

# The node.exe and the gh the installer runs, which Assert-Node and Test-GhSignedIn find, why ast_grep is unavailable
# when a checkout's native module didn't build, and the warning that Get-Release couldn't check a release file's build
# provenance. The functions change this one table, never a variable of their own: run as a script block (& ([scriptblock]::Create(...))), a function's $script:
# scope is the caller's, not the installer's.
$Programs = @{ Node = $null; Gh = $null; AstGrepMissing = $null; ProvenanceUnchecked = $null }

function Assert-Node {
  $Programs.Node = Find-AbsoluteCommand 'node.exe'
  if (-not $Programs.Node) { Fail "PDD Kit needs Node.js $NodeMin or later, and no node.exe is in an absolute PATH folder. Install it from https://nodejs.org, then run this again." }
  $found = (& $Programs.Node -p 'process.versions.node' | Out-String).Trim()
  if ($LASTEXITCODE -ne 0) { Fail "$($Programs.Node) didn't run: it printed $found." }
  if ([version]$found -lt $NodeMin) { Fail "PDD Kit needs Node.js $NodeMin or later, but $($Programs.Node) is $found. Install a newer Node.js, then run this again." }
  if (-not (Find-AbsoluteCommand 'npm')) { Fail "npm is not on PATH. It comes with Node.js; put Node.js's folder on PATH, then run this again." }
}

# Whether gh is signed in; it sets $Programs.Gh, the gh this installer signs in with: a signed-in gh looks up and
# downloads releases with that sign-in. gh auth token looks the sign-in up where gh keeps it and asks GitHub nothing, so
# a moment's trouble reaching GitHub never sends the installer down the path without it, where a private repository's
# releases can't be found. A gh before 2.17 has no gh auth token, so gh auth status, which asks GitHub, decides for it.
function Test-GhSignedIn {
  $ErrorActionPreference = 'Continue'
  $Programs.Gh = Find-AbsoluteCommand 'gh'
  if (-not $Programs.Gh) { return $false }
  $null | & $Programs.Gh auth token --hostname github.com *> $null
  if ($LASTEXITCODE -eq 0) { return $true }
  $null | & $Programs.Gh auth status --hostname github.com *> $null
  return $LASTEXITCODE -eq 0
}

# The checkout this script belongs to, when it runs from one.
function Get-CheckoutRoot {
  if (-not $PSScriptRoot) { return $null }
  $root = Split-Path -Parent $PSScriptRoot
  $package = Join-Path $root 'package.json'
  if ((Test-Path -LiteralPath $package) -and ((Get-Content -Raw -LiteralPath $package) -match "`"name`": `"$([regex]::Escape($PackageName))`"")) {
    return $root
  }
  return $null
}

# Whether $ManagedApp is the copy of PDD Kit this installer made: a folder, never a link or junction to one, that holds
# its record or the mark of a clone an earlier installer made.
function Test-OwnApp {
  $item = Get-Item -Force -LiteralPath $ManagedApp -ErrorAction SilentlyContinue
  if (-not $item -or -not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { return $false }
  return (Test-Path -LiteralPath (Join-Path $ManagedApp $ReleaseMark)) -or (Test-Path -LiteralPath (Join-Path $ManagedApp $CloneMark))
}

# Stops unless the folder that holds the installer's copy, ~\.pdd-kit, is a folder or not there yet: never a link or
# junction to a folder somewhere else, where the installer would replace and remove files it can't call its own.
function Assert-DataDir {
  $item = Get-Item -Force -LiteralPath (Split-Path -Parent $ManagedApp) -ErrorAction SilentlyContinue
  if ($item -and (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint))) {
    Fail "$($item.FullName) is a link, or not a folder, so the installer won't put PDD Kit in it. Make it a folder, or move it away, then run this again."
  }
}

# Removes a folder this run made for its own use, when it is still there. Failing to only warns: the folder is in the way
# of nothing, and the installer's own outcome, or the error that stopped it, is what the person needs to see.
function Remove-Staging([string] $Folder) {
  if (-not (Test-Path -LiteralPath $Folder)) { return }
  try {
    Remove-Item -LiteralPath $Folder -Recurse -Force -ErrorAction Stop
  } catch {
    Warn "Could not remove $Folder, a folder this run made: $($_.Exception.Message)"
  }
}

# A new folder next to the installed copy that only this run uses. Creating it fails when a folder of that name is
# there already, so the installer never takes, or later removes, a folder it didn't make.
function New-Staging {
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $ManagedApp) -ErrorAction Stop | Out-Null
  try {
    return (New-Item -ItemType Directory -Path "$ManagedApp.new-$([guid]::NewGuid().ToString('N'))" -ErrorAction Stop).FullName
  } catch {
    Fail "Could not make a folder next to ${ManagedApp}: $($_.Exception.Message)"
  }
}

# The processor of the node.exe that runs PDD Kit, as Node names it: x64, arm64 or another. The native module a release
# carries loads into that node.exe, so it, not the environment, picks the build: Windows on ARM64 runs an x64 PowerShell
# emulated, and that PowerShell, and .NET within it, read the machine as x64.
function Get-NodeArch {
  $ErrorActionPreference = 'Continue'
  $arch = (($null | & $Programs.Node -p 'process.arch' 2>$null) | Out-String).Trim()
  # A probe that fails is never read as an answer, even if it printed one first.
  if ($LASTEXITCODE -ne 0) { Fail "Could not ask $($Programs.Node) which processor it runs on (node -p process.arch failed), so nothing was installed." }
  return $arch
}

# The name in release file names of the build for a node.exe on processor $Arch, or nothing when no release is built for
# it.
function Get-PlatformName([string] $Arch) {
  if ($Arch -eq 'x64') { return 'win32-x64' }
  if ($Arch -eq 'arm64') { return 'win32-arm64' }
  return $null
}

# Asks GitHub for the latest stable release, which it calls the latest: Found and the tag it names, which may be empty or
# no tag at all, on a 200 answer; not Found on a 404 answer, that there is none. Stops on any other answer, or none, so a
# failed lookup never passes for a missing stable release.
function Get-LatestStable([string] $Lookup) {
  $ErrorActionPreference = 'Continue'
  if (Test-GhSignedIn) {
    # --include puts the HTTP status line first, then the headers, a blank line, and what --jq prints of the body.
    $lines = @(($null | & $Programs.Gh api --include "repos/$Repo/releases/latest" --jq .tag_name 2>$null) | ForEach-Object { "$_".TrimEnd("`r") })
    $status = ''
    if ($lines.Count -gt 0 -and $lines[0] -match '^HTTP/\S+ (\d{3})') { $status = $Matches[1] }
    if ($status -eq '404') { return @{ Found = $false; Tag = '' } }
    if ($status -ne '200') { Fail $Lookup }
    $blank = [Array]::IndexOf($lines, '')
    $tag = if ($blank -ge 0 -and $blank + 1 -lt $lines.Count) { $lines[$blank + 1] } else { '' }
    return @{ Found = $true; Tag = $tag }
  }
  try {
    $response = Invoke-RestMethod -UseBasicParsing "https://api.github.com/repos/$Repo/releases/latest" -ErrorAction Stop
  } catch {
    $failure = $_.Exception
    $status = 0
    try { $status = [int]$failure.Response.StatusCode } catch { $status = 0 }
    if ($status -eq 404) { return @{ Found = $false; Tag = '' } }
    Fail $Lookup
  }
  $property = if ($null -ne $response) { $response.PSObject.Properties['tag_name'] } else { $null }
  return @{ Found = $true; Tag = $(if ($null -ne $property) { [string]$property.Value } else { '' }) }
}

# The newest release, prereleases included, as its tag and whether it is a prerelease; nothing when there is none. Stops
# when the releases can't be looked up.
function Get-NewestRelease([string] $Lookup) {
  $ErrorActionPreference = 'Continue'
  try {
    if (Test-GhSignedIn) {
      $output = ($null | & $Programs.Gh api "repos/$Repo/releases?per_page=100" 2>$null) | Out-String
      if ($LASTEXITCODE -ne 0) { Fail $Lookup }
      $releases = $output | ConvertFrom-Json -ErrorAction Stop
    } else {
      $releases = Invoke-RestMethod -UseBasicParsing "https://api.github.com/repos/$Repo/releases?per_page=100" -ErrorAction Stop
    }
    # The list is newest first. A draft is listed only to someone who can publish it, and is never installed.
    $published = @($releases | Where-Object { $null -ne $_ -and -not $_.draft })
    if ($published.Count -eq 0) { return $null }
    return @{ Tag = [string]$published[0].tag_name; Prerelease = ($published[0].prerelease -eq $true) }
  } catch [InstallStop] {
    throw
  } catch {
    Fail $Lookup
  }
}

# The release tag to install: the one -Version names; else the latest stable release, unless -Prerelease asks for the
# newest; else the newest release, a prerelease. Says so when it is a prerelease no -Version named.
function Get-ReleaseTag {
  $lookup = "Could not look up the releases of $Repo. If GitHub needs your sign-in for it, sign in with gh auth login, then run this again."
  $noTag = "The release of $Repo to install has no release tag, such as v0.2.0, so nothing was installed."
  if ($Version) { return $Version }
  if (-not $Prerelease) {
    $latest = Get-LatestStable $lookup
    if ($latest.Found) {
      if ($latest.Tag -cnotmatch $ReleaseTag) { Fail $noTag }
      return $latest.Tag
    }
  }
  $newest = Get-NewestRelease $lookup
  if (-not $newest) { Fail "$Repo has no release to install yet." }
  if ($newest.Tag -cnotmatch $ReleaseTag) { Fail $noTag }
  if ($newest.Prerelease) {
    if ($Prerelease) { Say "$($newest.Tag), the newest release of $Repo, is a prerelease." }
    else { Say "$Repo has no stable release yet, so this installs its newest prerelease, $($newest.Tag)." }
  }
  return $newest.Tag
}

# The installer hashes and unpacks files with .NET itself, not with Get-FileHash and Expand-Archive, which Windows
# PowerShell loads from modules, and whose Expand-Archive is slow. .NET's unpacking refuses an entry that would land
# outside the folder it unpacks into.
Add-Type -AssemblyName System.IO.Compression.FileSystem

# The SHA-256 of the file at $Path, in lowercase hex.
function Get-Sha256([string] $Path) {
  $stream = [IO.File]::OpenRead($Path)
  $sha = [Security.Cryptography.SHA256]::Create()
  try {
    return (($sha.ComputeHash($stream) | ForEach-Object { $_.ToString('x2') }) -join '')
  } finally {
    $sha.Dispose()
    $stream.Dispose()
  }
}

# The SHA-256 that the SHA256SUMS in $Into lists for the file $Name, or $null when it lists none.
function Get-ListedSum([string] $Name, [string] $Into) {
  $expected = $null
  foreach ($line in (Get-Content -LiteralPath (Join-Path $Into 'SHA256SUMS'))) {
    $parts = $line.Trim() -split '\s+', 2
    if ($parts.Count -eq 2 -and $parts[1].TrimStart('*') -eq $Name) { $expected = $parts[0].ToLower() }
  }
  return $expected
}

# Stops unless the file $Name in $Into has the SHA-256 that release $Tag's SHA256SUMS, in $Into, lists for it.
function Assert-Sum([string] $Tag, [string] $Name, [string] $Into) {
  $expected = Get-ListedSum $Name $Into
  if (-not $expected) { Fail "Release $Tag's SHA256SUMS lists no $Name." }
  $actual = Get-Sha256 (Join-Path $Into $Name)
  if ($expected -ne $actual) { Fail "$Name does not match its SHA-256 in release $Tag's SHA256SUMS. Nothing was installed." }
}

# Downloads release $Tag's SHA256SUMS and file $File into $Into, checks the file against its sum, and checks its build
# provenance with gh 2.52 or later, pinned to the release workflow run at this release's own tag, so another release's
# signed files never pass for this one: through GitHub's API when gh holds a
# sign-in for github.com, and otherwise with the attestation bundle the release ships, which gh checks without one. When
# it can't check, it says so, why, and how to check by hand. SHA256SUMS comes first: a release whose sums list no $File
# has no build for this machine, $Platform, and nothing more is downloaded.
function Get-Release([string] $Tag, [string] $File, [string] $Into, [string] $Platform) {
  $ErrorActionPreference = 'Continue'
  $signedIn = Test-GhSignedIn
  foreach ($name in @('SHA256SUMS', $File)) {
    if ($signedIn) {
      $null | & $Programs.Gh release download $Tag -R $Repo -p $name -D $Into --clobber | Out-Host
      if ($LASTEXITCODE -ne 0) { Fail "Could not download $name from release $Tag of $Repo." }
    } else {
      try {
        Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/$Repo/releases/download/$Tag/$name" -OutFile (Join-Path $Into $name) -ErrorAction Stop
      } catch {
        Fail "Could not download $name from release $Tag of $Repo. If GitHub needs your sign-in for it, sign in with gh auth login, then run this again."
      }
    }
    if ($name -eq 'SHA256SUMS' -and -not (Get-ListedSum $File $Into)) {
      Fail "Release $Tag has no build for this machine ($Platform), so nothing was installed. To build PDD Kit from source here, see $ContributingUrl."
    }
  }
  Assert-Sum $Tag $File $Into
  $bundle = "pdd-kit-$($Tag.TrimStart('v'))-provenance.sigstore.json"
  $identity = "https://github.com/$Repo/.github/workflows/release.yml@refs/tags/$Tag"
  $verify = @('attestation', 'verify', (Join-Path $Into $File), '-R', $Repo, '--cert-identity', $identity)
  $why = $null
  if (-not $Programs.Gh) {
    $why = "gh, the GitHub CLI, isn't on PATH"
  } else {
    $help = (($null | & $Programs.Gh attestation verify --help 2>$null) | Out-String)
    if ($help -notmatch '--cert-identity') {
      $why = "this gh can't check it (gh attestation verify --cert-identity needs gh 2.52 or later)"
    } else {
      # gh auth token looks the sign-in up where gh keeps it, and asks GitHub nothing: a sign-in that gh auth status
      # can't confirm now, as when GitHub can't be reached, still has the provenance checked, and a failed check
      # refuses the file.
      $null | & $Programs.Gh auth token --hostname github.com *> $null
      if ($LASTEXITCODE -eq 0) {
        $null | & $Programs.Gh @verify *> $null
        if ($LASTEXITCODE -ne 0) { Fail "$File has no build provenance from $Repo that gh can verify. Nothing was installed." }
        return
      }
      # Without a sign-in, gh can't ask GitHub's API for the attestation, but it checks the release's own bundle: its
      # signature, its certificate's identity, and that the file is one of its subjects. Only the bundle's root of trust
      # comes from elsewhere, from Sigstore's own update channel, never from the release. A release whose SHA256SUMS
      # lists a bundle has one, so a bundle that doesn't download is refused, never taken for a release that ships none.
      if (Get-ListedSum $bundle $Into) {
        try {
          Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/$Repo/releases/download/$Tag/$bundle" -OutFile (Join-Path $Into $bundle) -ErrorAction Stop
        } catch {
          Fail "Could not download $bundle, the attestation bundle that release $Tag's SHA256SUMS lists. Nothing was installed."
        }
        Assert-Sum $Tag $bundle $Into
        $null | & $Programs.Gh @verify --bundle (Join-Path $Into $bundle) *> $null
        if ($LASTEXITCODE -ne 0) { Fail "$File has no build provenance from $Repo that gh can verify with release $Tag's attestation bundle. Nothing was installed." }
        return
      }
      $why = "gh isn't signed in, and release $Tag has no attestation bundle"
    }
  }
  $Programs.ProvenanceUnchecked = "$File's build provenance wasn't checked, because $why; it was checked only against its SHA-256 in release $Tag's SHA256SUMS. To check its build provenance with gh 2.52 or later, signed in to github.com, run: `$env:GH_HOST = 'github.com'; gh release download $Tag -R $Repo -p $File; gh attestation verify $File -R $Repo --cert-identity $identity"
  Warn $Programs.ProvenanceUnchecked
}

# Runs installed-copy.ts of the PDD Kit in $From on the copy $Copy. `record` lists everything in a copy this installer
# has just filled as what it put there; `remove` takes only those files out of a copy it replaced, and names the rest.
function Invoke-InstalledCopy([string] $From, [string] $Action, [string] $Copy) {
  $ErrorActionPreference = 'Continue'
  $null | & $Programs.Node (Join-Path $From 'packages\setup\src\installed-copy.ts') $Action $Copy | Out-Host
  return ($LASTEXITCODE -eq 0) -and ($Action -ne 'record' -or (Get-Item -Force -LiteralPath (Join-Path $Copy $ReleaseMark) -ErrorAction SilentlyContinue).Length -gt 0)
}

# Moves the folder $New into place as the installer's copy of PDD Kit, readies it there with $Ready, and records it,
# replacing the copy it made before. npm links PDD Kit's own packages with junctions, which hold the full path of the
# folder they are made in, so a copy is readied only where it stays. The installed copy steps aside into a folder this
# run creates. When readying fails, the new copy, all of it this run's, goes, and the one it replaced comes back.
# Otherwise only the files the old copy's record lists leave it, so a file someone put there stays, in that folder, and
# the installer names it.
function Set-App([string] $New, [scriptblock] $Ready) {
  # Every step that moves or removes a copy stops the installer when it fails, whatever the caller's preference: no later
  # step may run on a copy that isn't where it should be.
  $ErrorActionPreference = 'Stop'
  Assert-DataDir
  if ((Test-Path -LiteralPath $ManagedApp) -and -not (Test-OwnApp)) { Fail "$ManagedApp exists and this installer did not create it. Move it away, then run this again." }
  # Marked as the installer's before anything moves, so a run that stops before the record is written finds the copy its
  # own.
  try {
    New-Item -ItemType File -Path (Join-Path $New $ReleaseMark) -ErrorAction Stop | Out-Null
  } catch {
    Fail "Could not mark the new PDD Kit in ${New}: $($_.Exception.Message)"
  }
  $aside = $null
  if (Test-Path -LiteralPath $ManagedApp) {
    try {
      $aside = (New-Item -ItemType Directory -Path "$ManagedApp.old-$([guid]::NewGuid().ToString('N'))" -ErrorAction Stop).FullName
      Move-Item -LiteralPath $ManagedApp -Destination (Join-Path $aside 'app') -ErrorAction Stop
    } catch {
      $why = $_.Exception.Message
      if ($aside -and -not (Get-ChildItem -Force -LiteralPath $aside)) { Remove-Staging $aside }
      Fail "Could not move the installed PDD Kit in $ManagedApp aside: $why Nothing was replaced."
    }
  }
  try {
    Move-Item -LiteralPath $New -Destination $ManagedApp -ErrorAction Stop
  } catch {
    $why = $_.Exception.Message
    if ($aside) {
      Move-Item -LiteralPath (Join-Path $aside 'app') -Destination $ManagedApp -ErrorAction Stop
      Remove-Item -LiteralPath $aside -Force -ErrorAction Stop
    }
    Fail "Could not move the new PDD Kit into ${ManagedApp}: $why Nothing was replaced."
  }
  try {
    & $Ready
    if (-not (Invoke-InstalledCopy $ManagedApp 'record' $ManagedApp)) { Fail "Could not record the files of the new PDD Kit in $ManagedApp." }
  } catch {
    $failure = $_
    try {
      Remove-Item -LiteralPath $ManagedApp -Recurse -Force -ErrorAction Stop
      if ($aside) {
        Move-Item -LiteralPath (Join-Path $aside 'app') -Destination $ManagedApp -ErrorAction Stop
        Remove-Item -LiteralPath $aside -Force -ErrorAction Stop
      }
    } catch {
      Fail "$($failure.Exception.Message) Putting the previous PDD Kit back failed too: $($_.Exception.Message) It is in $aside; move its app folder to $ManagedApp yourself."
    }
    Fail "$($failure.Exception.Message) PDD Kit is as it was before this run."
  }
  if ($aside) {
    if (-not (Invoke-InstalledCopy $ManagedApp 'remove' (Join-Path $aside 'app'))) { Warn "Could not remove the previous PDD Kit in $aside." }
    if (-not (Get-ChildItem -Force -LiteralPath $aside)) { Remove-Staging $aside }
  }
}

function Invoke-Npm([string] $Prefix, [string[]] $Arguments) {
  $ErrorActionPreference = 'Continue'
  $null | & (Find-AbsoluteCommand 'npm') --prefix $Prefix @Arguments | Out-Host
  return $LASTEXITCODE -eq 0
}

# Installs release $Tag: unpacks it next to the installed copy, puts it in place, installs its dependencies there and
# checks that its native module loads. A failure puts the installed copy back as it was.
function Install-Release([string] $Tag, [string] $Platform) {
  $file = "pdd-kit-$($Tag.TrimStart('v'))-$Platform.zip"
  Assert-DataDir
  Say "Installing PDD Kit $Tag ($Platform) in $ManagedApp"
  if ($DryRun) {
    Say "  would download $file and SHA256SUMS from release $Tag of $Repo, check the file's SHA-256, and unpack it"
    return
  }
  $staging = New-Staging
  try {
    Get-Release $Tag $file $staging $Platform
    try {
      [IO.Compression.ZipFile]::ExtractToDirectory((Join-Path $staging $file), $staging)
    } catch {
      Fail "Could not unpack ${file}: $($_.Exception.Message)"
    }
    $unpacked = Join-Path $staging 'pdd-kit'
    if (-not (Test-Path -LiteralPath (Join-Path $unpacked 'package.json'))) { Fail "$file holds no pdd-kit folder." }
    Set-App $unpacked {
      if (-not (Invoke-Npm $ManagedApp @('ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund', '--no-update-notifier', '--loglevel=error'))) {
        Fail "Installing PDD Kit's dependencies failed; the output above says why."
      }
      # The workspace goes by its name: npm reads a workspace path against the folder it runs in, which can be anywhere.
      # The release carries its native module, built for this platform; ensure only checks that it loads, and says why not.
      if (-not (Invoke-Npm $ManagedApp @('run', '--loglevel=error', 'ensure', '--workspace', '@githubnext/pdd-kit-natives'))) {
        Fail "PDD Kit $Tag wasn't installed: its native module for $Platform doesn't load on this machine, as the message above says."
      }
    }
  } finally {
    Remove-Staging $staging
  }
}

# Installs a checkout's dependencies, and builds its native module when nothing loadable is there.
function Build-Checkout([string] $Checkout) {
  if ($DryRun) {
    Say "  would install the dependencies in $Checkout, and build its native module if needed"
    return
  }
  $lock = Join-Path $Checkout 'package-lock.json'
  $marker = Join-Path $Checkout 'node_modules\.package-lock.json'
  if (-not (Test-Path -LiteralPath $marker) -or ((Get-Item -Force -LiteralPath $lock).LastWriteTimeUtc -gt (Get-Item -Force -LiteralPath $marker).LastWriteTimeUtc)) {
    Say "Installing dependencies in $Checkout"
    if (-not (Invoke-Npm $Checkout @('ci', '--no-audit', '--no-fund', '--no-update-notifier', '--loglevel=error'))) { Fail "Installing PDD Kit's dependencies failed; the output above says why." }
  }
  Say 'Checking the native module that ast_grep uses'
  if (-not (Invoke-Npm $Checkout @('run', '--loglevel=error', 'ensure', '--workspace', '@githubnext/pdd-kit-natives'))) {
    $Programs.AstGrepMissing = "ast_grep is unavailable: the native module in $Checkout didn't build. Building it needs Rust and the Visual Studio C++ build tools; $(Join-Path $Checkout 'CONTRIBUTING.md') says how to install them. Then run this again."
    Warn $Programs.AstGrepMissing
  }
}

# Whether $Path is the file this installer writes there, which holds $Mark.
function Test-OwnFile([string] $Path, [string] $Mark) {
  $item = Get-Item -LiteralPath $Path -Force -ErrorAction SilentlyContinue
  return $null -ne $item -and -not $item.LinkType -and -not $item.PSIsContainer -and
    (Get-Content -Raw -LiteralPath $Path).Contains($Mark)
}

function Write-OwnFile([string] $Path, [string] $Text) {
  $staged = Join-Path $BinDir ".pdd-kit-$([guid]::NewGuid().ToString('N')).tmp"
  [IO.File]::WriteAllText($staged, $Text, (New-Object Text.UTF8Encoding $false))
  Move-Item -LiteralPath $staged -Destination $Path -Force -ErrorAction Stop
}

# pdd-kit.cmd runs pdd-kit.mjs beside it, and pdd-kit.mjs runs the installed command. cmd reads a .cmd file in the
# console's code page, so PDD Kit's path, which can hold any character, goes in the UTF-8 .mjs file. pdd-kit.cmd takes
# node.exe only from an absolute PATH folder: a relative entry, or the folder pdd-kit starts in, could hold a node.exe
# from the project an agent works in.
function Install-Command([string] $App) {
  foreach ($own in @(@($CommandPath, $CommandMark), @($ScriptPath, $ScriptMark))) {
    if ((Test-Path -LiteralPath $own[0]) -and -not (Test-OwnFile $own[0] $own[1])) {
      Fail "$($own[0]) exists and this installer did not write it. Move it away, then run this again."
    }
  }
  Say "Installing the pdd-kit command in $CommandPath"
  if (-not $DryRun) {
    New-Item -ItemType Directory -Force -Path $BinDir -ErrorAction Stop | Out-Null
    $command = ConvertTo-Json -InputObject (Join-Path $App 'bin\pdd-kit.mjs') -Compress
    Write-OwnFile $ScriptPath "$ScriptMark`nimport { pathToFileURL } from `"node:url`";`nawait import(pathToFileURL($command).href);`n"
    Write-OwnFile $CommandPath (@(
        '@echo off',
        $CommandMark,
        'setlocal DisableDelayedExpansion',
        'set "PDD_KIT_NODE="',
        'for %%D in ("%PATH:;=" "%") do if not defined PDD_KIT_NODE if exist "%%~D\node.exe" if /i "%%~fD"=="%%~D" set "PDD_KIT_NODE=%%~D\node.exe"',
        'if not defined PDD_KIT_NODE (echo pdd-kit: no node.exe in an absolute PATH folder. Install Node.js, then try again. 1>&2& exit /b 1)',
        '"%PDD_KIT_NODE%" "%~dp0pdd-kit.mjs" %*',
        ''
      ) -join "`r`n")
  }
  Add-BinDirToPath
}

# The user's PATH as the registry holds it: with its %VARIABLES% unexpanded, and of the kind it is stored as.
function Get-UserPath {
  $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment')
  try {
    if ($null -eq $key -or $null -eq $key.GetValue('Path')) { return @{ Text = ''; Kind = [Microsoft.Win32.RegistryValueKind]::ExpandString } }
    return @{
      Text = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
      Kind = $key.GetValueKind('Path')
    }
  } finally {
    if ($null -ne $key) { $key.Close() }
  }
}

function Set-UserPath([string] $Text, [Microsoft.Win32.RegistryValueKind] $Kind) {
  $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
  try {
    if ($Text) { $key.SetValue('Path', $Text, $Kind) } else { $key.DeleteValue('Path', $false) }
  } finally {
    $key.Close()
  }
  # Setting a user variable tells running programs, such as Explorer, that the environment changed, so new terminals
  # get the new PATH. Writing the registry value alone would not.
  [Environment]::SetEnvironmentVariable('PDD_KIT_INSTALLER', '1', 'User')
  [Environment]::SetEnvironmentVariable('PDD_KIT_INSTALLER', $null, 'User')
}

function Test-BinDirEntry([string] $Entry) {
  return [Environment]::ExpandEnvironmentVariables($Entry).TrimEnd('\') -eq $BinDir.TrimEnd('\')
}

# Puts $BinDir first on the user's PATH, where agents and new terminals find pdd-kit.
function Add-BinDirToPath {
  $path = Get-UserPath
  if (@($path.Text -split ';' | Where-Object { Test-BinDirEntry $_ }).Count -gt 0) { return }
  Say "Adding $BinDir to your PATH"
  if ($DryRun) { return }
  Set-UserPath $(if ($path.Text) { "$BinDir;$($path.Text)" } else { $BinDir }) $path.Kind
  New-Item -ItemType File -Force -Path $PathMark -ErrorAction Stop | Out-Null
  $env:Path = "$BinDir;$env:Path"
}

function Install-PddKit {
  Assert-Node
  $checkout = Get-CheckoutRoot
  if ($checkout) {
    $app = $checkout
    Say "Installing PDD Kit from the checkout $checkout"
    Build-Checkout $checkout
  } else {
    $app = $ManagedApp
    $arch = Get-NodeArch
    $platform = Get-PlatformName $arch
    if (-not $platform) {
      Fail "No release of PDD Kit is built for this machine (Windows, with a node.exe for $arch), so nothing was installed. Releases are built for $Platforms. To build PDD Kit from source here, see $ContributingUrl."
    }
    Install-Release (Get-ReleaseTag) $platform
  }
  Install-Command $app

  $setupCode = 0
  if (-not $Minimal) {
    Say ''
    $setup = @('setup')
    if ($AgentList) { $setup += @('--agents', $AgentList) }
    if ($DryRun) { $setup += '--dry-run' }
    $command = Join-Path $app 'bin\pdd-kit.mjs'
    if ($DryRun -and -not (Test-Path -LiteralPath $command)) {
      Say "  would run: pdd-kit $($setup -join ' ')"
    } else {
      $null | & $Programs.Node $command @setup | Out-Host
      $setupCode = $LASTEXITCODE
    }
  }

  Say ''
  if ($DryRun) {
    Say 'Dry run: nothing changed.'
    return 0
  }
  Say "PDD Kit is installed in $app; the pdd-kit command is $CommandPath. Open a new terminal to use it."
  if ($Minimal) { Say 'To set up your coding agents, run: pdd-kit setup' }
  Say 'To remove PDD Kit, run: pdd-kit uninstall'
  # Said again last, where a person looks once the output stops.
  if ($Programs.AstGrepMissing) { Warn $Programs.AstGrepMissing }
  if ($Programs.ProvenanceUnchecked) { Warn $Programs.ProvenanceUnchecked }
  return $setupCode
}

$code = 0
$message = $null
# Every gh command this installer runs speaks to github.com, where $Repo is, whatever host GH_HOST or gh's own
# configuration names: the sign-in it checks, the release it downloads and the provenance it verifies are one host's.
# Run as a script block, the installer shares the person's session, so GH_HOST is put back as it was.
$ghHostBefore = $env:GH_HOST
try {
  $env:GH_HOST = 'github.com'
  if ($Minimal -and $AgentList) { Fail '-Minimal sets up no agent, so it takes no -Agents.' 2 }
  if ($Version -and $Version -cnotmatch $ReleaseTag) { Fail '-Version takes a release tag, such as v0.2.0.' 2 }
  if ($Version -and $Prerelease) { Fail '-Version names one release, so it takes no -Prerelease.' 2 }
  $code = Install-PddKit | Select-Object -Last 1
} catch [InstallStop] {
  $message = "error: $($_.Exception.Message)"
  $code = $_.Exception.Code
} finally {
  $env:GH_HOST = $ghHostBefore
}
# Run as a file, the installer prints why it stopped and exits with its code.
if ($PSCommandPath) {
  if ($message) { [Console]::Error.WriteLine($message) }
  exit $code
}
# Run with iex or as a script block, it leaves the person's session open: it never exits. A failure throws instead,
# which a prompt shows before its next prompt, and which a `powershell -Command` or `pwsh -Command` run turns into a
# non-zero exit code. $LASTEXITCODE holds the code either way.
$global:LASTEXITCODE = $code
if ($message) { throw $message }
if ($code -ne 0) { throw "error: pdd-kit setup exited with code $code; the output above says why." }
