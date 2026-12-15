@echo off
rem Installs PDD Kit on Windows from cmd: runs install.ps1 beside this file with Windows PowerShell.
rem   scripts\install.cmd [-Minimal] [-Agents LIST] [-DryRun] [-Verbose]
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
exit /b %ERRORLEVEL%
