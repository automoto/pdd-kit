# `pdd-kit` for PowerShell: runs bin/pdd-kit.mjs beside this file with the node on the PATH.
# PowerShell runs this before pdd-kit.cmd and hands node the arguments as they are, where cmd would read & and ^ in them.
if ($MyInvocation.ExpectingInput) { $input | & node "$PSScriptRoot/pdd-kit.mjs" @args } else { & node "$PSScriptRoot/pdd-kit.mjs" @args }
exit $LASTEXITCODE
