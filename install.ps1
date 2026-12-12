param([string]$PublicDir='D:\Mineradio\resources\app\public',[switch]$Remove,[string]$FFmpegPath)
$ErrorActionPreference='Stop'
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
if($FFmpegPath -and !$Remove){
  $exe=Get-Item -LiteralPath $FFmpegPath
  if($exe.Name -ne 'ffmpeg.exe' -or $exe.PSIsContainer){throw 'Expected an absolute path to ffmpeg.exe'}
  if(!$pre.Contains("exposeInMainWorld('desktopWindow'")){throw 'Unsupported desktop preload'}
  if(!$hasHook -and ((Test-Path -LiteralPath $native) -or (Test-Path -LiteralPath $config))){throw 'Unexpected existing NVENC files'}
}
if($Remove){
  if(!$html.Contains($tag)){throw 'FlowLyrics is not installed'}
  $original=$html.Replace($marker+$tag,$marker)
  if($original.Contains($tag)){throw 'Unexpected HTML. Restore manually.'}
  if($hasHook){
    [IO.File]::WriteAllText($preload,$pre.Replace($hook,''),$utf8)
    if((Test-Path -LiteralPath $native) -and ((Get-FileHash -LiteralPath $native).Hash -eq (Get-FileHash -LiteralPath (Join-Path $PSScriptRoot 'flowlyrics-nvenc.cjs')).Hash)){
      Remove-Item -LiteralPath $native
    }
    if((Test-Path -LiteralPath $config) -and ((Get-Content -LiteralPath $config -Raw | ConvertFrom-Json).owner -eq 'FlowLyrics')){
      Remove-Item -LiteralPath $config
    }
  }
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
if($FFmpegPath -or $hasHook){
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'flowlyrics-nvenc.cjs') -Destination $native -Force
  if($FFmpegPath){
    [IO.File]::WriteAllText($config,(@{owner='FlowLyrics';ffmpeg=$exe.FullName}|ConvertTo-Json),$utf8)
  }
  if(!$hasHook){
    $backupPreload=Join-Path $desktop 'preload.flowlyrics-original'
    if(!(Test-Path -LiteralPath $backupPreload)){Copy-Item -LiteralPath $preload -Destination $backupPreload}
    [IO.File]::WriteAllText($preload,$pre+$hook,$utf8)
  }
  Write-Output 'FlowLyrics NVENC enabled.'
}
Write-Output 'FlowLyrics installed. Restart Mineradio.'
