import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, delimiter, dirname, join, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { firstSet } from "../packages/core/src/agent-variable-rules.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";
import { agentSkillsDir, agentVariablesModule, agentVariablesScript, coreSkillNames, coreSkillsDir, launcherDir, launcherScripts, mcpLauncher, mcpStartScripts, plugins, pluginsWithLauncher, pluginsWithMcpLauncher, pluginsWithMcpStartScripts, pluginsWithProgressHook, pluginsWithSessionHook, pluginsWithSkillCopies, progressHookScripts, repoRoot, sessionHookScripts } from "../scripts/sync-skill-copies.ts";
import { sessionFolders } from "../packages/core/src/session-rules.ts";

type Json = Record<string, any>;

const readJson = (path: string): Json => JSON.parse(readFileSync(join(repoRoot, path), "utf8"));
const rootVersion = readJson("package.json").version as string;

const agents = [
  { agent: "Claude Code", marketplace: ".claude-plugin/marketplace.json", manifest: ".claude-plugin/plugin.json", mcp: ".mcp.json", root: "${CLAUDE_PLUGIN_ROOT}", mcpStart: ["${CLAUDE_PLUGIN_ROOT}/scripts/pdd-kit-mcp"], sessionHook: true },
  { agent: "Copilot CLI", marketplace: ".github/plugin/marketplace.json", manifest: "plugin.json", mcp: "mcp.json", root: "${PLUGIN_ROOT}", mcpStart: ["node", "${PLUGIN_ROOT}/scripts/pdd-kit-mcp.mjs"], sessionHook: false },
  { agent: "Droid", marketplace: ".factory-plugin/marketplace.json", manifest: ".factory-plugin/plugin.json", mcp: "mcp.json", root: "${DROID_PLUGIN_ROOT}", mcpStart: ["${DROID_PLUGIN_ROOT}/scripts/pdd-kit-mcp"], sessionHook: true },
];

const pluginDir = (marketplace: string): string => {
  const entries = readJson(marketplace).plugins as Json[];
  assert.equal(entries.length, 1, `${marketplace} lists one plugin`);
  const source = entries[0]!.source as string;
  const dir = resolve(repoRoot, source);
  assert.ok(dir.startsWith(repoRoot), `${marketplace} source ${source} stays inside the repository`);
  return relative(repoRoot, dir).split(sep).join("/");
};

const filesUnder = (dir: string): string[] =>
  !existsSync(dir) ? [] : readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() || entry.isSymbolicLink())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .sort();

for (const { agent, marketplace, manifest, mcp, root, mcpStart } of agents) {
  test(`${agent}: the marketplace offers pdd-kit from a plugin folder with its manifest at the release version`, () => {
    const market = readJson(marketplace);
    const dir = pluginDir(marketplace);
    const plugin = readJson(`${dir}/${manifest}`);
    assert.equal(market.name, "pdd-kit");
    assert.equal(market.plugins[0].name, "pdd-kit");
    assert.equal(plugin.name, "pdd-kit");
    assert.equal(plugin.version, rootVersion, `${dir}/${manifest} version matches package.json`);
    assert.ok(pluginsWithSkillCopies.includes(dir), `${dir} gets skill copies from scripts/sync-skill-copies.ts`);
    assert.ok(pluginsWithMcpLauncher.includes(dir), `${dir} gets the MCP launcher from scripts/sync-skill-copies.ts`);
  });

  test(`${agent}: the plugin starts pdd-kit mcp through its launcher and reaches pldb over HTTPS`, () => {
    const dir = pluginDir(marketplace);
    const servers = readJson(`${dir}/${mcp}`).mcpServers as Json;
    assert.deepEqual(Object.keys(servers).sort(), ["pdd-kit", "pldb"]);
    const { command, args = [] } = servers["pdd-kit"] as { command: string; args?: string[] };
    assert.deepEqual([command, ...args], mcpStart);
    for (const path of mcpStart.filter((part) => part.startsWith(`${root}/`))) {
      assert.ok(statSync(join(repoRoot, dir, path.slice(root.length + 1))).isFile(), `${path} exists in ${dir}`);
    }
    if (command !== "node") assert.ok(pluginsWithMcpStartScripts.includes(dir), `${dir} gets the scripts that start the launcher from scripts/sync-skill-copies.ts`);
    assert.match(servers.pldb.url, /^https:\/\//);
  });
}

test("tools that collect skills from skills/ folders see each core skill once, because plugin copies sit in hidden folders", () => {
  const tracked = spawnSync("git", ["ls-files", "-z"], { cwd: repoRoot, encoding: "utf8" }).stdout.split("\0").filter(Boolean);
  const visible = tracked.filter((path) => !path.split("/").some((segment) => segment.startsWith(".")));
  const discovered = visible.filter((path) => /(^|\/)skills\/([^/]+\/)?[^/]+\/SKILL\.md$/.test(path) || /^[^/]+\/SKILL\.md$/.test(path));
  const outsideCore = discovered.filter((path) => !path.startsWith("apps/skills/core/"));
  assert.deepEqual(outsideCore, []);
  assert.deepEqual(
    discovered.filter((path) => path.startsWith("apps/skills/core/")).sort(),
    coreSkillNames().map((name) => `apps/skills/core/${name}/SKILL.md`).sort(),
  );
});

for (const { agent, marketplace, root } of agents.filter((entry) => entry.sessionHook)) {
  test(`${agent}: a session-start hook runs scripts/session-env by its quoted absolute path in the agent's shell`, () => {
    const dir = pluginDir(marketplace);
    const sessionStart = readJson(`${dir}/hooks/hooks.json`).hooks.SessionStart as Json[];
    assert.equal(sessionStart.length, 1);
    const [hook] = sessionStart[0]!.hooks as Json[];
    assert.equal(hook!.type, "command");
    assert.equal(hook!.command, `"${root}/scripts/session-env"`);
    assert.equal(hook!.args, undefined);
    assert.ok(pluginsWithSessionHook.includes(dir), `${dir} gets the session hook from scripts/sync-skill-copies.ts`);
  });
}

test("Copilot CLI: the plugin's one hook runs scripts/progress-hook after each tool call, from com.github.copilot/hooks/, the only hook file Copilot reads for an Agent Plugins plugin", () => {
  const dir = pluginDir(".github/plugin/marketplace.json");
  assert.equal(readJson(`${dir}/plugin.json`).$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
  assert.equal(existsSync(join(repoRoot, dir, "hooks")), false, "Copilot ignores hooks/hooks.json in a plugin that declares the Agent Plugins schema");
  // No session-start hook: Copilot's hooks can't set environment variables for later commands.
  assert.deepEqual(readJson(`${dir}/com.github.copilot/hooks/hooks.json`), {
    version: 1,
    hooks: {
      postToolUse: [
        {
          type: "command",
          bash: '"$COPILOT_PLUGIN_ROOT/scripts/progress-hook" copilot',
          powershell: "& (Join-Path $env:COPILOT_PLUGIN_ROOT 'scripts/progress-hook.cmd') copilot",
          timeoutSec: 10,
        },
      ],
    },
  });
  assert.ok(pluginsWithProgressHook.includes(dir), `${dir} gets the progress hook's scripts from scripts/sync-skill-copies.ts`);
});

test("every plugin with skill copies ships each core skill byte for byte (run npm run sync:skill-copies after editing apps/skills/core)", () => {
  const filesOf = (dir: string, names: readonly string[]) => names.flatMap((name) => filesUnder(join(dir, name)).map((file) => [`${name}/${file}`, join(dir, name, file)] as const));
  const core = filesOf(coreSkillsDir, coreSkillNames());
  for (const plugin of plugins) {
    const expected = [...core, ...filesOf(agentSkillsDir, plugin.agentSkills ?? [])];
    const skills = join(repoRoot, plugin.root, "skills");
    assert.deepEqual(filesUnder(skills), expected.map(([file]) => file).sort(), `${plugin.root}/skills has the same files as apps/skills/core, and the agent-only skills its entry names`);
    for (const [file, source] of expected) {
      assert.ok(readFileSync(join(skills, file)).equals(readFileSync(source)), `${plugin.root}/skills/${file} matches ${relative(repoRoot, source)}`);
    }
  }
});

test("the pdd-status skill ships only in the Copilot CLI, Codex and Kiro CLI plugins, never with the core skills that Atomic and Pi read, and only the person can start it", () => {
  assert.deepEqual(
    plugins.filter((plugin) => plugin.agentSkills?.includes("pdd-status")).map((plugin) => plugin.root),
    ["apps/codex/.plugin-root", "apps/copilot/.plugin-root", "apps/kiro-cli/.plugin-root"],
  );
  // Gemini CLI prefixes an extension's skills, so a pdd-status skill would sit beside its /pdd-status command.
  assert.ok(!coreSkillNames().includes("pdd-status"), "Atomic and Pi have their own /pdd-status, and read apps/skills/core");
  const skill = readFileSync(join(agentSkillsDir, "pdd-status", "SKILL.md"), "utf8");
  // Copilot CLI reads disable-model-invocation; Codex reads its policy from agents/openai.yaml.
  assert.match(skill, /^---\nname: pdd-status\ndescription: .+\ndisable-model-invocation: true\n---\n/);
  assert.equal(readFileSync(join(agentSkillsDir, "pdd-status", "agents", "openai.yaml"), "utf8"), "policy:\n  allow_implicit_invocation: false\n");
});

const scriptCopies = [
  ...launcherScripts.flatMap((script) => pluginsWithLauncher.map((plugin) => [plugin, script] as const)),
  ...pluginsWithMcpLauncher.map((plugin) => [plugin, basename(mcpLauncher)] as const),
  ...mcpStartScripts.flatMap((script) => pluginsWithMcpStartScripts.map((plugin) => [plugin, script] as const)),
  ...sessionHookScripts.flatMap((script) => pluginsWithSessionHook.map((plugin) => [plugin, script] as const)),
  ...progressHookScripts.flatMap((script) => pluginsWithProgressHook.map((plugin) => [plugin, script] as const)),
];

test("every plugin ships the same launcher, start and hook scripts as apps/claude-code-plugin (run npm run sync:skill-copies after editing them)", () => {
  for (const [plugin, script] of scriptCopies) {
    const source = readFileSync(join(repoRoot, launcherDir, script));
    assert.ok(readFileSync(join(repoRoot, plugin, "scripts", script)).equals(source), `${plugin}/scripts/${script} matches ${launcherDir}/${script}`);
  }
});

test("the sh start scripts check out executable with LF line endings, and the cmd scripts with CRLF, on every platform", () => {
  const paths = scriptCopies.filter(([, script]) => !script.endsWith(".mjs")).map(([plugin, script]) => `${plugin}/scripts/${script}`);
  const index = spawnSync("git", ["ls-files", "-s", "--", ...paths], { cwd: repoRoot, encoding: "utf8" }).stdout;
  const modes = new Map(index.trim().split("\n").map((line) => [line.split("\t")[1], line.split(" ")[0]]));
  for (const path of paths) {
    const text = readFileSync(join(repoRoot, path), "utf8");
    if (path.endsWith(".cmd")) {
      assert.equal(text.replace(/\r\n/g, "").includes("\n"), false, `${path} has CRLF line endings`);
    } else {
      assert.equal(modes.get(path), "100755", `${path} is executable in git`);
      assert.equal(text.includes("\r"), false, `${path} has LF line endings`);
    }
  }
});

const posix = process.platform !== "win32";

const writeWrapper = (dir: string, kind: string, record: string) => {
  mkdirSync(dir, { recursive: true });
  if (posix) {
    writeFileSync(join(dir, "pdd-kit"), `#!/bin/sh\nprintf '%s|%s|%s\\n' ${kind} "$PWD" "$*" >> "${record}"\n`);
    chmodSync(join(dir, "pdd-kit"), 0o755);
  } else {
    writeFileSync(join(dir, "pdd-kit.cmd"), `@echo off\r\necho ${kind}^|%CD%^|%*>> "${record}"\r\n`);
  }
};

const writeEntry = (dir: string, kind: string, record: string) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "pdd-kit.mjs"),
    `import { appendFileSync } from "node:fs";\nappendFileSync(${JSON.stringify(record)}, [${JSON.stringify(kind)}, process.cwd(), process.argv.slice(2).join(" "), process.execPath].join("|") + "\\n");\n`,
  );
};

