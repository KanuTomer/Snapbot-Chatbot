[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateScript({ Test-Path -LiteralPath $_ -PathType Leaf })]
    [string]$ArchivePath,

    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[A-Fa-f0-9]{64}$')]
    [string]$ExpectedSha256,

    [ValidateRange(1, 1099511627776)]
    [long]$MaxExtractedBytes = 2147483648,

    [ValidateRange(1, 1000000)]
    [int]$MaxEntries = 100000
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$scriptDirectory = Split-Path -Parent $MyInvocation.MyCommand.Path
$repositoryRoot = [System.IO.Path]::GetFullPath((Join-Path $scriptDirectory '..'))
$benchmarkRoot = [System.IO.Path]::GetFullPath((Join-Path $repositoryRoot '.benchmark'))
$destination = [System.IO.Path]::GetFullPath((Join-Path $benchmarkRoot 'legacy-control'))
$archive = Get-Item -LiteralPath $ArchivePath

$repositoryPrefix = $repositoryRoot.TrimEnd(
    [System.IO.Path]::DirectorySeparatorChar,
    [System.IO.Path]::AltDirectorySeparatorChar
) + [System.IO.Path]::DirectorySeparatorChar

if (-not $destination.StartsWith($repositoryPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'Resolved benchmark destination is outside the SnapBot repository.'
}

if ($archive.Extension -ne '.zip') {
    throw 'The legacy archive must be a .zip file.'
}

$expected = $ExpectedSha256.ToLowerInvariant()
$beforeLength = $archive.Length
$beforeWriteTime = $archive.LastWriteTimeUtc
$beforeHash = (Get-FileHash -LiteralPath $archive.FullName -Algorithm SHA256).Hash.ToLowerInvariant()

if ($beforeHash -ne $expected) {
    throw "Archive SHA-256 mismatch. Expected $expected but received $beforeHash. Nothing was extracted."
}

if (Test-Path -LiteralPath $destination) {
    throw "Destination already exists: $destination. It was not overwritten or removed."
}

# Inspect every entry before writing anything. This blocks path traversal,
# alternate data streams, symbolic links, duplicate targets, and oversized ZIPs.
$destinationPrefix = $destination.TrimEnd(
    [System.IO.Path]::DirectorySeparatorChar,
    [System.IO.Path]::AltDirectorySeparatorChar
) + [System.IO.Path]::DirectorySeparatorChar
$seenTargets = [System.Collections.Generic.HashSet[string]]::new(
    [System.StringComparer]::OrdinalIgnoreCase
)
$expandedBytes = [long]0
$entryCount = 0
$zip = [System.IO.Compression.ZipFile]::OpenRead($archive.FullName)
try {
    foreach ($entry in $zip.Entries) {
        $entryCount += 1
        if ($entryCount -gt $MaxEntries) {
            throw "Archive exceeds the safe entry limit of $MaxEntries."
        }
        $expandedBytes += [long]$entry.Length
        if ($expandedBytes -gt $MaxExtractedBytes) {
            throw "Archive exceeds the safe expanded-size limit of $MaxExtractedBytes bytes."
        }
        if ([System.IO.Path]::IsPathRooted($entry.FullName) -or $entry.FullName.Contains(':')) {
            throw "Unsafe rooted or alternate-stream ZIP entry: $($entry.FullName)"
        }
        $entryTarget = [System.IO.Path]::GetFullPath((Join-Path $destination $entry.FullName))
        if (
            $entryTarget -ne $destination -and
            -not $entryTarget.StartsWith($destinationPrefix, [System.StringComparison]::OrdinalIgnoreCase)
        ) {
            throw "ZIP entry escapes the benchmark destination: $($entry.FullName)"
        }
        if (-not $seenTargets.Add($entryTarget)) {
            throw "Archive contains a duplicate normalized path: $($entry.FullName)"
        }
        $unixFileType = ($entry.ExternalAttributes -shr 16) -band 0xF000
        if ($unixFileType -eq 0xA000) {
            throw "Symbolic-link ZIP entries are not allowed: $($entry.FullName)"
        }
    }
}
finally {
    $zip.Dispose()
}

New-Item -ItemType Directory -Path $benchmarkRoot -Force | Out-Null
Expand-Archive -LiteralPath $archive.FullName -DestinationPath $destination

$archive.Refresh()
$afterHash = (Get-FileHash -LiteralPath $archive.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
if (
    $afterHash -ne $beforeHash -or
    $archive.Length -ne $beforeLength -or
    $archive.LastWriteTimeUtc -ne $beforeWriteTime
) {
    throw 'The source archive metadata or hash changed during extraction. Stop and inspect the archive.'
}

$packageRoots = @(
    Get-ChildItem -LiteralPath $destination -Recurse -File -Filter 'package.json' |
        Where-Object { $_.FullName -notmatch '[\\/]node_modules[\\/]' } |
        ForEach-Object { $_.DirectoryName }
)

if ($packageRoots.Count -eq 0) {
    throw "Extraction completed, but no package.json was found under $destination. The archive was not modified."
}

[pscustomobject]@{
    ArchivePath = $archive.FullName
    ArchiveSha256 = $afterHash
    ArchiveUnchanged = $true
    ExtractedTo = $destination
    EntryCount = $entryCount
    ExpandedBytes = $expandedBytes
    CandidateProjectRoots = $packageRoots
} | Format-List
