# Generates placeholder Saarthi icons (PNG + ICO) for Tauri.
# A saffron disc on the Kurukshetra dark background, bold "S" in conch-ivory.
# Replace these with the real chariot illustration once a designer touches them.

Add-Type -AssemblyName System.Drawing

$ErrorActionPreference = "Stop"

$proj = Split-Path -Parent $PSScriptRoot
$iconsDir = Join-Path $proj "src-tauri\icons"
New-Item -ItemType Directory -Path $iconsDir -Force | Out-Null

$colorBg = [System.Drawing.Color]::FromArgb(13, 12, 21)        # kurukshetra-deep
$colorSaffron = [System.Drawing.Color]::FromArgb(255, 107, 26) # saffron
$colorText = [System.Drawing.Color]::FromArgb(247, 244, 236)   # conch
$colorGoldHalo = [System.Drawing.Color]::FromArgb(70, 244, 196, 48) # yashoda-gold (translucent)

function New-IconPng {
    param([int]$size, [string]$path)

    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

    # Background
    $bgBrush = New-Object System.Drawing.SolidBrush $colorBg
    $g.FillRectangle($bgBrush, 0, 0, $size, $size)

    # Soft saffron glow
    $glowInset = [int]($size * 0.04)
    $glowSize = $size - 2 * $glowInset
    $glowBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(40, 255, 107, 26))
    $g.FillEllipse($glowBrush, $glowInset, $glowInset, $glowSize, $glowSize)

    # Saffron disc
    $inset = [int]($size * 0.13)
    $sq = $size - 2 * $inset
    $saffronBrush = New-Object System.Drawing.SolidBrush $colorSaffron
    $g.FillEllipse($saffronBrush, $inset, $inset, $sq, $sq)

    # Gold halo ring (subtle)
    if ($size -ge 64) {
        $haloPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(120, 244, 196, 48)), ([single]($size * 0.012))
        $g.DrawEllipse($haloPen, $inset, $inset, $sq, $sq)
        $haloPen.Dispose()
    }

    # Letter S — bold, centered
    $fontSize = [single]($size * 0.55)
    $font = $null
    foreach ($name in @("Inter Black", "Inter ExtraBold", "Arial Black", "Segoe UI Black", "Arial")) {
        try {
            $font = New-Object System.Drawing.Font ($name, $fontSize, [System.Drawing.FontStyle]::Bold)
            break
        } catch {}
    }
    if ($null -eq $font) { $font = New-Object System.Drawing.Font ("Arial", $fontSize, [System.Drawing.FontStyle]::Bold) }

    $textBrush = New-Object System.Drawing.SolidBrush $colorText
    $format = New-Object System.Drawing.StringFormat
    $format.Alignment = [System.Drawing.StringAlignment]::Center
    $format.LineAlignment = [System.Drawing.StringAlignment]::Center
    $rect = New-Object System.Drawing.RectangleF (0, [single]($size * 0.02), [single]$size, [single]$size)
    $g.DrawString("S", $font, $textBrush, $rect, $format)

    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)

    $g.Dispose()
    $bmp.Dispose()
}

# Generate all the PNG sizes Tauri wants
$sizes = @(
    @{ Size = 32;  File = "32x32.png" },
    @{ Size = 128; File = "128x128.png" },
    @{ Size = 256; File = "128x128@2x.png" },
    @{ Size = 512; File = "icon.png" }
)

foreach ($s in $sizes) {
    $outPath = Join-Path $iconsDir $s.File
    New-IconPng -size $s.Size -path $outPath
    Write-Host "  generated $($s.File)  ($($s.Size)x$($s.Size))"
}

# Build a Windows .ico from the 256px PNG.
# Simple PNG-in-ICO container (Windows Vista+ supports this).
$pngPath = Join-Path $iconsDir "128x128@2x.png"   # 256px
$icoPath = Join-Path $iconsDir "icon.ico"

$pngBytes = [System.IO.File]::ReadAllBytes($pngPath)
$pngSize = $pngBytes.Length

$ms = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter $ms

# ICONDIR (6 bytes)
$bw.Write([uint16]0)        # reserved
$bw.Write([uint16]1)        # type = icon
$bw.Write([uint16]1)        # count = 1

# ICONDIRENTRY (16 bytes)
$bw.Write([byte]0)          # width 0 = 256
$bw.Write([byte]0)          # height 0 = 256
$bw.Write([byte]0)          # color count
$bw.Write([byte]0)          # reserved
$bw.Write([uint16]1)        # planes
$bw.Write([uint16]32)       # bitcount
$bw.Write([uint32]$pngSize) # data size
$bw.Write([uint32]22)       # offset (6 + 16)

# PNG payload
$bw.Write($pngBytes)
$bw.Flush()

[System.IO.File]::WriteAllBytes($icoPath, $ms.ToArray())
$bw.Dispose()
$ms.Dispose()

Write-Host "  generated icon.ico  (PNG-in-ICO, 256px)"
Write-Host "done."
