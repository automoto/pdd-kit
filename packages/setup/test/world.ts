import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";

import { runSetup, runUninstall } from "../src/index.ts";
import { pddKitFolder } from "../src/machine.ts";

// The fake agents are sh scripts.
export const skip = process.platform === "win32" ? "the fake agents are sh scripts" : false;

const scratch = mkdtempSync(join(tmpdir(), "pdd-kit-setup-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

export const app = pddKitFolder.replace(/[\\/]$/, "");
export const apps = (name: string) => join(app, "apps", name);

/** The folder an agent loads as the plugin, as setup picks it: apps/<name>/.plugin-root when it exists. */
export const pluginRoot = (name: string) => (existsSync(join(apps(name), ".plugin-root")) ? join(apps(name), ".plugin-root") : apps(name));

/** Each fake agent records its calls in calls.log, and keeps what is added to it the way the real agent shows it. */
const fakes: Record<string, string> = {
  atomic: "",
  pi: `case "$*" in remove*) [ -f "$STATE/pi" ] || { echo "No matching package found for $2" >&2; exit 1; } ;; install*) touch "$STATE/pi" ;; esac`,
  claude: `
case "$*" in
  "plugin marketplace list --json") cat "$STATE/claude.json" 2>/dev/null || echo "[]" ;;
  "plugin marketplace add "*) echo '[{"name":"pdd-kit","source":"directory","path":"'"$4"'"}]' > "$STATE/claude.json" ;;
  "plugin marketplace remove pdd-kit") rm -f "$STATE/claude.json" ;;
esac`,
  codex: `
case "$*" in
  "plugin marketplace list") if [ -s "$STATE/codex" ]; then echo "MARKETPLACE  ROOT"; cat "$STATE/codex"; else echo "No plugin marketplaces in scope."; fi ;;
  "plugin marketplace add "*) echo "pdd-kit      $4" > "$STATE/codex" ;;
  "plugin marketplace remove pdd-kit") rm -f "$STATE/codex" ;;
  "mcp list --json") cat "$STATE/codex-servers.json" 2>/dev/null || echo "[]" ;;
  "mcp add pdd-kit -- "*) echo '[{"name":"pdd-kit","transport":{"type":"stdio","command":"'"$5"'","args":["mcp"],"env":null,"cwd":null}}]' > "$STATE/codex-servers.json" ;;
  "mcp remove pdd-kit") rm -f "$STATE/codex-servers.json" ;;
esac`,
  copilot: `
case "$*" in
  "plugin marketplace list --json") cat "$STATE/copilot.json" 2>/dev/null || echo "[]" ;;
  "plugin marketplace add "*) echo '[{"name":"pdd-kit","source":"Local: '"$4"'","isDefault":false}]' > "$STATE/copilot.json" ;;
  "plugin marketplace remove pdd-kit"*) rm -f "$STATE/copilot.json" ;;
esac`,
  droid: `
case "$*" in
  "plugin marketplace list") echo "MARKETPLACE  SOURCE  PLUGINS  DISPLAY NAME"; cat "$STATE/droid-marketplaces" 2>/dev/null ;;
  "plugin marketplace add "*) echo "$(basename "$4")  local:$4  1  pdd-kit" >> "$STATE/droid-marketplaces" ;;
  "plugin list") cat "$STATE/droid-plugins" 2>/dev/null ;;
  "plugin install "*) echo "$3  user  Enabled" >> "$STATE/droid-plugins" ;;
esac`,
  gemini: `
ext="\${GEMINI_CLI_HOME:-$HOME}/.gemini/extensions/pdd-kit"
case "$*" in
  "extensions link "*" --consent") mkdir -p "$ext" && printf '{"source": "%s", "type": "link"}' "$3" > "$ext/.gemini-extension-install.json" && pwd > "$STATE/gemini-cwd" ;;
  "extensions uninstall pdd-kit") rm -rf "$ext" ;;
esac`,
  "kiro-cli": `
power="$HOME/.kiro/powers/installed/pdd-kit"
case "$*" in
  "powers install "*) mkdir -p "$power" && echo '{"name":"pdd-kit","repository":"https://github.com/githubnext/pdd-kit"}' > "$power/plugin.json" ;;
  "powers uninstall pdd-kit") rm -rf "$power" ;;
esac`,
  opencode: "",
  amp: `
settings="$XDG_CONFIG_HOME/amp/settings.json"
case "$*" in
  "mcp add pldb "*) mkdir -p "$(dirname "$settings")" && echo '{"amp.mcpServers":{"pldb":{"url":"'"$4"'"}}}' > "$settings" ;;
  "mcp remove pldb") echo '{}' > "$settings" ;;
esac`,
};

let worlds = 0;
/** A temporary HOME with the pdd-kit command installed, and fake agents on a PATH that holds no real one. */
export function world(names = Object.keys(fakes)) {
  const root = join(scratch, `world-${worlds++}`);
  const home = join(root, "home");
  const bin = join(root, "bin");
  const state = join(root, "state");
  for (const folder of [home, bin, state, join(home, ".local", "bin")]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(home, ".local", "bin", "pdd-kit"), "#!/bin/sh\n");
  for (const name of names) {
    writeFileSync(join(bin, name), `#!/bin/sh\necho "${name} $*" >> "$STATE/calls.log"\n${fakes[name]}\nexit 0\n`);
    chmodSync(join(bin, name), 0o755);
  }
  const env: NodeJS.ProcessEnv = { HOME: home, XDG_CONFIG_HOME: join(home, ".config"), PATH: `${bin}:/usr/bin:/bin`, STATE: state };
  const calls = () => (existsSync(join(state, "calls.log")) ? readFileSync(join(state, "calls.log"), "utf8").trim().split("\n") : []);
  const setup = async (...args: string[]) => {
    let out = "";
    const status = await runSetup(args, { out: text => (out += text), err: text => (out += text) }, env, "linux");
    return { status, out };
  };
  /**
   * Runs uninstall; `answer` is what the person types at its question (or a function that returns it, run while the
   * question waits), or undefined when no one is there to ask.
   */
  const uninstall = async (args: string[], answer?: string | (() => string)) => {
    let out = "";
    const ask = async () => (typeof answer === "function" ? answer() : answer!);
    const io = { out: (text: string) => (out += text), err: (text: string) => (out += text), ...(answer === undefined ? {} : { ask }) };
    const status = await runUninstall(args, io, env, "linux");
    return { status, out };
  };
  return { root, home, bin, state, env, calls, setup, uninstall };
}

