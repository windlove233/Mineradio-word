param([string]$Compiler)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
Push-Location $root
try {
  $version=(Get-Content package.json -Raw | ConvertFrom-Json).version
  if($version -notmatch '^\d+\.\d+\.\d+(-rc\.\d+)?$'){throw 'Invalid setup version'}
  $numeric=if($version.Contains('-rc.')){$version.Replace('-rc.','.')}else{"$version.0"}
  if(!$Compiler){
    $Compiler=@('.lab\nsis\Bin\makensis.exe',"${env:ProgramFiles(x86)}\NSIS\makensis.exe","$env:ProgramFiles\NSIS\makensis.exe") |
      Where-Object {Test-Path -LiteralPath $_} | Select-Object -First 1
    if(!$Compiler){$Compiler=(Get-Command makensis.exe).Source}
  }
  $Compiler=(Resolve-Path -LiteralPath $Compiler).Path
  New-Item -ItemType Directory -Force .lab/setup,dist | Out-Null
  @"
using System.Reflection;
[assembly:AssemblyVersion("$numeric")]
[assembly:AssemblyInformationalVersion("$version")]
"@ | Set-Content .lab\setup\Version.cs -Encoding ASCII
  & "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe" /nologo /target:winexe /platform:anycpu /codepage:65001 /optimize+ /r:System.Runtime.Serialization.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /out:.lab\setup\FlowLyrics.Setup.exe installer\Installer.cs installer\Setup.cs .lab\setup\Version.cs
  if($LASTEXITCODE){throw 'Setup compilation failed'}
  & $Compiler /V2 "/DVERSION=$version" "/DNUMERIC=$numeric" installer\Setup.nsi
  if($LASTEXITCODE){throw 'NSIS build failed'}
  $name="FlowLyrics-$version-Setup.exe"
  $hash=(Get-FileHash -LiteralPath "dist/$name").Hash.ToLowerInvariant()
  Set-Content "dist/$name.sha256" "$hash  $name" -Encoding ascii
  Write-Output "$name  $hash"
} finally {Pop-Location}
