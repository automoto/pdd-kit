@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "NoDefaultCurrentDirectoryInExePath=1"
set "PDD_KIT_LAUNCHER=%~dp0pdd-kit-mcp.mjs"
if not defined PATH goto no_node
set "PDD_KIT_PATH=%PATH:"=<%"
for %%D in ("%PDD_KIT_PATH:;=" "%") do (
  set "dir=%%~D"
  setlocal EnableDelayedExpansion
  set "usable="
  if defined dir if "!dir:<=!"=="!dir!" (
    if "!dir:~1,2!"==":\" set "usable=1"
    if "!dir:~0,2!"=="\\" set "usable=1"
  )
  if defined usable if exist "!dir!\node.exe" (
    "!dir!\node.exe" "!PDD_KIT_LAUNCHER!"
    exit !errorlevel!
  )
  endlocal
)

:no_node
>&2 echo PDD Kit's MCP server can't start: Node.js isn't in an absolute folder on PATH. Install a current Node.js LTS release and put its folder on PATH as an absolute path without quotes, then start a new session.
exit 127
