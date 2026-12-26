$ErrorActionPreference = 'Stop'

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$TargetBat = Join-Path $ProjectRoot 'Start-CalcCraft.bat'
$IconFile = Join-Path $ProjectRoot 'assets\calccraft.ico'

if (-not (Test-Path $TargetBat)) {
  Write-Error "Target launcher not found: $TargetBat"
  exit 1
}

$WshShell = New-Object -ComObject WScript.Shell

$DesktopDir = [Environment]::GetFolderPath('Desktop')
$StartMenuPrograms = [Environment]::GetFolderPath('Programs')

$ShortcutTargets = @(
  (Join-Path $DesktopDir 'CalcCraft.lnk'),
  (Join-Path $StartMenuPrograms 'CalcCraft.lnk')
)

foreach ($lnkPath in $ShortcutTargets) {
  $sc = $WshShell.CreateShortcut($lnkPath)
  $sc.TargetPath = $TargetBat
  $sc.WorkingDirectory = $ProjectRoot
  $sc.Description = 'Launch CalcCraft (PC + Phone LAN QR Code)'
  if (Test-Path $IconFile) {
    $sc.IconLocation = "$IconFile,0"
  }
  $sc.Save()
  Write-Host "[OK] Created shortcut: $lnkPath"
}

# Notify Windows Explorer to refresh desktop icon cache immediately
try {
  Add-Type -Namespace Win32 -Name NativeMethods -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("shell32.dll")]
public static extern void SHChangeNotify(uint wEventId, uint uFlags, System.IntPtr dwItem1, System.IntPtr dwItem2);
'@
  [Win32.NativeMethods]::SHChangeNotify(0x08000000, 0x0000, [System.IntPtr]::Zero, [System.IntPtr]::Zero)
} catch {
  # Ignore if already loaded or restricted
}

Write-Host ''
Write-Host 'Done! You can now launch CalcCraft from your Desktop icon OR by pressing the Win key and typing "CalcCraft".'