const scratch = (prefix: string) => realpathSync(temporary(`pdd-kit-${prefix}-`));

const runLauncher = (env: Record<string, string>, cwd: string) =>
  spawnSync(process.execPath, [join(repoRoot, mcpLauncher)], {
    cwd,
    encoding: "utf8",
    env: { SystemRoot: process.env.SystemRoot ?? "", ComSpec: process.env.ComSpec ?? "", ...env },
    timeout: 30_000,
  });

const runs = (record: string) =>
  existsSync(record) ? readFileSync(record, "utf8").trim().split(/\r?\n/).map((line) => line.trim().split("|")) : [];

test("the launcher runs the installed wrapper by its absolute path, with pdd-kit mcp in the project folder", () => {
  const home = scratch("install");
  const record = join(home, "record.txt");
  writeWrapper(join(home, "bin"), "wrapper", record);
  const project = scratch("project");
  const result = runLauncher({ PATH: join(home, "bin"), CLAUDE_PROJECT_DIR: project }, scratch("plugin-root"));
  assert.equal(result.status, 0, result.stderr);
  const [[kind, cwd, args]] = runs(record) as [string[]];
  assert.deepEqual([kind, realpathSync(cwd!), args!.trim()], ["wrapper", project, "mcp"]);
});

test("the launcher runs a checkout's bin/pdd-kit.mjs with its own Node instead of the shell wrapper beside it", () => {
  const checkout = scratch("checkout");
  const record = join(checkout, "record.txt");
  writeWrapper(join(checkout, "bin"), "wrapper", record);
  writeEntry(join(checkout, "bin"), "entry", record);
  const project = scratch("project");
  const result = runLauncher({ PATH: join(checkout, "bin"), COPILOT_SESSION_CWD: project }, scratch("plugin-root"));
  assert.equal(result.status, 0, result.stderr);
  const [[kind, cwd, args, node]] = runs(record) as [string[]];
  assert.deepEqual([kind, realpathSync(cwd!), args, node], ["entry", project, "mcp", process.execPath]);
});

test("the launcher follows a pdd-kit symlink to the entry script it names", { skip: posix ? false : "a bare pdd-kit link on PATH is npm's macOS and Linux layout; on Windows npm writes pdd-kit.cmd, which the test of a .cmd shim covers" }, () => {
  const checkout = scratch("checkout");
  const record = join(checkout, "record.txt");
  writeEntry(join(checkout, "bin"), "entry", record);
  const links = join(checkout, "links");
  mkdirSync(links);
  symlinkSync(join(checkout, "bin", "pdd-kit.mjs"), join(links, "pdd-kit"));
  const project = scratch("project");
  const result = runLauncher({ PATH: links }, project);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(runs(record)[0]![0], "entry");
});

test("the launcher never runs a pdd-kit that the project folder or a relative PATH entry supplies", () => {
  const home = scratch("install");
  const record = join(home, "record.txt");
  writeWrapper(join(home, "bin"), "installed", record);
  const project = scratch("project");
  writeWrapper(project, "project", record);
  writeEntry(project, "project-entry", record);
  writeWrapper(join(project, "bin"), "relative", record);
  const path = [".", "", "bin", join(home, "bin")].join(delimiter);
  const result = runLauncher({ PATH: path, CLAUDE_PROJECT_DIR: project }, project);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(runs(record).map(([kind]) => kind), ["installed"]);
});

test("the installed wrapper gets the launcher's own Node first and no relative PATH folders, even though it runs in the project", { skip: posix ? false : "POSIX wrapper" }, () => {
  const home = scratch("install");
  const record = join(home, "record.txt");
  writeEntry(join(home, "app", "bin"), "entry", record);
  mkdirSync(join(home, "bin"));
  writeFileSync(join(home, "bin", "pdd-kit"), `#!/bin/sh\nexec node '${join(home, "app", "bin", "pdd-kit.mjs")}' "$@"\n`);
  chmodSync(join(home, "bin", "pdd-kit"), 0o755);
  const project = scratch("project");
  writeFileSync(join(project, "node"), `#!/bin/sh\necho project-node >> "${record}"\n`);
  chmodSync(join(project, "node"), 0o755);
  const path = [".", "", join(home, "bin")].join(delimiter);
  const result = runLauncher({ PATH: path, CLAUDE_PROJECT_DIR: project }, project);
  assert.equal(result.status, 0, result.stderr);
  const [[kind, cwd, args, node]] = runs(record) as [string[]];
  assert.deepEqual([kind, realpathSync(cwd!), args, node], ["entry", project, "mcp", process.execPath]);
});

