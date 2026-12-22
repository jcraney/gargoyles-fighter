# Rig and animate fighters with Blender. Usage (from the project folder):
#   .\scripts\rig_all.ps1                 # every model in assets\models
#   .\scripts\rig_all.ps1 brooklyn fox    # just these
# Add -Review to also write pose sheets' source frames into scripts\review\frames.
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Ids, [switch]$Review)
$blender = "$env:LOCALAPPDATA\Programs\Blender\blender-5.3.0-windows-x64\blender.exe"
$root = Split-Path $PSScriptRoot -Parent
if (-not $Ids) { $Ids = Get-ChildItem "$root\assets\models\*.glb" | ForEach-Object { $_.BaseName } }
foreach ($id in $Ids) {
  $a = @('-b', '--python', "$root\scripts\blender_rig_and_animate.py", '--', '--in', "$root\assets\models\$id.glb",
         '--out', "$root\assets\models\rigged\$id.glb", '--id', $id, '--config', "$root\scripts\rig_config.json")
  if ($Review) { $a += @('--debug', "$root\scripts\review\frames") }
  & $blender @a | Select-String '^\[rig\]'
}
