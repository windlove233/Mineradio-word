param([string]$Mineradio='D:\Mineradio',[string]$FFmpegPath,[switch]$TestExe,[string]$PreviousPlugin,[string]$PreviousBridge)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$version=(Get-Content "$root\package.json" -Raw | ConvertFrom-Json).version
$setup="$root\dist\FlowLyrics-$version-Setup.exe"
$source="$Mineradio\resources\app"
$test="$root\.lab\测试 MR "+[guid]::NewGuid().ToString('N')
$app="$test\resources\app"
$page="$app\public"
$desktop="$app\desktop"
New-Item -ItemType Directory -Path "$page\js\modules\07-fx",$desktop | Out-Null
New-Item -ItemType File -Path "$test\Mineradio.exe"|Out-Null
if($Mineradio -eq 'fixture'){
  # CI uses a minimal unpacked layout, without distributing MR program files.
  $source="$test\fixture"
  New-Item -ItemType Directory -Path "$source\public\js\modules\07-fx","$source\desktop" | Out-Null
  Set-Content "$source\package.json" '{"name":"mineradio","version":"2.2.0"}' -Encoding ascii
  Set-Content "$source\public\index.html" @'
<div id="lyric-display-mode-seg"></div><div id="preset-grid"></div>
<div id="fx-panel"></div><div id="canvas-container"></div><div id="bottom-bar"></div>
<script src="js/index-loader.js"></script>
'@ -Encoding utf8BOM
  Set-Content "$source\desktop\preload.js" "contextBridge.exposeInMainWorld('desktopWindow', {});" -Encoding utf8NoBOM
  New-Item -ItemType File -Path "$source\public\js\index-loader.js","$source\public\js\modules\07-fx\09-console-workspace.js"|Out-Null
}
Copy-Item -LiteralPath "$source\package.json" -Destination $app
Copy-Item -LiteralPath "$source\public\js\index-loader.js" -Destination "$page\js"
Copy-Item -LiteralPath "$source\public\js\modules\07-fx\09-console-workspace.js" -Destination "$page\js\modules\07-fx"
$index="$source\public\index.flowlyrics-original"
if(!(Test-Path -LiteralPath $index)){$index="$source\public\index.html"}
$pre="$source\desktop\preload.flowlyrics-original"
if(!(Test-Path -LiteralPath $pre)){$pre="$source\desktop\preload.js"}
Copy-Item -LiteralPath $index -Destination "$page\index.html"
Copy-Item -LiteralPath $pre -Destination "$desktop\preload.js"
if(!$TestExe){
  $bin="$root\.lab\setup"
  New-Item -ItemType Directory -Force $bin | Out-Null
  Copy-Item -LiteralPath "$root\flowlyrics.js","$root\flowlyrics-media.js","$root\flowlyrics-nvenc.cjs" -Destination $bin
  & "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe" /nologo /target:library /codepage:65001 /r:System.Runtime.Serialization.dll "/out:$bin\CoreTests.dll" "$root\installer\Installer.cs"
  if($LASTEXITCODE){throw 'Test compilation failed'}
  Add-Type -Path "$bin\CoreTests.dll"
}
function Invoke-SetupTest([string]$action,[string]$ff='',[int]$expected=0){
  if(!$TestExe){
    try { $result=[Installer]::Run($action,$test,$ff) }
    catch {
      if(!$expected){throw}
      Write-Output "PASS expected failure $($_.Exception.InnerException.Message)"
      return
    }
    if($expected){throw "Expected $action to fail"}
    Write-Output "PASS $action $result"
    return
  }
  $arguments="$action `"$test`""
  if($ff){$arguments+=" `"$ff`""}
  $proc=Start-Process -FilePath $setup -ArgumentList $arguments -PassThru -WindowStyle Hidden
  if(!$proc.WaitForExit(18000)){throw "Timeout: $action"}
  if($proc.ExitCode -ne $expected){throw "$action exit $($proc.ExitCode) expected $expected"}
  Write-Output "PASS $action ($expected)"
}
function Assert-MatchFile($a,$b){
  if((Get-FileHash -LiteralPath $a).Hash -ne (Get-FileHash -LiteralPath $b).Hash){throw "Mismatch: $a"}
}
Invoke-SetupTest check
Assert-MatchFile "$page\index.html" $index
$lock=[IO.File]::Open("$page\index.html",'Open','Read','Read')
try{Invoke-SetupTest install '' 1}finally{$lock.Dispose()}
if(Test-Path -LiteralPath "$page\js\flowlyrics.js"){throw 'Rollback failed'}
Set-Content "$page\js\flowlyrics.js" 'unknown'
Invoke-SetupTest install '' 1
if((Get-Content "$page\js\flowlyrics.js") -ne 'unknown'){throw 'Conflict overwritten'}
Remove-Item -LiteralPath "$page\js\flowlyrics.js"
Invoke-SetupTest install
Assert-MatchFile "$page\js\flowlyrics.js" "$root\flowlyrics.js"
Assert-MatchFile "$page\js\flowlyrics-media.js" "$root\flowlyrics-media.js"
Assert-MatchFile "$desktop\flowlyrics-nvenc.cjs" "$root\flowlyrics-nvenc.cjs"
if(Test-Path "$desktop\flowlyrics-encoder.json"){throw 'First install should not enable an encoder'}
if(!(Select-String -LiteralPath "$desktop\preload.js" -SimpleMatch 'flowlyrics-nvenc.cjs')){throw 'Encoder picker not connected'}
Assert-MatchFile "$page\index.flowlyrics-original" $index
if(!(Select-String -LiteralPath "$page\index.html" -SimpleMatch 'js/flowlyrics.js')){throw 'No page hook'}
Invoke-SetupTest remove
Assert-MatchFile "$page\index.html" $index
Assert-MatchFile "$desktop\preload.js" $pre
if(!$FFmpegPath){$FFmpegPath="$test\ffmpeg.exe";New-Item -ItemType File -Path $FFmpegPath|Out-Null}
& "$root\install.ps1" -PublicDir $page -FFmpegPath $FFmpegPath
$config=(Get-FileHash "$desktop\flowlyrics-encoder.json").Hash
$native="$desktop\flowlyrics-nvenc.cjs"
Set-Content $native 'unknown bridge'
Invoke-SetupTest install '' 1
if((Get-Content $native) -ne 'unknown bridge'){throw 'Unexpected desktop code overwritten'}
if($PreviousBridge){Copy-Item -LiteralPath $PreviousBridge -Destination $native -Force}
else{Copy-Item -LiteralPath "$root\flowlyrics-nvenc.cjs" -Destination $native -Force}
$oldBridgeHash=(Get-FileHash $native).Hash
$plugin="$page\js\flowlyrics.js"
if($PreviousPlugin){
  Copy-Item -LiteralPath $PreviousPlugin -Destination $plugin -Force
}else{
  Add-Content -LiteralPath $plugin -Value '// previous build'
}
$oldHash=(Get-FileHash $plugin).Hash
if($oldHash -eq (Get-FileHash "$root\flowlyrics.js").Hash){throw 'Upgrade fixture must differ'}
# A read-only script or locked host page must be detected before writes.
(Get-Item $plugin).IsReadOnly=$true
try{
  if(!$TestExe -and [Installer]::Run('check',$test,'') -notmatch '0x80070005'){throw 'Missing access diagnostic'}
  Invoke-SetupTest install '' 1
}finally{(Get-Item $plugin).IsReadOnly=$false}
if((Get-FileHash $plugin).Hash -ne $oldHash){throw 'Read-only script changed'}
Copy-Item -LiteralPath $index -Destination "$page\index.html" -Force
$lock=[IO.File]::Open("$page\index.html",'Open','Read','Read')
try{Invoke-SetupTest install '' 1}finally{$lock.Dispose()}
if((Get-FileHash $plugin).Hash -ne $oldHash){throw 'Old script was not restored'}
if((Get-FileHash $native).Hash -ne $oldBridgeHash){throw 'Old bridge was not restored'}
Invoke-SetupTest install
Assert-MatchFile $plugin "$root\flowlyrics.js"
Assert-MatchFile $native "$root\flowlyrics-nvenc.cjs"
if(Get-ChildItem "$page\js" -Filter '*.tmp'){throw 'Unexpected temp files'}
Invoke-SetupTest install
Copy-Item -LiteralPath $index -Destination "$page\index.html" -Force
Copy-Item -LiteralPath $pre -Destination "$desktop\preload.js" -Force
Invoke-SetupTest repair
if((Get-FileHash "$desktop\flowlyrics-encoder.json").Hash -ne $config){throw 'Config changed'}
if(!(Select-String -LiteralPath "$desktop\preload.js" -SimpleMatch 'flowlyrics-nvenc.cjs')){throw 'Missing NVENC hook'}
Invoke-SetupTest install $FFmpegPath
# Keep the script readable, but deny deletion after both hooks have been
# removed. Both host files must roll back byte for byte.
$priorPage=(Get-FileHash "$page\index.html").Hash
$priorPre=(Get-FileHash "$desktop\preload.js").Hash
$lock=[IO.File]::Open($plugin,'Open','Read','Read')
try{Invoke-SetupTest remove '' 1}finally{$lock.Dispose()}
if((Get-FileHash "$page\index.html").Hash -ne $priorPage -or
   (Get-FileHash "$desktop\preload.js").Hash -ne $priorPre){throw 'Hook rollback failed'}
Assert-MatchFile $plugin "$root\flowlyrics.js"
Invoke-SetupTest remove
Assert-MatchFile "$page\index.html" $index
Assert-MatchFile "$desktop\preload.js" $pre
foreach($path in "$page\js\flowlyrics.js","$page\js\flowlyrics-media.js","$desktop\flowlyrics-nvenc.cjs","$desktop\flowlyrics-encoder.json"){
  if(Test-Path -LiteralPath $path){throw "Not removed: $path"}
}
Write-Output "PASS isolated installer, rollback, conflict, old installer upgrade, NVENC, repair, removal ($test)"