test("the launcher runs an installed pdd-kit.cmd from a folder with spaces in its name", { skip: posix ? "Windows command shims" : false }, () => {
  const home = scratch("install with spaces");
  const record = join(home, "record.txt");
  writeWrapper(join(home, "pdd kit", "bin"), "installed", record);
  const project = scratch("project with spaces");
  const result = runLauncher({ PATH: join(home, "pdd kit", "bin"), CLAUDE_PROJECT_DIR: project }, project);
  assert.equal(result.status, 0, result.stderr);
  const [[kind, cwd, args]] = runs(record) as [string[]];
  assert.deepEqual([kind, realpathSync(cwd!), args!.trim()], ["installed", project, "mcp"]);
});

test("the launcher says how to install PDD Kit when no absolute PATH entry has pdd-kit", () => {
  const project = scratch("project");
  const record = join(project, "record.txt");
  writeWrapper(project, "project", record);
  const result = runLauncher({ PATH: [".", scratch("empty")].join(delimiter) }, project);
  assert.equal(result.status, 127);
  assert.match(result.stderr, /pdd-kit command isn't on PATH/);
  assert.match(result.stderr, /Install PDD Kit \(https:\/\/github\.com\/githubnext\/pdd-kit\)/);
  assert.deepEqual(runs(record), []);
});

const plantNode = (dir: string, record: string) => {
  mkdirSync(dir, { recursive: true });
  if (posix) {
    writeFileSync(join(dir, "node"), `#!/bin/sh\necho "planted|$0" >> "${record}"\n`);
    chmodSync(join(dir, "node"), 0o755);
  } else {
    copyFileSync(process.execPath, join(dir, "node.exe"));
  }
};

const copyStartScript = (name: string, entry: string, record: string) => {
  const scripts = join(scratch("plugin root"), "scripts");
  mkdirSync(scripts);
  for (const file of [name, `${name}.cmd`]) copyFileSync(join(repoRoot, launcherDir, file), join(scripts, file));
  writeFileSync(
    join(scripts, entry),
    `import { appendFileSync } from "node:fs";\nappendFileSync(${JSON.stringify(record)}, [${JSON.stringify(entry)}, process.execPath, process.cwd(), process.argv.slice(2).join(" ")].join("|") + "\\n");\n`,
  );
  return join(scripts, posix ? name : `${name}.cmd`);
};

const runStartScript = (script: string, path: string, cwd: string, args: string[] = []) =>
  posix
    ? spawnSync(script, args, { cwd, encoding: "utf8", env: { PATH: path }, timeout: 30_000 })
    : spawnSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `""${script}"${args.map((arg) => ` ${arg}`).join("")}"`], {
        cwd,
        encoding: "utf8",
        env: { PATH: path, SystemRoot: process.env.SystemRoot ?? "" },
        timeout: 30_000,
        windowsVerbatimArguments: true,
      });

const plantedProject = (record: string) => {
  const project = scratch("project with spaces");
  plantNode(project, record);
  plantNode(join(project, "bin"), record);
  return project;
};

let oddNode: string | undefined;
const nodeInOddFolder = () => {
  if (!oddNode) {
    oddNode = join(scratch("node ^caret %PATH% !bang! (x86)"), basename(process.execPath));
    copyFileSync(process.execPath, oddNode);
  }
  return oddNode;
};

const pathWithNode = () => [".", "", "bin", scratch("tools (x86)"), dirname(nodeInOddFolder())].join(delimiter);

test("the MCP start script runs the launcher with the Node in the first absolute PATH folder that has one, whatever its name holds, never a node from the project folder or a relative PATH entry", () => {
  const record = join(scratch("record"), "record.txt");
  const project = plantedProject(record);
  const result = runStartScript(copyStartScript("pdd-kit-mcp", "pdd-kit-mcp.mjs", record), pathWithNode(), project);
  assert.equal(result.status, 0, result.stderr);
  const [[entry, node, cwd], ...rest] = runs(record) as [string[]];
  assert.deepEqual([entry, node, realpathSync(cwd!), rest], ["pdd-kit-mcp.mjs", nodeInOddFolder(), project, []]);
});

test("the session hook's start script runs session-env.mjs with Node from the first absolute PATH folder that has it", () => {
  const record = join(scratch("record"), "record.txt");
  const project = plantedProject(record);
  const result = runStartScript(copyStartScript("session-env", "session-env.mjs", record), pathWithNode(), project);
  assert.equal(result.status, 0, result.stderr);
  const ran = runs(record).map(([entry, node, cwd]) => [entry, node, realpathSync(cwd!)]);
  assert.deepEqual(ran, [["session-env.mjs", nodeInOddFolder(), project]]);
});

test("without Node in an absolute PATH folder, the MCP start script says how to install it and the hook's start script exits quietly", () => {
  const record = join(scratch("record"), "record.txt");
  const project = plantedProject(record);
  const mcp = runStartScript(copyStartScript("pdd-kit-mcp", "pdd-kit-mcp.mjs", record), [".", "bin"].join(delimiter), project);
  assert.equal(mcp.status, 127);
  assert.match(mcp.stderr, /Node\.js isn't in an absolute folder on PATH\. Install a current Node\.js LTS release and put its folder on PATH as an absolute path without quotes/);
  const hook = runStartScript(copyStartScript("session-env", "session-env.mjs", record), [".", "bin"].join(delimiter), project);
  assert.equal(hook.status, 0, hook.stderr);
  assert.equal(hook.stderr, "");
  assert.deepEqual(runs(record), []);
});

test("on Windows, the MCP start script skips a quoted PATH entry, even when the folder before its ';' has node.exe, and says so when only a quoted entry has Node", { skip: posix ? "Windows quotes PATH entries" : false }, () => {
  const record = join(scratch("record"), "record.txt");
  const project = plantedProject(record);
  const prefix = scratch("quoted");
  plantNode(prefix, record);
  const script = copyStartScript("pdd-kit-mcp", "pdd-kit-mcp.mjs", record);
  const result = runStartScript(script, [`"${prefix};tools"`, "bin", dirname(nodeInOddFolder())].join(delimiter), project);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(runs(record).map(([entry, node]) => [entry, node]), [["pdd-kit-mcp.mjs", nodeInOddFolder()]]);
  const quotedOnly = runStartScript(script, [`"${dirname(nodeInOddFolder())}"`, "bin"].join(delimiter), project);
  assert.equal(quotedOnly.status, 127);
  assert.match(quotedOnly.stderr, /put its folder on PATH as an absolute path without quotes/);
  assert.equal(runs(record).length, 1);
});

test("the progress hook's start script runs progress-hook.mjs with the agent's name and the Node in the first absolute PATH folder that has one, and exits quietly without one", () => {
  const record = join(scratch("record"), "record.txt");
  const project = plantedProject(record);
  const script = copyStartScript("progress-hook", "progress-hook.mjs", record);
  const result = runStartScript(script, pathWithNode(), project, ["copilot"]);
  assert.equal(result.status, 0, result.stderr);
  const ran = runs(record).map(([entry, node, cwd, args]) => [entry, node, realpathSync(cwd!), args]);
  assert.deepEqual(ran, [["progress-hook.mjs", nodeInOddFolder(), project, "copilot"]]);
  const withoutNode = runStartScript(script, [".", "bin"].join(delimiter), project, ["copilot"]);
  assert.deepEqual([withoutNode.status, withoutNode.stdout, withoutNode.stderr], [0, "", ""]);
  assert.equal(runs(record).length, 1);
});

/** An installed pdd-kit whose entry script prints, as a hook's JSON, the words it got, its folder and its stdin, and writes noise to stderr. */
const writeHookPrinter = (dir: string, status = 0) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, posix ? "pdd-kit" : "pdd-kit.cmd"), "");
  writeFileSync(
    join(dir, "pdd-kit.mjs"),
    `import { readFileSync } from "node:fs";\nconst input = readFileSync(0, "utf8");\nprocess.stderr.write("noise\\n");\nprocess.stdout.write(JSON.stringify({ type: "progress", message: [process.argv.slice(2).join(" "), process.cwd(), input].join("|") }) + "\\n");\nprocess.exitCode = ${status};\n`,
  );
};

const hookLine = (agent: string, project: string, input: string) => `${JSON.stringify({ type: "progress", message: [`tool progress hook ${agent}`, project, input].join("|") })}\n`;

