param(
  [string]$SourceDir = ""
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$targetDir = Join-Path $repoRoot "src-tauri\binaries"
New-Item -ItemType Directory -Force -Path $targetDir | Out-Null

function Resolve-ToolBinary {
  param(
    [string]$Name,
    [string]$ExplicitDir
  )

  if ($ExplicitDir) {
    $candidate = Join-Path $ExplicitDir "$Name.exe"
    if (Test-Path $candidate) {
      return (Resolve-Path $candidate).Path
    }
    throw "Binary '$Name.exe' not found in SourceDir '$ExplicitDir'."
  }

  # Refresh PATH from machine + user scopes
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
  $cmd = Get-Command "$Name.exe" -ErrorAction SilentlyContinue
  if ($cmd -and $cmd.Source -and (Test-Path $cmd.Source)) {
    return $cmd.Source
  }

  throw "Could not find '$Name.exe'. Install FFmpeg or pass -SourceDir <path-to-bin>."
}

$ffmpegSrc = Resolve-ToolBinary -Name "ffmpeg" -ExplicitDir $SourceDir
$ffprobeSrc = Resolve-ToolBinary -Name "ffprobe" -ExplicitDir $SourceDir

$ffmpegDst = Join-Path $targetDir "ffmpeg.exe"
$ffprobeDst = Join-Path $targetDir "ffprobe.exe"

Copy-Item -Path $ffmpegSrc -Destination $ffmpegDst -Force
Copy-Item -Path $ffprobeSrc -Destination $ffprobeDst -Force

$ffmpegHash = (Get-FileHash -Path $ffmpegDst -Algorithm SHA256).Hash.ToLower()
$ffprobeHash = (Get-FileHash -Path $ffprobeDst -Algorithm SHA256).Hash.ToLower()
$ffmpegVersionOut = & $ffmpegDst -version 2>&1 | Out-String

$infoLines = @(
  "ExtraiFrame Bundled FFmpeg / FFprobe Build Information"
  "======================================================"
  "Prepared UTC: $((Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'))"
  "FFmpeg Source Code: https://ffmpeg.org/ (https://git.ffmpeg.org/ffmpeg.git)"
  "Redistribution Notices: See THIRD_PARTY_LICENSES.md in the application root."
  ""
  "SHA-256 Checksums:"
  "  $ffmpegHash  ffmpeg.exe"
  "  $ffprobeHash  ffprobe.exe"
  ""
  "ffmpeg -version output:"
  $ffmpegVersionOut.Trim()
)

$infoPath = Join-Path $targetDir "FFMPEG_BUILD_INFO.txt"
$infoLines -join "`r`n" | Set-Content -Path $infoPath -Encoding UTF8

Write-Host "Staged standalone Windows media binaries successfully:"
Write-Host "  ffmpeg.exe  ($ffmpegHash)"
Write-Host "  ffprobe.exe ($ffprobeHash)"
Write-Host "  Metadata:   $infoPath"
