import { sh } from "../../shell-lines.ts";
import { systemProgramLine } from "../system.ts";
import { elanHomeLines, missingLean, unsetEverySpelling } from "./elan.ts";
import { elanToolchainFolder, leanToolchainPin } from "./pins.ts";
import { leanOverrides } from "./toolchain-rules.ts";

export function pinnedLeanLines(): string[] {
  const [before, after] = missingLean("%s").split("%s");
  const managed = [
    'const { resolve, join, delimiter } = require("node:path");',
    'const version = process.argv[1];',
    'const home = resolve((process.env.PDD_KIT_TOOLS_HOME ?? "").trim() || join(require("node:os").homedir(), ".pdd-kit", "tools"), "lean", version);',
    'const build = JSON.parse(require("node:fs").readFileSync(join(home, "pdd-kit-build.json"), "utf8"));',
    'const platform = process.platform === "win32" ? "win32-x64" : process.platform + "-" + process.arch;',
    'if (build.tool === "lean" && build.version === version && build.platform === platform && !home.includes(delimiter) && !/[\\x00-\\x1f\\x7f]/.test(home)) process.stdout.write(home);',
  ].join("\n");
  return [
    systemProgramLine,
    ...elanHomeLines(),
    sh`lean_home="$elan_dir/toolchains/"${elanToolchainFolder(leanToolchainPin.toolchain)}`.text,
    'lean_bin="$lean_home/bin"',
    'if [ -n "$windows" ]; then exe=.exe; else exe=; fi',
    'if ! { [ -f "$lean_bin/lake$exe" ] && [ -x "$lean_bin/lake$exe" ] && [ -f "$lean_bin/lean$exe" ] && [ -x "$lean_bin/lean$exe" ]; }; then',
    sh`  managed="$(node -e ${managed} -- ${leanToolchainPin.version} 2>/dev/null)" || managed=`.text,
    '  if [ -n "$managed" ]; then',
    '    ELAN_HOME="$managed"',
    '    if [ -n "$windows" ]; then elan_dir="$(system_run cygpath -u "$ELAN_HOME")"; else elan_dir="$ELAN_HOME"; fi',
    sh`    lean_home="$elan_dir/toolchains/"${elanToolchainFolder(leanToolchainPin.toolchain)}`.text,
    '    lean_bin="$lean_home/bin"',
    '  fi',
    'fi',
    'LAKE="$lean_bin/lake$exe"',
    'LEAN="$lean_bin/lean$exe"',
    sh`{ [ -f "$LAKE" ] && [ -x "$LAKE" ] && [ -f "$LEAN" ] && [ -x "$LEAN" ]; } || { printf '%s%s%s\\n' ${before!} "$lean_home" ${after!} >&2; exit 1; }`.text,
    unsetEverySpelling(["ELAN_TOOLCHAIN", ...leanOverrides()]),
    'LAKE_OVERRIDE_LEAN=false',
    'LEAN="$lean_bin/lean$exe"',
    'LEAN_SYSROOT="$lean_home"',
    "ELAN=",
    "export LAKE_OVERRIDE_LEAN LEAN LEAN_SYSROOT ELAN",
    'PATH="$lean_bin:$PATH"',
    "export PATH",
    sh`ELAN_TOOLCHAIN=${leanToolchainPin.toolchain}`.text,
    "export ELAN_TOOLCHAIN",
  ];
}
