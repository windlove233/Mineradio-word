param([Parameter(Mandatory=$true)][string]$PublicDir,[Parameter(Mandatory=$true)][string]$FFmpegPath)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$work=Join-Path $root ('.lab\installer-'+[guid]::NewGuid().ToString('N'))
$stage=Join-Path $work 'public'
$desktop=Join-Path $work 'desktop'
$installer=Join-Path $root 'install.ps1'
New-Item -ItemType Directory -Path "$stage\js\modules\07-fx",$desktop | Out-Null
Copy-Item -LiteralPath "$PublicDir\js\index-loader.js" -Destination "$stage\js"
Copy-Item -LiteralPath "$PublicDir\js\modules\07-fx\09-console-workspace.js" -Destination "$stage\js\modules\07-fx"
$original=Join-Path $PublicDir 'index.flowlyrics-original'
if(!(Test-Path -LiteralPath $original)){$original=Join-Path $PublicDir 'index.html'}
$pre=Join-Path (Split-Path $PublicDir -Parent) 'desktop\preload.flowlyrics-original'
if(!(Test-Path -LiteralPath $pre)){$pre=Join-Path (Split-Path $PublicDir -Parent) 'desktop\preload.js'}
Copy-Item -LiteralPath $original -Destination "$stage\index.html"
Copy-Item -LiteralPath $pre -Destination "$desktop\preload.js"
function Assert-SameBytes($first,$second){
  if((Get-FileHash -LiteralPath $first).Hash -ne (Get-FileHash -LiteralPath $second).Hash){throw "Mismatch: $first"}
}
& $installer -PublicDir $stage -Check
& $installer -PublicDir $stage
Assert-SameBytes "$desktop\flowlyrics-nvenc.cjs" "$root\flowlyrics-nvenc.cjs"
if(Test-Path "$desktop\flowlyrics-encoder.json"){throw 'Unexpected FFmpeg setting'}
& $installer -PublicDir $stage -FFmpegPath $FFmpegPath
& $installer -PublicDir $stage
Assert-SameBytes "$stage\js\flowlyrics.js" "$root\flowlyrics.js"
Assert-SameBytes "$desktop\flowlyrics-nvenc.cjs" "$root\flowlyrics-nvenc.cjs"
Copy-Item -LiteralPath $pre -Destination "$desktop\preload.js" -Force
Copy-Item -LiteralPath $original -Destination "$stage\index.html" -Force
& $installer -PublicDir $stage
if(!(Select-String -LiteralPath "$desktop\preload.js" -SimpleMatch 'flowlyrics-nvenc.cjs')){throw 'Missing hook after update'}
& $installer -PublicDir $stage -Remove
Assert-SameBytes "$stage\index.html" $original
Assert-SameBytes "$desktop\preload.js" $pre
foreach($path in "$stage\js\flowlyrics.js","$stage\js\flowlyrics-media.js","$desktop\flowlyrics-nvenc.cjs","$desktop\flowlyrics-encoder.json"){
  if(Test-Path -LiteralPath $path){throw "Not removed: $path"}
}
Write-Output 'PASS install, update, repair and uninstall in isolated copy'
