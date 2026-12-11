# `lsc` for PowerShell: runs lsc.mjs beside this file with the node on the PATH, which runs the pinned lsc.
# PowerShell runs this before lsc.cmd and hands node the arguments as they are, where cmd would read & and ^ in them.
if ($MyInvocation.ExpectingInput) { $input | & node "$PSScriptRoot/lsc.mjs" @args } else { & node "$PSScriptRoot/lsc.mjs" @args }
exit $LASTEXITCODE
