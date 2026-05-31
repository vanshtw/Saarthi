# Loads the MSVC x64 build environment into the current PowerShell session.
# Source it with: . .\tools\enter-msvc.ps1
# After sourcing, link.exe, cl.exe, cargo are all available for native builds.

$ErrorActionPreference = "Stop"

$vcvars = "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
if (-not (Test-Path $vcvars)) {
    $vcvars = "C:\Program Files\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
}
if (-not (Test-Path $vcvars)) {
    Write-Error "vcvars64.bat not found. Install VS Build Tools with the C++ workload."
    return
}

# Capture vcvars output and apply to current process env
$envText = cmd /c "`"$vcvars`" >NUL && set"
foreach ($line in $envText) {
    if ($line -match '^([^=]+)=(.*)$') {
        $name = $Matches[1]
        $value = $Matches[2]
        Set-Item -Path "env:$name" -Value $value
    }
}

# Ensure cargo is on PATH
if (Test-Path "$env:USERPROFILE\.cargo\bin\cargo.exe") {
    $env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
}

Write-Host "MSVC environment loaded:"
$cl = (Get-Command cl.exe -ErrorAction SilentlyContinue).Source
$link = (Get-Command link.exe -ErrorAction SilentlyContinue).Source
$cargo = (Get-Command cargo -ErrorAction SilentlyContinue).Source
Write-Host "  cl.exe    : $cl"
Write-Host "  link.exe  : $link"
Write-Host "  cargo     : $cargo"
