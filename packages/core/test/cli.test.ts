import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join, matchesGlob, relative } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

import { commands, parseCommandLine } from "../src/cli.ts";
import { isCommandWord } from "../src/cli-route.ts";
import * as core from "../src/index.ts";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const pddKit = join(packageRoot, "bin", "pdd-kit.mjs");
const { version } = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")) as { version: string };

const scratch = temporary("pdd-kit-core-");
after(() => rmSync(scratch, { recursive: true, force: true }));

/** An environment whose home, tools folder and XDG folders are this test's scratch folders, never the real ones. */
function sandbox(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  const home = join(scratch, "home");
  const folders = { HOME: home, USERPROFILE: home, PDD_KIT_TOOLS_HOME: join(home, ".pdd-kit", "tools"), XDG_CONFIG_HOME: join(home, ".config"), XDG_DATA_HOME: join(home, ".local", "share"), XDG_CACHE_HOME: join(home, ".cache"), XDG_STATE_HOME: join(home, ".local", "state"), TMPDIR: join(scratch, "tmp") };
  for (const folder of Object.values(folders)) mkdirSync(folder, { recursive: true });
  return { PATH: process.env.PATH, ...folders, ...extra };
}

function run(command: string, args: string[], env = sandbox(), cwd = scratch) {
  const result = spawnSync(command, args, { encoding: "utf8", env, cwd });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

test("pdd-kit --version prints the package's version", () => {
  const { code, stdout } = run(process.execPath, [pddKit, "--version"]);
  assert.equal(code, 0);
  assert.equal(stdout, `pdd-kit ${version}\n`);
});

test("pdd-kit help lists its commands, tool, mcp, update, setup, uninstall and help, and no other", () => {
  const { code, stdout } = run(process.execPath, [pddKit, "help"]);
  assert.equal(code, 0);
  assert.match(stdout, /^  help /m);
  const listed = stdout.slice(stdout.indexOf("Commands:\n"), stdout.indexOf("\n\nOptions:")).split("\n").slice(1).flatMap(line => /^  (\S+)/.exec(line)?.[1] ?? []);
  assert.deepEqual(listed, ["tool", "mcp", "update", "setup", "uninstall", "help"]);
});

test("pdd-kit setup and pdd-kit uninstall run from the setup package, with their own options and help", () => {
  for (const command of ["setup", "uninstall"]) {
    const help = run(process.execPath, [pddKit, "help", command]);
    assert.equal(help.code, 0);
    assert.match(help.stdout, new RegExp(`^  pdd-kit ${command} \\[`, "m"));
    assert.equal(run(process.execPath, [pddKit, command, "--no-such-option"]).code, 2);
  }
  const setup = run(process.execPath, [pddKit, "setup", "--dry-run"], sandbox({ PATH: "" }));
  assert.equal(setup.code, 0, setup.stderr);
  assert.match(setup.stdout, /^Claude Code +not found/m);
  const uninstall = run(process.execPath, [pddKit, "uninstall"], sandbox({ PATH: "" }));
  assert.equal(uninstall.code, 1);
  assert.match(uninstall.stderr, /needs --yes when there is no terminal to ask in/);
});

test("a command pdd-kit doesn't have exits 2 and says where the commands are listed", () => {
  const { code, stderr } = run(process.execPath, [pddKit, "provision"]);
  assert.equal(code, 2);
  assert.match(stderr, /pdd-kit has no command "provision"\./);
  assert.match(stderr, /Run pdd-kit help/);
});

test("the command line rule's command words are pdd-kit's commands, and no other word", () => {
  for (const command of commands) assert.equal(isCommandWord(command), true, command);
  for (const word of ["", "Tool", "tools", "provision", "--help", "help ", "version"]) assert.equal(isCommandWord(word), false, word);
});

test("pdd-kit's request for help without a topic carries no topic, as the command line rule's own result is adapted", () => {
  assert.deepStrictEqual(parseCommandLine(["--help"]), { command: "help" });
  assert.deepStrictEqual(parseCommandLine(["help"]), { command: "help" });
  assert.deepStrictEqual(parseCommandLine(["help", "setup", "x"]), { command: "usage-error", problem: 'pdd-kit help takes one command, not "setup x".' });
  assert.deepStrictEqual(parseCommandLine(["help", "mcp"]), { command: "help", topic: "mcp" });
  assert.deepStrictEqual(parseCommandLine(["-h", "uninstall"]), { command: "help" });
});

test("pdd-kit hands tool, setup and uninstall their words before parseArgs reads any, and reads its own options otherwise", () => {
  assert.deepStrictEqual(parseCommandLine(["tool", "verus", "--bogus", "-h"]), { command: "tool", args: ["verus", "--bogus", "-h"] });
  assert.deepStrictEqual(parseCommandLine(["setup", "--bogus"]), { command: "setup", args: ["--bogus"] });
  assert.deepStrictEqual(parseCommandLine(["uninstall"]), { command: "uninstall", args: [] });
  assert.deepStrictEqual(parseCommandLine(["help", "setup"]), { command: "setup", args: ["--help"] });
  assert.deepStrictEqual(parseCommandLine(["--bogus"]), { command: "usage-error", problem: "pdd-kit has no option --bogus." });
  assert.deepStrictEqual(parseCommandLine(["--help=yes"]), { command: "usage-error", problem: "pdd-kit --help takes no value." });
  assert.deepStrictEqual(parseCommandLine(["--version", "tool"]), { command: "usage-error", problem: "--version takes no command." });
  assert.deepStrictEqual(parseCommandLine(["--", "provision"]), { command: "usage-error", problem: 'pdd-kit has no command "provision".' });
});

test("an option pdd-kit doesn't have exits 2", () => {
  const { code, stderr } = run(process.execPath, [pddKit, "--bogus"]);
  assert.equal(code, 2);
  assert.match(stderr, /pdd-kit has no option --bogus\./);
});

test("the PATH a session gets runs this pdd-kit as the bare pdd-kit command", { skip: process.platform === "win32" && "the sh wrapper; Windows runs pdd-kit.cmd" }, async () => {
  const { pathPrepend, env } = await core.sessionEnvironment({ cwd: scratch });
  const PATH = [...pathPrepend, dirname(process.execPath), "/usr/bin", "/bin"].join(delimiter);
  const { code, stdout } = run("pdd-kit", ["--version"], sandbox({ ...env, PATH }));
  assert.equal(code, 0);
  assert.equal(stdout, `pdd-kit ${version}\n`);
});

test("plain Node imports the package where npm installs it, under node_modules, and keeps its own process hooks", () => {
  const project = join(scratch, "consumer");
  const installed = join(project, "node_modules", "@githubnext", "pdd-kit-core");
  const { files, dependencies = {} } = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")) as { files: string[]; dependencies?: Record<string, string> };
  const excluded = files.filter(entry => entry.startsWith("!")).map(entry => entry.slice(1));
  const filter = (path: string) => !excluded.some(pattern => matchesGlob(relative(packageRoot, path), pattern));
  for (const entry of ["package.json", ...files]) {
    if (!entry.startsWith("!")) cpSync(join(packageRoot, entry), join(installed, entry), { recursive: true, filter });
  }
  // What npm installs beside the package: its dependencies, from this checkout's own install.
  for (const dependency of Object.keys(dependencies)) {
    mkdirSync(dirname(join(project, "node_modules", dependency)), { recursive: true });
    symlinkSync(realpathSync(join(packageRoot, "..", "..", "node_modules", dependency)), join(project, "node_modules", dependency), "junction");
  }
  writeFileSync(join(project, "package.json"), JSON.stringify({ type: "module" }));
  writeFileSync(join(project, "consumer.mjs"), 'const emitWarning = process.emitWarning;\nconst core = await import("@githubnext/pdd-kit-core");\nconsole.log(core.pldbServer.name, typeof core.sessionEnvironment, core.astGrepTool.name, process.emitWarning === emitWarning);\n');
  const { code, stdout, stderr } = run(process.execPath, ["consumer.mjs"], sandbox(), project);
  assert.equal(code, 0, stderr);
  assert.equal(stdout, "pldb function ast_grep true\n");
});

test("the Node entry exports every name src/index.ts exports", async () => {
  const entry = await import("../node.mjs");
  assert.deepEqual(Object.keys(entry).sort(), Object.keys(core).sort());
});