const runProgressHook = (env: Record<string, string>, cwd: string, input: string) =>
  spawnSync(process.execPath, [join(repoRoot, launcherDir, "progress-hook.mjs"), "copilot"], {
    cwd,
    input,
    encoding: "utf8",
    env: { SystemRoot: process.env.SystemRoot ?? "", ComSpec: process.env.ComSpec ?? "", ...env },
    timeout: 30_000,
  });

const hookInput = JSON.stringify({ sessionId: "s-1", cwd: "/somewhere", toolName: "bash" });

test("the progress hook gives its stdin to pdd-kit tool progress hook in the project folder, and prints exactly what that prints on stdout", () => {
  const home = scratch("install");
  writeHookPrinter(join(home, "bin"));
  const project = scratch("project");
  const result = runProgressHook({ PATH: join(home, "bin"), CLAUDE_PROJECT_DIR: project }, scratch("plugin root"), hookInput);
  assert.deepEqual([result.status, result.stdout, result.stderr], [0, hookLine("copilot", project, hookInput), ""]);
});

test("the progress hook prints nothing and exits 0 when pdd-kit fails or no absolute PATH folder has it, and never runs one from the project", () => {
  const home = scratch("install");
  writeHookPrinter(join(home, "failing"), 3);
  const project = scratch("project");
  writeHookPrinter(project);
  writeHookPrinter(join(project, "bin"));
  for (const path of [[".", "bin", scratch("empty")], [".", join(home, "failing")]]) {
    const result = runProgressHook({ PATH: path.join(delimiter), CLAUDE_PROJECT_DIR: project }, project, hookInput);
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, "", ""], path.join(delimiter));
  }
});

/** A copy of a plugin's scripts in a folder whose name has a space, as an agent could install it. */
const pluginCopy = (plugin: string) => {
  const root = join(scratch("plugin with spaces"), "pdd kit");
  cpSync(join(repoRoot, plugin, "scripts"), join(root, "scripts"), { recursive: true });
  return root;
};

const withoutPath = () => Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "PATH"));

test("Copilot CLI's progress hook command, run in bash as Copilot runs it, prints only pdd-kit's progress line and exits 0", { skip: posix ? false : "Copilot runs the bash command on macOS and Linux" }, () => {
  const dir = pluginDir(".github/plugin/marketplace.json");
  const [hook] = readJson(`${dir}/com.github.copilot/hooks/hooks.json`).hooks.postToolUse as Json[];
  const root = pluginCopy(dir);
  const home = scratch("install");
  writeHookPrinter(join(home, "bin"));
  const project = scratch("project with spaces");
  const result = spawnSync("/bin/bash", ["--norc", "--noprofile", "-c", hook!.bash], {
    cwd: root,
    input: hookInput,
    encoding: "utf8",
    env: { HOME: scratch("home"), PATH: [join(home, "bin"), dirname(process.execPath)].join(delimiter), COPILOT_PLUGIN_ROOT: root, CLAUDE_PROJECT_DIR: project },
    timeout: 30_000,
  });
  assert.deepEqual([result.status, result.stdout, result.stderr], [0, hookLine("copilot", project, hookInput), ""]);
});

test("Copilot CLI's progress hook command, run in PowerShell as Copilot runs it on Windows, prints only pdd-kit's progress line and exits 0", { skip: posix ? "Copilot runs the powershell command on Windows" : false }, () => {
  const dir = pluginDir(".github/plugin/marketplace.json");
  const [hook] = readJson(`${dir}/com.github.copilot/hooks/hooks.json`).hooks.postToolUse as Json[];
  const root = pluginCopy(dir);
  const home = scratch("install");
  writeHookPrinter(join(home, "bin"));
  const project = scratch("project with spaces");
  const powershell = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const result = spawnSync(powershell, ["-NoProfile", "-NonInteractive", "-Command", hook!.powershell], {
    cwd: root,
    input: hookInput,
    encoding: "utf8",
    env: { ...withoutPath(), PATH: [join(home, "bin"), dirname(process.execPath), process.env.PATH ?? ""].join(delimiter), COPILOT_PLUGIN_ROOT: root, CLAUDE_PROJECT_DIR: project },
    timeout: 60_000,
  });
  assert.deepEqual([result.status, result.stdout.trim(), result.stderr], [0, hookLine("copilot", project, hookInput).trim(), ""]);
});

const sessionInstall = () => {
  const home = scratch("install");
  const bin = join(home, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, posix ? "pdd-kit" : "pdd-kit.cmd"), "");
  writeFileSync(join(bin, "pdd-kit.mjs"), `
    const args = process.argv.slice(2).join(" ");
    if (args === "tool env --shell sh") console.log("export FROM_PDD_KIT=1");
    if (args === "tool progress hook session-start") console.log(JSON.stringify({ systemMessage: "Update available" }));
  `);
  const envFile = join(home, "env.sh");
  writeFileSync(envFile, "export ORIGINAL=1\n");
  return {
    ...posix ? {} : withoutPath(),
    PATH: [bin, dirname(process.execPath)].join(delimiter),
    HOME: home,
    PDD_KIT_TOOLS_HOME: join(home, "tools"),
    CLAUDE_ENV_FILE: envFile,
  };
};

test("Codex: the installed SessionStart hook prints the update notice without writing to an inherited CLAUDE_ENV_FILE", () => {
  const dir = "apps/codex/.plugin-root";
  const manifest = readJson(`${dir}/plugin.json`);
  const hooks = readJson(`${dir}/${manifest.extensions["com.openai"].hooks}`).hooks.SessionStart;
  assert.equal(hooks.length, 1);
  assert.equal(hooks[0].hooks.length, 1);
  const [hook] = hooks[0].hooks;
  assert.equal(hook.type, "command");
  const root = pluginCopy(dir);
  assert.deepEqual(filesUnder(join(root, "scripts")), ["agent-variables.mjs", "pdd-kit.mjs", "progress-hook", "progress-hook.cmd", "progress-hook.mjs"]);
  const env = { ...sessionInstall(), PLUGIN_ROOT: root };
  const shell = posix ? "/bin/sh" : join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const result = spawnSync(shell, posix ? ["-c", hook.command] : ["-NoProfile", "-Command", hook.commandWindows], {
    cwd: scratch("project"),
    input: "{}",
    encoding: "utf8",
    env,
    timeout: 30_000,
  });
  assert.deepEqual([result.status, result.stdout.trim(), result.stderr], [0, '{"systemMessage":"Update available"}', ""]);
  assert.equal(readFileSync(env.CLAUDE_ENV_FILE, "utf8"), "export ORIGINAL=1\n");
});

test("Droid: SessionStart prints the notice on both platforms but appends shell exports only on POSIX", () => {
  const dir = pluginDir(".factory-plugin/marketplace.json");
  const { command } = readJson(`${dir}/hooks/hooks.json`).hooks.SessionStart[0].hooks[0];
  const env = { ...sessionInstall(), DROID_PLUGIN_ROOT: pluginCopy(dir) };
  // Without Bash, Droid 1.33.0 rewrites the plugin variable for cmd.exe and wraps a quoted command.
  const shell = posix ? "/bin/sh" : process.env.ComSpec ?? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "cmd.exe");
  const args = posix ? ["-c", command] : ["/d", "/s", "/c", `"${command.replace("${DROID_PLUGIN_ROOT}", "%DROID_PLUGIN_ROOT%")}"`];
  const result = spawnSync(shell, args, {
    cwd: scratch("project"), input: "{}", encoding: "utf8", env, timeout: 30_000, windowsVerbatimArguments: !posix,
  });
  assert.deepEqual([result.status, result.stdout.trim(), result.stderr], [0, '{"systemMessage":"Update available"}', ""]);
  assert.equal(readFileSync(env.CLAUDE_ENV_FILE, "utf8"), posix ? "export ORIGINAL=1\nexport FROM_PDD_KIT=1\n" : "export ORIGINAL=1\n");
});

const sessionEnv = join(repoRoot, launcherDir, "session-env.mjs");

const writeEnvPrinter = (dir: string, output: string, status: number) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "env-output.txt"), `${output}\n`);
  writeFileSync(join(dir, "pdd-kit"), `#!/bin/sh\n[ "$*" = "tool env --shell sh" ] || exit 9\nwhile IFS= read -r line; do printf '%s\\n' "$line"; done < '${join(dir, "env-output.txt")}'\nexit ${status}\n`);
  chmodSync(join(dir, "pdd-kit"), 0o755);
};

const runSessionEnv = (env: Record<string, string>, cwd: string) =>
  spawnSync(process.execPath, [sessionEnv], { cwd, encoding: "utf8", env: { ...env }, timeout: 30_000 });

