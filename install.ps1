param([string]$PublicDir,[switch]$Remove,[string]$FFmpegPath,[switch]$Check)
$ErrorActionPreference='Stop'
if(!$PublicDir){
  $roots=@(
    Get-Process -Name Mineradio -ErrorAction SilentlyContinue | Where-Object Path | ForEach-Object {Split-Path $_.Path}
    foreach($key in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'){
      Get-ItemProperty -Path $key -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Mineradio*' -and $_.InstallLocation } | ForEach-Object {$_.InstallLocation}
    }
    "$env:LOCALAPPDATA\Programs\Mineradio"
    "$env:ProgramFiles\Mineradio"
    Get-PSDrive -PSProvider FileSystem | Where-Object {!$_.DisplayRoot} | ForEach-Object {Join-Path $_.Root 'Mineradio'}
  )
  $found=@($roots | Select-Object -Unique | ForEach-Object {
    $dir=Join-Path $_ 'resources\app\public'
    if((Test-Path -LiteralPath (Join-Path $dir 'index.html')) -and (Test-Path -LiteralPath (Join-Path $_ 'Mineradio.exe'))){
      (Resolve-Path -LiteralPath $dir).Path
    }
  } | Sort-Object -Unique)
  if($found.Count -ne 1){throw "Please specify -PublicDir. Detected installations: $found"}
  $PublicDir=$found[0]
}
$public=(Resolve-Path -LiteralPath $PublicDir).Path
$index=Join-Path $public 'index.html'
$plugin=Join-Path $public 'js\flowlyrics.js'
$encoder=Join-Path $public 'js\flowlyrics-media.js'
$bundle=Join-Path $PSScriptRoot 'flowlyrics-media.js'
$backup=Join-Path $public 'index.flowlyrics-original'
$marker='<script src="js/index-loader.js"></script>'
$tag='<script src="js/flowlyrics.js"></script>'
$bytes=[IO.File]::ReadAllBytes($index)
$utf8=[Text.UTF8Encoding]::new($false,$true)
$html=$utf8.GetString($bytes)
if(!($html.Contains($marker) -and $html.Contains('id="lyric-display-mode-seg"'))){throw 'Unsupported Mineradio layout'}
$desktop=Join-Path (Split-Path $public -Parent) 'desktop'
$preload=Join-Path $desktop 'preload.js'
$native=Join-Path $desktop 'flowlyrics-nvenc.cjs'
$config=Join-Path $desktop 'flowlyrics-encoder.json'
$hook="`n;try{require('./flowlyrics-nvenc.cjs')}catch(e){console.warn('FlowLyrics NVENC unavailable',e.message)}`n"
$pre=if(Test-Path -LiteralPath $preload){$utf8.GetString([IO.File]::ReadAllBytes($preload))}else{''}
$hasHook=$pre.Contains($hook)
$supportsDesktop=$pre.Contains("exposeInMainWorld('desktopWindow'")
$bridge=Join-Path $PSScriptRoot 'flowlyrics-nvenc.cjs'
$knownNative=@(
  (Get-FileHash -LiteralPath $bridge).Hash
  'BBB878C1AAB3F3539B31BF895A76DD9CFAA4F8FE4270BC8B0122D7FA0D427BD6'
  '44C60F54ED96BC61B3B4243CE54DA585885CECCAEDF02772F8461CA08E267D82'
)
if((Test-Path -LiteralPath $native) -and (Get-FileHash -LiteralPath $native).Hash -notin $knownNative){
  throw 'Unrecognized FlowLyrics desktop module'
}
if((Test-Path -LiteralPath $config) -and (Get-Content -LiteralPath $config -Raw -Encoding UTF8 | ConvertFrom-Json).owner -ne 'FlowLyrics'){
  throw 'Unrecognized encoder configuration'
}
$package=Join-Path (Split-Path $public -Parent) 'package.json'
if(Test-Path -LiteralPath $package){
  $info=Get-Content -LiteralPath $package -Encoding UTF8 -Raw | ConvertFrom-Json
  if($info.name -ne 'mineradio'){throw 'Not a Mineradio package'}
  if($info.version -ne '2.2.0'){Write-Warning "MR $($info.version) has not been tested. Checking layout."}
}
if(!$Remove){
  foreach($file in 'js\index-loader.js','js\modules\07-fx\09-console-workspace.js'){
    if(!(Test-Path -LiteralPath (Join-Path $public $file))){throw "Unsupported MR layout: missing $file"}
  }
  foreach($id in 'preset-grid','fx-panel','canvas-container','bottom-bar'){
    if(!$html.Contains('id="'+$id+'"')){throw "Missing required element: $id"}
  }
  if($html.Contains($tag) -and !$html.Contains($marker+$tag)){throw 'Conflicting FlowLyrics script location'}
  if($pre.Contains('flowlyrics-nvenc.cjs') -and !$hasHook){throw 'Unrecognized desktop integration'}
  if($hasHook -and !$supportsDesktop){throw 'Unsupported desktop preload'}
}
if($Check){
  Write-Output "Compatible layout: $public"
  Write-Output "Page hook: $($html.Contains($tag)); Desktop hook: $hasHook"
  foreach($file in $plugin,$encoder,$native){
    $source=Join-Path $PSScriptRoot (Split-Path $file -Leaf)
    $matchesFile=(Test-Path -LiteralPath $file) -and ((Get-FileHash -LiteralPath $file).Hash -eq (Get-FileHash -LiteralPath $source).Hash)
    Write-Output "$file current: $matchesFile"
  }
  return
}
if($FFmpegPath -and !$Remove){
  $exe=Get-Item -LiteralPath $FFmpegPath
  if($exe.Name -ne 'ffmpeg.exe' -or $exe.PSIsContainer){throw 'Expected an absolute path to ffmpeg.exe'}
  if(!$supportsDesktop){throw 'Unsupported desktop preload'}
}
if($Remove){
  if(!$html.Contains($tag)){throw 'FlowLyrics is not installed'}
  $original=$html.Replace($marker+$tag,$marker)
  if($original.Contains($tag)){throw 'Unexpected HTML. Restore manually.'}
  if($hasHook){
    [IO.File]::WriteAllText($preload,$pre.Replace($hook,''),$utf8)
  }
  if(Test-Path -LiteralPath $native){Remove-Item -LiteralPath $native}
  if(Test-Path -LiteralPath $config){Remove-Item -LiteralPath $config}
  [IO.File]::WriteAllText($index,$original,$utf8)
  if((Get-Content -LiteralPath $plugin -TotalCount 2) -match 'FlowLyrics for Mineradio'){
    Remove-Item -LiteralPath $plugin
  }
  if((Test-Path -LiteralPath $encoder) -and ((Get-FileHash -LiteralPath $encoder).Hash -eq (Get-FileHash -LiteralPath $bundle).Hash)){
    Remove-Item -LiteralPath $encoder
  }
  Write-Output 'FlowLyrics removed. Restart Mineradio.'
  return
}
if((Test-Path -LiteralPath $plugin) -and !((Get-Content -LiteralPath $plugin -TotalCount 2) -match 'FlowLyrics for Mineradio')){throw 'Unrecognized plugin file'}
if(!$html.Contains($tag) -and !(Test-Path -LiteralPath $backup)){
  [IO.File]::WriteAllBytes($backup,$bytes)
}
Copy-Item -LiteralPath $bundle -Destination $encoder -Force
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'flowlyrics.js') -Destination $plugin -Force
if(!$html.Contains($tag)){
  [IO.File]::WriteAllText($index,$html.Replace($marker,$marker+$tag),$utf8)
}
if((Get-FileHash -LiteralPath $plugin).Hash -ne (Get-FileHash -LiteralPath (Join-Path $PSScriptRoot 'flowlyrics.js')).Hash){throw 'Copy verification failed'}
if($supportsDesktop){
  Copy-Item -LiteralPath $bridge -Destination $native -Force
  if($FFmpegPath){
    [IO.File]::WriteAllText($config,(@{owner='FlowLyrics';ffmpeg=$exe.FullName}|ConvertTo-Json),$utf8)
  }
  if(!$hasHook){
    $backupPreload=Join-Path $desktop 'preload.flowlyrics-original'
    if(!(Test-Path -LiteralPath $backupPreload)){Copy-Item -LiteralPath $preload -Destination $backupPreload}
    [IO.File]::WriteAllText($preload,$pre+$hook,$utf8)
  }
  Write-Output 'Desktop export settings installed. Choose FFmpeg in the player to enable NVENC.'
}
Write-Output 'FlowLyrics installed. Restart Mineradio.'
