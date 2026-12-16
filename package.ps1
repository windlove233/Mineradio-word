param([ValidatePattern('^\d+\.\d+\.\d+(-rc\.\d+)?$')][string]$Version='1.2.5-rc.2')
$ErrorActionPreference='Stop'
$banner="echo FlowLyrics $Version for Mineradio"
if((Get-Content -LiteralPath (Join-Path $PSScriptRoot 'FlowLyrics.cmd')) -notcontains $banner){
  throw "Installer version does not match $Version"
}
foreach($file in 'README.md','RELEASE.md'){
  $heading=Get-Content -LiteralPath (Join-Path $PSScriptRoot $file) -Encoding UTF8 -TotalCount 1
  if($heading -notmatch ('^#{1,2} FlowLyrics '+[regex]::Escape($Version)+' ')){
    throw "$file version does not match $Version"
  }
}
$out=Join-Path $PSScriptRoot 'dist'
New-Item -Type Directory -Path $out -Force | Out-Null
$name="FlowLyrics-$Version.zip"
$zip=Join-Path $out $name
$files=@('FlowLyrics.cmd','install.ps1','flowlyrics.js','flowlyrics-media.js','flowlyrics-nvenc.cjs','README.md','LICENSE','MPL-2.0.txt')
$paths=$files | ForEach-Object {Join-Path $PSScriptRoot $_}
Compress-Archive -LiteralPath $paths -DestinationPath $zip -Force
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[IO.Compression.ZipFile]::OpenRead($zip)
try{
  if(Compare-Object $files $archive.Entries.FullName){throw 'Unexpected archive contents'}
  foreach($entry in $archive.Entries){
    $stream=$entry.Open()
    try{
      $original=Join-Path $PSScriptRoot $entry.Name
      if((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash -LiteralPath $original).Hash){throw "Invalid copy: $original"}
    }finally{$stream.Dispose()}
  }
}finally{$archive.Dispose()}
$hash=(Get-FileHash -LiteralPath $zip).Hash.ToLowerInvariant()
Set-Content -LiteralPath "$zip.sha256" -Value "$hash  $name" -Encoding ascii
Write-Output "$zip  $hash"