test("the session-start hook appends pdd-kit tool env's exports to the agent's env file", { skip: posix ? false : "the hook writes sh exports on macOS and Linux" }, () => {
  const home = scratch("install");
  writeEnvPrinter(join(home, "bin"), "export PATH='/opt/verus':\"$PATH\"", 0);
  const envFile = join(home, "env.sh");
  writeFileSync(envFile, "export FROM_ANOTHER_HOOK=1\n");
  const project = scratch("project");
  const result = runSessionEnv({ PATH: join(home, "bin"), CLAUDE_ENV_FILE: envFile, CLAUDE_PROJECT_DIR: project }, project);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(envFile, "utf8"), "export FROM_ANOTHER_HOOK=1\nexport PATH='/opt/verus':\"$PATH\"\n");
});

test("the session-start hook starts its exports on a new line after an earlier hook's unterminated line", { skip: posix ? false : "the hook writes sh exports on macOS and Linux" }, () => {
  const home = scratch("install");
  writeEnvPrinter(join(home, "bin"), "export PATH='/opt/verus':\"$PATH\"", 0);
  const envFile = join(home, "env.sh");
  writeFileSync(envFile, "export FROM_ANOTHER_HOOK=1");
  const project = scratch("project");
  const result = runSessionEnv({ PATH: join(home, "bin"), CLAUDE_ENV_FILE: envFile, CLAUDE_PROJECT_DIR: project }, project);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(envFile, "utf8"), "export FROM_ANOTHER_HOOK=1\nexport PATH='/opt/verus':\"$PATH\"\n");
});

test("the session-start hook exits 0 when it can't write the env file", { skip: posix ? false : "the hook writes sh exports on macOS and Linux" }, () => {
  const home = scratch("install");
  writeEnvPrinter(join(home, "bin"), "export PATH='/opt/verus':\"$PATH\"", 0);
  const project = scratch("project");
  for (const envFile of [join(home, "missing-folder", "env.sh"), home]) {
    const result = runSessionEnv({ PATH: join(home, "bin"), CLAUDE_ENV_FILE: envFile, CLAUDE_PROJECT_DIR: project }, project);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /couldn't set this session's environment/);
  }
});

test("the session-start hook leaves the env file alone when pdd-kit is missing or fails", { skip: posix ? false : "the hook writes sh exports on macOS and Linux" }, () => {
  const home = scratch("install");
  writeEnvPrinter(join(home, "failing"), "export BROKEN=1", 1);
  const envFile = join(home, "env.sh");
  writeFileSync(envFile, "export FROM_ANOTHER_HOOK=1\n");
  const project = scratch("project");
  for (const path of [scratch("empty"), join(home, "failing")]) {
    const result = runSessionEnv({ PATH: path, CLAUDE_ENV_FILE: envFile, CLAUDE_PROJECT_DIR: project }, project);
    assert.equal(result.status, 0, result.stderr);
  }
  assert.equal(readFileSync(envFile, "utf8"), "export FROM_ANOTHER_HOOK=1\n");
});

test("the session-start hook exits quietly without pdd-kit or an env file", () => {
  const project = scratch("project");
  const result = runSessionEnv({ PATH: scratch("empty") }, project);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
});

test("each plugin's session-start hook gives the shell exactly the session rule's folders, then the shell's own PATH, and no folder of the session's own", { skip: posix ? false : "the hook writes sh exports on macOS and Linux" }, () => {
  const pddKitBinDirectory = realpathSync(join(repoRoot, "packages", "core", "bin"));
  for (const plugin of pluginsWithSessionHook) {
    const home = scratch("home");
    const bin = join(home, "bin");
    mkdirSync(bin);
    symlinkSync(join(pddKitBinDirectory, "pdd-kit"), join(bin, "pdd-kit"));
    const project = scratch("project");
    const envFile = join(home, "env.sh");
    const result = spawnSync(process.execPath, [join(repoRoot, plugin, "scripts", "session-env.mjs")], {
      cwd: project,
      encoding: "utf8",
      env: { PATH: bin, HOME: home, PDD_KIT_TOOLS_HOME: join(home, "tools"), CLAUDE_ENV_FILE: envFile, CLAUDE_PROJECT_DIR: project },
      timeout: 60_000,
    });
    assert.equal(result.status, 0, `${plugin}: ${result.stderr}`);
    const shell = spawnSync("/bin/sh", ["-c", '. "$1"; printf %s "$PATH"', "sh", envFile], { cwd: project, encoding: "utf8", env: { PATH: "/usr/bin:/bin" } });
    assert.equal(shell.status, 0, `${plugin}: ${shell.stderr}`);
    const path = shell.stdout.split(":");
    assert.deepEqual(path, [...sessionFolders(false, "", false, "", pddKitBinDirectory), "/usr/bin", "/bin"], plugin);
    assert.ok(!path.includes(project), `${plugin}: the session's own folder went on PATH`);
  }
});

test("the launcher's table of agent variables comes from the plugin entries, in their order (run npm run sync:skill-copies after editing them)", async () => {
  const table = join(repoRoot, launcherDir, agentVariablesScript);
  assert.equal(readFileSync(table, "utf8").replace(/\r\n/g, "\n"), agentVariablesModule());
  const { projectDirVariables, envFileVariables } = await import(pathToFileURL(table).href);
  assert.deepEqual([projectDirVariables, envFileVariables], [["CLAUDE_PROJECT_DIR", "COPILOT_SESSION_CWD"], ["CLAUDE_ENV_FILE"]]);
});

test("the launcher takes the project folder as the proved rule does: the first agent variable set to a non-empty value, else the folder it runs in", async () => {
  const { projectDirVariables } = await import(pathToFileURL(join(repoRoot, launcherDir, agentVariablesScript)).href);
  const launcher = pathToFileURL(join(repoRoot, launcherDir, "pdd-kit.mjs")).href;
  const here = realpathSync(scratch("runs here"));
  // Each variable unset, empty, or set to a folder of its own, in every combination.
  let combinations: (string | undefined)[][] = [[]];
  for (const name of projectDirVariables as string[]) combinations = combinations.flatMap(prefix => [undefined, "", `/project/${name}`].map(value => [...prefix, value]));
  for (const values of combinations) {
    const env: Record<string, string> = { PATH: process.env.PATH ?? "" };
    (projectDirVariables as string[]).forEach((name, index) => { if (values[index] !== undefined) env[name] = values[index]; });
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", `process.stdout.write((await import(${JSON.stringify(launcher)})).projectDir)`], { cwd: here, encoding: "utf8", env });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, firstSet(values.map(value => value ?? ""), here), JSON.stringify(values));
  }
});

