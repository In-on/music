# モデル・テクスチャ・光をすべて作り直す。
#   powershell -ExecutionPolicy Bypass -File blender\build.ps1            全部
#   powershell -ExecutionPolicy Bypass -File blender\build.ps1 -Only stage,piano   光は指定した物だけ
param([string[]]$Only = @(), [string]$Blender = '')
$ErrorActionPreference = 'Stop'
if (-not $Blender) {
  $Blender = Get-ChildItem 'C:\Program Files\Blender Foundation\*\blender.exe' | Sort-Object FullName | Select-Object -Last 1 -Expand FullName
}
if (-not $Blender) { throw 'Blenderが見つかりません。-Blender で blender.exe の場所を指定してください' }
function Invoke-Step($script, $rest) {
  & $Blender -b --python-exit-code 1 -P "$PSScriptRoot\$script" -- @rest
  if ($LASTEXITCODE) { throw "$script が失敗しました" }
}
if (-not $Only) { Invoke-Step 'textures.py' @() }
Invoke-Step 'build.py' @()
if ($Only) { Invoke-Step 'bake.py' ($Only -split ',') } else { Invoke-Step 'bake.py' @('env','stage','curtain','rails','lights','piano','plants','door','lobby','backstage','keys','seat','hall') }
