; SPDX-License-Identifier: GPL-3.0-only
Unicode true
RequestExecutionLevel user
Name "FlowLyrics"
OutFile "..\dist\FlowLyrics-${VERSION}-Setup.exe"
SetCompressor /SOLID lzma
VIProductVersion "${NUMERIC}"
VIAddVersionKey "ProductName" "FlowLyrics"
VIAddVersionKey "FileDescription" "FlowLyrics for Mineradio"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "FlowLyrics contributors, GPL-3.0-only"
!include FileFunc.nsh

; The managed dialog owns the UI. The launcher waits before releasing its files.
SilentInstall silent
Section
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "..\.lab\setup\FlowLyrics.Setup.exe"
  File "..\flowlyrics.js"
  File "..\flowlyrics-media.js"
  File "..\flowlyrics-nvenc.cjs"
  File "..\LICENSE"
  File "..\MPL-2.0.txt"
  File "..\README.md"
  ${GetParameters} $0
  ClearErrors
  ExecWait '"$PLUGINSDIR\FlowLyrics.Setup.exe" $0' $1
  IfErrors 0 +2
    StrCpy $1 2
  SetErrorLevel $1
SectionEnd