test("a new agent's plugin entry alone gives the launcher and the session hook its project-folder and env-file variables", { skip: posix ? false : "the hook writes sh exports on macOS and Linux" }, () => {
  const scripts = join(scratch("plugin root"), "scripts");
  mkdirSync(scripts);
  for (const script of ["pdd-kit.mjs", "session-env.mjs"]) copyFileSync(join(repoRoot, launcherDir, script), join(scripts, script));
  const fake = { root: "apps/fake-agent/.plugin-root", mcpLauncher: true, sessionHook: true, projectDirVariable: "FAKE_AGENT_PROJECT_DIR", envFileVariable: "FAKE_AGENT_ENV_FILE" };
  writeFileSync(join(scripts, agentVariablesScript), agentVariablesModule([...plugins, fake]));
  const home = scratch("install");
  mkdirSync(join(home, "bin"));
  writeFileSync(join(home, "bin", "pdd-kit"), `#!/bin/sh\n[ "$*" = "tool env --shell sh" ] || exit 9\necho "export FAKE_AGENT_RAN_IN='$PWD'"\n`);
  chmodSync(join(home, "bin", "pdd-kit"), 0o755);
  const project = scratch("project");
  const envFile = join(home, "env.sh");
  const result = spawnSync(process.execPath, [join(scripts, "session-env.mjs")], {
    cwd: scratch("elsewhere"),
    encoding: "utf8",
    env: { PATH: join(home, "bin"), FAKE_AGENT_PROJECT_DIR: project, FAKE_AGENT_ENV_FILE: envFile },
    timeout: 30_000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(envFile, "utf8"), `export FAKE_AGENT_RAN_IN='${project}'\n`);
});

test("the session hook writes to the env file the proved rule picks: the first of two set variables, and none when no variable is set", { skip: posix ? false : "the hook writes sh exports on macOS and Linux" }, () => {
  const scripts = join(scratch("plugin root"), "scripts");
  mkdirSync(scripts);
  for (const script of ["pdd-kit.mjs", "session-env.mjs"]) copyFileSync(join(repoRoot, launcherDir, script), join(scripts, script));
  // A second agent whose env-file variable comes after CLAUDE_ENV_FILE in the table.
  const fake = { root: "apps/fake-agent/.plugin-root", sessionHook: true, envFileVariable: "FAKE_AGENT_ENV_FILE" };
  writeFileSync(join(scripts, agentVariablesScript), agentVariablesModule([...plugins, fake]));
  const names = ["CLAUDE_ENV_FILE", "FAKE_AGENT_ENV_FILE"];
  const home = scratch("install");
  mkdirSync(join(home, "bin"));
  writeFileSync(join(home, "bin", "pdd-kit"), `#!/bin/sh\n[ "$*" = "tool env --shell sh" ] || exit 9\necho "export FROM_PDD_KIT=1"\n`);
  chmodSync(join(home, "bin", "pdd-kit"), 0o755);
  let combinations: (string | undefined)[][] = [[]];
  for (const name of names) combinations = combinations.flatMap(prefix => [undefined, "", name].map(value => [...prefix, value]));
  for (const values of combinations) {
    const files = scratch("env files");
    const paths = values.map(value => (value ? join(files, `${value}.sh`) : value));
    const env: Record<string, string> = { PATH: join(home, "bin") };
    names.forEach((name, index) => { if (paths[index] !== undefined) env[name] = paths[index]; });
    const result = spawnSync(process.execPath, [join(scripts, "session-env.mjs")], { cwd: scratch("project"), encoding: "utf8", env, timeout: 30_000 });
    assert.equal(result.status, 0, result.stderr);
    const chosen = firstSet(paths.map(path => path ?? ""), "");
    assert.deepEqual(readdirSync(files), chosen ? [basename(chosen)] : [], JSON.stringify(values));
    if (chosen) assert.equal(readFileSync(chosen, "utf8"), "export FROM_PDD_KIT=1\n");
  }
});

const claudeRoot = pluginDir(".claude-plugin/marketplace.json");

/** An installed pdd-kit whose entry script prints the words it got and its folder, or `stderr` and `status` when given. */
const writeProgressPrinter = (dir: string, { status = 0, stdout = true, stderr = "" } = {}) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, posix ? "pdd-kit" : "pdd-kit.cmd"), "");
  writeFileSync(
    join(dir, "pdd-kit.mjs"),
    `${stdout ? 'process.stdout.write([process.argv.slice(2).join(" "), process.cwd()].join("|") + "\\n");\n' : ""}process.stderr.write(${JSON.stringify(stderr)});\nprocess.exitCode = ${status};\n`,
  );
};

test("Claude Code: hooks.json keeps the session-start hook and names the /pdd-status mod, which ships in the plugin's hooks folder", () => {
  const hooks = readJson(`${claudeRoot}/hooks/hooks.json`);
  assert.deepEqual(Object.keys(hooks).sort(), ["hooks", "modules"]);
  // Claude Code takes one hooks module per plugin, relative to hooks/.
  assert.deepEqual(hooks.modules, ["./pdd-status.js"]);
  assert.ok(statSync(join(repoRoot, claudeRoot, "hooks", "pdd-status.js")).isFile());
});

/** Claude Code's /pdd-status mod, registered against a fake `$` that answers as Claude Code does in a terminal (`placed`) or in `claude -p`. */
const claudeMod = async (placed: boolean, run: (argv: string[]) => Promise<Json>) => {
  const { register } = await import(pathToFileURL(join(repoRoot, claudeRoot, "hooks", "pdd-status.js")).href);
  const handlers = new Map<string, (...args: any[]) => Promise<any>>();
  // Claude Code runs a command.run hook only for the command its matcher names, so each command's hook is kept by name.
  register((event: string, filterOrHandler: any, handler?: any) => handlers.set(handler !== undefined && typeof filterOrHandler?.command === "string" ? `${event}:${filterOrHandler.command}` : event, handler ?? filterOrHandler));
  const calls: Json[] = [];
  const $ = {
    plugin: { root: "/plugin root" },
    command: { register: async (spec: Json) => { calls.push({ register: spec }); } },
    process: {
      hookEnv: async () => ({ CLAUDE_PROJECT_DIR: "/project" }),
      run: async (argv: string[], init: Json) => { calls.push({ run: argv, init }); return run(argv); },
    },
    ui: {
      open: async (spec: Json) => { calls.push({ open: spec }); return { isPlaced: placed }; },
      invalidate: () => {},
      resolve: () => ({ Box: (props: Json) => ({ Box: props }), Text: (props: Json) => ({ Text: props.children.join("") }) }),
    },
  };
  return { handlers, calls, $ };
};

const paneTexts = (tree: Json): string[] => tree.Text !== undefined ? [tree.Text] : (tree.Box.children as Json[]).flatMap(paneTexts);

test("Claude Code's /pdd-status mod registers the command, and passes links or a number to scripts/pdd-status in the plugin folder with the session's variables", async () => {
  const { handlers, calls, $ } = await claudeMod(false, async () => ({ exitCode: 0, stdout: "refunds · 6% done\n", stderr: "" }));
  assert.equal(await handlers.get("session.start")!($, {}, async () => "started"), "started");
  assert.deepEqual(calls.shift(), { register: { name: "pdd-status", description: "Show where the verification run stands", argumentHint: "[links | <number>]" } });
  assert.deepEqual(calls.shift(), { register: { name: "pdd-graph", description: "Show the verification run as a graph of its steps", argumentHint: "[flow]" } });
  for (const [args, words] of [["", []], [" links ", ["links"]], ["3", ["3"]]] as const) {
    await handlers.get("command.run:pdd-status")!($, { args });
    assert.deepEqual(calls.shift(), { run: ["/plugin root/scripts/pdd-status", ...words], init: { cwd: "/plugin root", env: { CLAUDE_PROJECT_DIR: "/project" }, timeoutMs: 30000 } });
    calls.shift();
  }
});

test("Claude Code's /pdd-graph mod asks scripts/pdd-status for the graph, or the flow chart, and shows it in the same pane titled PDD graph", async () => {
  const pane = await claudeMod(true, async () => ({ exitCode: 0, stdout: "refunds · 6% done\n\n✓━━━● intent\n", stderr: "" }));
  for (const [args, words] of [["", ["graph"]], [" flow ", ["graph", "flow"]]] as const) {
    assert.deepEqual(await pane.handlers.get("command.run:pdd-graph")!(pane.$, { args }), {});
    assert.deepEqual(pane.calls.filter(call => call.run).at(-1)!.run, ["/plugin root/scripts/pdd-status", ...words]);
    assert.deepEqual(pane.calls.at(-1), { open: { id: "pdd-status", title: "PDD graph", focus: true, closeOnEscape: true, columns: 18 } });
  }
  const texts = paneTexts(await pane.handlers.get("ui.render")!(pane.$, { requestId: "pdd-status", props: { bodyColumns: 60 } }, async () => "another pane"));
  assert.match(texts.at(-1)!, /^Esc closes · \/pdd-status shows the checklist/);
});

test("Claude Code's /pdd-status mod shows what scripts/pdd-status prints in a pane that Esc closes, and as text for the person alone where no pane can open", async () => {
  const output = async () => ({ exitCode: 0, stdout: "refunds · 6% done\n\n● Plan   0 of 5 done\n", stderr: "" });
  const printed = await claudeMod(false, output);
  assert.deepEqual(await printed.handlers.get("command.run:pdd-status")!(printed.$, { args: "" }), { text: "refunds · 6% done\n\n● Plan   0 of 5 done", isTextDisplayOnly: true });
  const pane = await claudeMod(true, output);
  assert.deepEqual(await pane.handlers.get("command.run:pdd-status")!(pane.$, { args: "" }), {});
  // It asks for a dock as wide as the widest line; Claude Code gives at most 45% of the terminal.
  assert.deepEqual(pane.calls.at(-1), { open: { id: "pdd-status", title: "PDD status", focus: true, closeOnEscape: true, columns: 21 } });
  const render = pane.handlers.get("ui.render")!;
  const texts = paneTexts(await render(pane.$, { requestId: "pdd-status", props: { bodyColumns: 60 } }, async () => "another pane"));
  assert.deepEqual(texts.slice(0, 3), ["refunds · 6% done", " ", "● Plan   0 of 5 done"]);
  assert.match(texts.at(-1)!, /^Esc closes/);
  assert.equal(await render(pane.$, { requestId: "someone else's" }, async () => "another pane"), "another pane");
});

