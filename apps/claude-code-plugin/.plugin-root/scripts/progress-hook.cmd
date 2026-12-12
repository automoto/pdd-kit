:; set -f; IFS=:; for dir in $PATH; do case $dir in /*) if [ -f "$dir/node" ] && [ -x "$dir/node" ]; then exec "$dir/node" "${BASH_SOURCE%/*}/progress-hook.mjs" "$@"; fi ;; esac; done; exit 0 #
@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "NoDefaultCurrentDirectoryInExePath=1"
set "PDD_KIT_LAUNCHER=%~dp0progress-hook.mjs"
if not defined PATH exit /b 0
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
    "!dir!\node.exe" "!PDD_KIT_LAUNCHER!" %*
    exit 0
  )
  endlocal
)
exit /b 0
