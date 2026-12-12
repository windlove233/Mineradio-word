param([string]$PublicDir='D:\Mineradio\resources\app\public',[switch]$Remove)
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
if($Remove){
  if(!$html.Contains($tag)){throw 'FlowLyrics is not installed'}
  $original=$html.Replace($marker+$tag,$marker)
  if($original.Contains($tag)){throw 'Unexpected HTML. Restore manually.'}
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
Write-Output 'FlowLyrics installed. Restart Mineradio.'