test("Claude Code's /pdd-status mod has pdd-kit fit the checklist again to a pane narrower than its widest line", async () => {
  const fitted = (argv: string[]) => argv.includes("--width") ? "fitted to 12" : "a line wider than twelve";
  const pane = await claudeMod(true, async (argv) => ({ exitCode: 0, stdout: `${fitted(argv)}\n`, stderr: "" }));
  await pane.handlers.get("command.run:pdd-status")!(pane.$, { args: "links" });
  const render = pane.handlers.get("ui.render")!;
  assert.deepEqual(paneTexts(await render(pane.$, { requestId: "pdd-status", props: { bodyColumns: 12 } }, async () => undefined))[0], "a line wider than twelve");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(pane.calls.filter((call) => call.run).map((call) => call.run.slice(1)), [["links"], ["links", "--width", "12"]]);
  assert.deepEqual(paneTexts(await render(pane.$, { requestId: "pdd-status", props: { bodyColumns: 12 } }, async () => undefined))[0], "fitted to 12");
  assert.equal(pane.calls.filter((call) => call.run).length, 2, "a pane already fitted to its width runs pdd-kit no more");
});

test("Claude Code: a late resize of the links checklist cannot replace the step just opened", async () => {
  const resize = Promise.withResolvers<Json>();
  const { handlers, $ } = await claudeMod(true, async argv => {
    if (argv.includes("--width")) return resize.promise;
    return { stdout: argv.includes("2") ? "step two" : "a checklist wider than twelve" };
  });
  const run = handlers.get("command.run:pdd-status")!;
  const render = () => handlers.get("ui.render")!($, { requestId: "pdd-status", props: { bodyColumns: 12 } });
  await run($, { args: "links" });
  await render();
  await run($, { args: "2" });
  resize.resolve({ stdout: "old list" });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(paneTexts(await render())[0], "step two");
});

test("Claude Code's /pdd-status mod says in one line when scripts/pdd-status can't start or prints nothing", async () => {
  for (const [run, expected] of [
    [async () => { throw new Error("spawn failed"); }, "PDD Kit can't show progress: Error: spawn failed"],
    [async () => ({ exitCode: 0, stdout: "\n", stderr: "" }), "PDD Kit can't show progress: it printed nothing."],
  ] as const) {
    const { handlers, $ } = await claudeMod(false, run);
    assert.deepEqual(await handlers.get("command.run:pdd-status")!($, { args: "" }), { text: expected, isTextDisplayOnly: true });
  }
});

const runPddStatus = (args: string[], path: string, project: string) =>
  spawnSync(process.execPath, [join(repoRoot, claudeRoot, "scripts", "pdd-status.mjs"), ...args], {
    cwd: scratch("plugin root"),
    encoding: "utf8",
    env: { SystemRoot: process.env.SystemRoot ?? "", ComSpec: process.env.ComSpec ?? "", PATH: path, CLAUDE_PROJECT_DIR: project },
    timeout: 30_000,
  });

test("Claude Code's scripts/pdd-status runs the checklist, the checklist with links, open <number>, or the graph in the project folder", () => {
  const bin = join(scratch("install"), "bin");
  writeProgressPrinter(bin);
  const project = scratch("project");
  for (const [args, words] of [
    [[], "tool progress show --format checklist"],
    [["links"], "tool progress show --format checklist --links"],
    [["12"], "tool progress open 12"],
    [["something"], "tool progress show --format checklist"],
    [["links", "--width", "40"], "tool progress show --format checklist --links --width 40"],
    [["3", "--width", "40"], "tool progress open 3 --width 40"],
    [["graph"], "tool progress show --format graph"],
    [["graph", "flow"], "tool progress show --format graph --drawing flow"],
    [["graph", "--width", "40"], "tool progress show --format graph --width 40"],
  ] as const) {
    const result = runPddStatus([...args], bin, project);
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, `${words}|${project}\n`, ""], args.join(" "));
  }
});

test("Claude Code's scripts/pdd-status prints pdd-kit's error, or one line when pdd-kit prints nothing or no absolute PATH folder has it", () => {
  const install = scratch("install");
  writeProgressPrinter(join(install, "refusing"), { status: 2, stdout: false, stderr: "There is no number 9: pdd-kit tool progress show --format checklist --links numbers 1 to 3.\n" });
  writeProgressPrinter(join(install, "silent"), { stdout: false });
  const project = scratch("project");
  writeProgressPrinter(project);
  for (const [path, expected] of [
    [join(install, "refusing"), "There is no number 9: pdd-kit tool progress show --format checklist --links numbers 1 to 3.\n"],
    [join(install, "silent"), "PDD Kit can't show progress: pdd-kit printed nothing.\n"],
    [[".", scratch("empty")].join(delimiter), "PDD Kit can't show progress: pdd-kit isn't in an absolute folder on PATH.\n"],
  ] as const) {
    const result = runPddStatus(["9"], path, project);
    assert.deepEqual([result.status, result.stdout, result.stderr], [0, expected, ""], path);
  }
});

test("Claude Code's scripts/pdd-status start script runs pdd-status.mjs with the Node in the first absolute PATH folder that has one, and says so without one", { skip: posix ? false : "Claude Code's mod runs the sh script on macOS and Linux" }, () => {
  const index = spawnSync("git", ["ls-files", "-s", "--", `${claudeRoot}/scripts/pdd-status`], { cwd: repoRoot, encoding: "utf8" }).stdout;
  assert.match(index, /^100755 /, "scripts/pdd-status is executable in git");
  const record = join(scratch("record"), "record.txt");
  const scripts = join(scratch("plugin root"), "scripts");
  mkdirSync(scripts);
  copyFileSync(join(repoRoot, claudeRoot, "scripts", "pdd-status"), join(scripts, "pdd-status"));
  writeFileSync(join(scripts, "pdd-status.mjs"), `import { appendFileSync } from "node:fs";\nappendFileSync(${JSON.stringify(record)}, [process.execPath, process.argv.slice(2).join(" ")].join("|") + "\\n");\n`);
  const project = plantedProject(record);
  const result = runStartScript(join(scripts, "pdd-status"), pathWithNode(), project, ["links"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(runs(record), [[nodeInOddFolder(), "links"]]);
  const withoutNode = runStartScript(join(scripts, "pdd-status"), [".", "bin"].join(delimiter), project);
  assert.deepEqual([withoutNode.status, withoutNode.stdout, withoutNode.stderr], [0, "PDD Kit can't show progress: Node.js isn't in an absolute folder on PATH.\n", ""]);
  assert.equal(runs(record).length, 1);
});

const copilotExtension = `${pluginDir(".github/plugin/marketplace.json")}/com.github.copilot/extensions/pdd-status`;

test("Copilot CLI: the plugin's extension declares /pdd-status, so Copilot starts it the first time the person runs the command", () => {
  // Copilot CLI 1.0.126's extension-manifest schema allows no other fields, and starts an extension without this file with every session.
  assert.deepEqual(readJson(`${copilotExtension}/extension.json`), {
    schemaVersion: 1,
    initialization: "module",
    commands: [{ name: "pdd-status", description: "Show where PDD Kit's verification run stands" }],
  });
  const extension = readFileSync(join(repoRoot, copilotExtension, "extension.mjs"), "utf8");
  assert.match(extension, /from "@microsoft\/copilot-sdk\/extension"/);
  assert.match(extension, /name: "pdd-status"/);
});

const checklistWithLinks = [
  "refunds · 19% done",
  "● Plan                                       1 of 5 done",
  "  ✓ What it should do, and how to check it   done · chat #1",
  "  ● Contracts written and checked            now · #2",
  "Decisions                                    1 answered",
  "  Which refunds count                        chat #3",
].join("\n");

/** Copilot CLI's /pdd-status with a fake pdd-kit, a log, and a picker that answers `pick`; returns what the person saw. */
const copilotStatus = async (args: string, { pick, failing = false, picker = true }: { pick?: (options: string[]) => string | null; failing?: boolean; picker?: boolean } = {}) => {
  const { pddStatus } = await import(pathToFileURL(join(repoRoot, copilotExtension, "status.mjs")).href);
  const seen: unknown[] = [];
  const run = (words: string[]) => {
    seen.push({ run: words.join(" ") });
    if (failing) return { ok: false, text: "pdd-kit failed" };
    if (words[0] === "open") return { ok: true, text: `chat of ${words[1]}` };
    if (words.includes("json")) return { ok: true, text: JSON.stringify({ opens: [{ number: 1, kind: "step", label: "What it should do, and how to check it", chat: true }, { number: 2, kind: "step", label: "Contracts written and checked", chat: false }, { number: 3, kind: "decision", label: "Which refunds count", chat: true }] }) };
    return { ok: true, text: words.includes("--links") ? checklistWithLinks : "refunds · 19% done" };
  };
  const log = async (text: string, level?: string) => { seen.push(level === undefined ? { log: text } : { log: text, level }); };
  const select = async (message: string, options: string[]) => { seen.push({ select: message, options }); return pick?.(options) ?? null; };
  await pddStatus(args, { run, log, ...picker ? { select } : {} });
  return seen;
};

test("Copilot CLI's /pdd-status prints the checklist, offers each row that opens in a picker, and prints the row picked", async () => {
  const options = ["1. What it should do, and how to check it · chat", "2. Contracts written and checked", "3. Which refunds count · chat"];
  const select = { select: "Open what happened at a step or answer? Esc closes.", options };
  assert.deepEqual(await copilotStatus("", { pick: (offered) => offered[1]! }), [
    { run: "show --format checklist" }, { log: "refunds · 19% done" },
    { run: "show --format json --links" }, select,
    { run: "open 2" }, { log: "chat of 2" },
  ]);
  assert.deepEqual(await copilotStatus("links"), [{ run: "show --format checklist --links" }, { log: checklistWithLinks }, { run: "show --format json --links" }, select]);
  assert.deepEqual(await copilotStatus("", { pick: () => " 3 " }), [
    { run: "show --format checklist" }, { log: "refunds · 19% done" },
    { run: "show --format json --links" }, select,
    { run: "open 3" }, { log: "chat of 3" },
  ]);
});

test("Copilot CLI checks the picked row's digest and shows the refusal when its number now opens another row", async () => {
  const { pddStatus } = await import(pathToFileURL(join(repoRoot, copilotExtension, "status.mjs")).href);
  const digest = "b".repeat(64);
  const opens = [
    { number: 1, kind: "step", label: "Contracts", chat: true, digest: "a".repeat(64) },
    { number: 2, kind: "decision", label: "Rounding", chat: false, digest },
  ];
  const logged: unknown[] = [];
  await pddStatus("links", {
    run(words: string[]) {
      if (words.includes("json")) return { ok: true, text: JSON.stringify({ opens }) };
      if (words[0] === "show") return { ok: true, text: "Contracts · chat #1\nRounding #2" };
      assert.deepEqual(words, ["open", "2", "--expect", digest]);
      return { ok: false, text: "The row changed. Pick again." };
    },
    select: () => "2. Rounding",
    log: (text: string, level?: string) => { logged.push([text, level]); },
  });
  assert.deepEqual(logged, [["Contracts · chat #1\nRounding #2", undefined], ["The row changed. Pick again.", "error"]]);
});

test("Copilot CLI's /pdd-status opens a number directly, shows no picker where Copilot can't draw one, and logs a failure as an error", async () => {
  assert.deepEqual(await copilotStatus("7"), [{ run: "open 7" }, { log: "chat of 7" }]);
  assert.deepEqual(await copilotStatus("", { picker: false }), [{ run: "show --format checklist" }, { log: "refunds · 19% done" }]);
  assert.deepEqual(await copilotStatus("", { failing: true }), [{ run: "show --format checklist" }, { log: "pdd-kit failed", level: "error" }]);
});

test("Droid: commands/pdd-status.md is a plain markdown command, not a script, whose first line is the menu's description", () => {
  const path = `${pluginDir(".factory-plugin/marketplace.json")}/commands/pdd-status.md`;
  // Droid 1.33.0 runs a command file with an execute bit as a script, whatever its name, and reads a plugin command's
  // description from a "# " first line, ignoring frontmatter.
  assert.equal(statSync(join(repoRoot, path)).mode & 0o111, 0);
  const index = spawnSync("git", ["ls-files", "-s", "--", path], { cwd: repoRoot, encoding: "utf8" }).stdout;
  assert.match(index, /^100644 /, `${path} is not executable in git`);
  assert.equal(readFileSync(join(repoRoot, path), "utf8").split("\n")[0], "# Show where the verification run stands");
});

/** The prompt each agent without a display of its own gives the model for /pdd-status, by the file that holds it. */
const statusPrompts = () => ({
  "apps/droid-plugin/.plugin-root/commands/pdd-status.md": readFileSync(join(repoRoot, "apps/droid-plugin/.plugin-root/commands/pdd-status.md"), "utf8"),
  "apps/gemini/.plugin-root/commands/pdd-status.toml": readFileSync(join(repoRoot, "apps/gemini/.plugin-root/commands/pdd-status.toml"), "utf8"),
  "apps/skills/.agent-only/pdd-status/SKILL.md": readFileSync(join(agentSkillsDir, "pdd-status", "SKILL.md"), "utf8"),
});

test("where the model shows /pdd-status, the command asks for pdd-kit's output exactly, the right command for links or a number, and one line when it fails", () => {
  for (const [file, prompt] of Object.entries(statusPrompts())) {
    for (const expected of [
      "- nothing: `pdd-kit tool progress show --format checklist`",
      "- a number, such as `3`: `pdd-kit tool progress open 3`",
      "- `links`: `pdd-kit tool progress show --format checklist --links`",
      "Reply with its output exactly, in one fenced `text` code block. Add nothing before or after it, and change nothing in it.",
      "If the command fails or prints nothing, reply with one plain line that says so, and nothing else.",
    ]) assert.ok(prompt.includes(expected), `${file} says: ${expected}`);
  }
});

const graphPrompts = () => ({
  "apps/droid-plugin/.plugin-root/commands/pdd-graph.md": readFileSync(join(repoRoot, "apps/droid-plugin/.plugin-root/commands/pdd-graph.md"), "utf8"),
  "apps/gemini/.plugin-root/commands/pdd-graph.toml": readFileSync(join(repoRoot, "apps/gemini/.plugin-root/commands/pdd-graph.toml"), "utf8"),
  "apps/skills/.agent-only/pdd-graph/SKILL.md": readFileSync(join(agentSkillsDir, "pdd-graph", "SKILL.md"), "utf8"),
});

test("where the model shows /pdd-graph, the command asks for pdd-kit's output exactly, the right command for the flow chart or Mermaid, and one line when it fails", () => {
  for (const [file, prompt] of Object.entries(graphPrompts())) {
    for (const expected of [
      "- nothing: `pdd-kit tool progress show --format graph`",
      "- `flow`: `pdd-kit tool progress show --format graph --drawing flow`",
      "- `mermaid`: `pdd-kit tool progress show --format mermaid`",
      "Reply with its output exactly, in one fenced code block: `mermaid` for `mermaid`, `text` otherwise. Add nothing before or after it, and change nothing in it.",
      "If the command fails or prints nothing, reply with one plain line that says so, and nothing else.",
    ]) assert.ok(prompt.includes(expected), `${file} says: ${expected}`);
  }
});

const claudeAvailable = spawnSync("claude", ["--version"], { encoding: "utf8" }).status === 0;

test("Claude Code accepts the plugin and its marketplace", { skip: claudeAvailable ? false : "claude isn't installed" }, () => {
  const home = temporary("pdd-kit-claude-home-");
  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: join(home, ".config"),
    XDG_DATA_HOME: join(home, ".local", "share"),
    XDG_CACHE_HOME: join(home, ".cache"),
    XDG_STATE_HOME: join(home, ".local", "state"),
    CLAUDE_CONFIG_DIR: join(home, ".claude"),
  };
  mkdirSync(env.CLAUDE_CONFIG_DIR, { recursive: true });
  for (const target of [claudeRoot, "."]) {
    const result = spawnSync("claude", ["plugin", "validate", target], { cwd: repoRoot, encoding: "utf8", env, timeout: 60_000 });
    assert.equal(result.status, 0, `claude plugin validate ${target}\n${result.stdout}\n${result.stderr}`);
    if (target === claudeRoot) {
      // The static read of the mod: it registers /pdd-status and answers it itself, with no model turn.
      assert.match(result.stdout, /modules: hooks\/pdd-status\.js/);
      assert.match(result.stdout, /\.\/pdd-status\.js answers its own command: command\.run\{command=pdd-status\}/);
    }
  }
});
