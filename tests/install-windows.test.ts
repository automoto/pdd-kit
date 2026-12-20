import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, cpSync, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readlinkSync, readSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { platformName } from "../packages/core/src/backends/verus/platform-rules.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";

// install.ps1 puts its command folder on the user's PATH in the registry, so these tests run only on throwaway CI machines.
const skip = process.platform !== "win32" || !process.env.CI ? "install.ps1 runs on Windows, and these tests on CI only" : false;

const repo = fileURLToPath(new URL("..", import.meta.url));
// The long form of the temporary folder (not C:\Users\RUNNER~1\…), the form PowerShell resolves paths to.
const scratch = realpathSync.native(temporary("pdd-kit-install-ps1-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const web = "https://github.com/githubnext/pdd-kit/releases";
const api = "https://api.github.com/repos/githubnext/pdd-kit/releases";
const fakeHttp = String.raw`
function Invoke-WebRequest {
  [CmdletBinding()]
  param([switch] $UseBasicParsing, [string] $Uri, [string] $Method = 'Get', [string] $OutFile)
  [IO.File]::AppendAllText($env:CALLS, $Method.ToUpperInvariant() + " $Uri" + [Environment]::NewLine)
  if (-not $UseBasicParsing) { throw 'Expected -UseBasicParsing' }
  if ($Method -eq 'Head' -and $Uri -ceq '${web}/latest') {
    if ($env:HEAD_FAILS -or -not $env:LATEST) { throw 'HEAD failed' }
    $url = if ($env:REDIRECT) { [uri]$env:REDIRECT } else { [uri]"${web}/tag/$env:LATEST" }
    $base = if ($PSVersionTable.PSEdition -eq 'Core') { @{ RequestMessage = @{ RequestUri = $url } } } else { @{ ResponseUri = $url } }
    return @{ StatusCode = 200; BaseResponse = $base }
  }
  if ($Method -ne 'Get' -or $Uri -cnotmatch '^https://github\.com/githubnext/pdd-kit/releases/download/([^/]+)/([^/]+)$') { throw "Unexpected request: $Uri" }
  [IO.File]::Copy((Join-Path (Join-Path $env:RELEASES $Matches[1]) $Matches[2]), $OutFile)
}
class ApiFailure : System.Exception {
  [object] $Response
  ApiFailure([int] $status) { $this.Response = @{ StatusCode = $status } }
}
function Invoke-RestMethod {
  [CmdletBinding()]
  param([switch] $UseBasicParsing, [string] $Uri, [hashtable] $Headers, [int] $MaximumRedirection = -1)
  $auth = ''
  if ($Headers) {
    Write-Verbose 'Unexpected header logging'
    $auth = switch -CaseSensitive ($Headers.Authorization) {
      'Bearer example-primary' { ' primary' }
      'Bearer example-secondary' { ' secondary' }
      default { ' unexpected' }
    }
  }
  [IO.File]::AppendAllText($env:CALLS, "GET $Uri$auth" + [Environment]::NewLine)
  if (-not $UseBasicParsing -or $MaximumRedirection -ne 0 -or $env:LOOKUP_FAILS) { throw 'API request failed' }
  if ($Headers -and $env:AUTH_STATUS) { throw [ApiFailure]::new($env:AUTH_STATUS) }
  if ($Uri -ceq '${api}/latest') {
    if ($env:LATEST_STATUS) { throw [ApiFailure]::new($env:LATEST_STATUS) }
    if ($env:LATEST_NO_TAG) { return [pscustomobject]@{} }
    if (-not $env:LATEST) { throw [ApiFailure]::new(404) }
    return [pscustomobject]@{ tag_name = $env:LATEST }
  }
  if ($Uri -ceq '${api}?per_page=100') {
    $body = ('{"releases":' + $env:RELEASE_LIST + '}') | ConvertFrom-Json -ErrorAction Stop
    return ,$body.releases
  }
  throw "Unexpected request: $Uri"
}
`;

const fakeScript = `
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [name, ...args] = process.argv.slice(2);
appendFileSync(process.env.CALLS, [name, ...args].join(" ") + "\\n");
if (name === "gh") {
  if (process.env.GH_HOST !== "github.com") { appendFileSync(process.env.CALLS, "gh ran for GH_HOST=" + process.env.GH_HOST + "\\n"); process.exit(3); }
  if (args.join(" ") === "auth token --hostname github.com") process.exit(process.env.GH_SIGNED_OUT ? 1 : 0);
  if (args[0] !== "attestation" || args[1] !== "verify" || process.env.GH_OLD) process.exit(1);
  if (args.includes("--help")) console.log("      --bundle string\\n      --cert-identity string");
  else if (process.env.ATTESTATION_FAILS) { console.error("No matching certificate"); process.exit(1); }
  else console.error("Loaded digest");
}
// With HOLD_AND_FAIL set, npm ci leaves a process whose current folder is the copy it readies, and fails. Windows removes
// no folder a process is in, so the installer can't remove the copy. A denying ACL wouldn't do: a process with the restore
// privilege enabled, as Git Bash enables it for every program it starts, removes the file anyway. The process writes its
// id to the file $HOLD_AND_FAIL names once it is running there.
if (name === "npm" && args.includes("ci") && process.env.HOLD_AND_FAIL) {
  const prefix = args[args.indexOf("--prefix") + 1];
  const hold = "require('node:fs').writeFileSync(process.argv[1], String(process.pid)); setInterval(() => {}, 1 << 30);";
  spawn(process.execPath, ["-e", hold, process.env.HOLD_AND_FAIL], { cwd: prefix, detached: true, stdio: "ignore", windowsHide: true }).unref();
  const pause = new Int32Array(new SharedArrayBuffer(4));
  for (const until = Date.now() + 60000; !existsSync(process.env.HOLD_AND_FAIL) && Date.now() < until;) Atomics.wait(pause, 0, 0, 50);
  process.exit(1);
}
if (name === "npm" && args.includes("ensure")) {
  if (process.env.NATIVE_FAILS) { console.error("Load errors: ERR_DLOPEN_FAILED"); process.exit(1); }
  console.error("PDD Kit's native module loads.");
}
if (name === "npm" && args.includes("ci")) {
  console.log("added 12 packages in 1s");
  if (process.env.NPM_WARNING) console.error("npm warn " + process.env.NPM_WARNING);
  const prefix = args[args.indexOf("--prefix") + 1];
  mkdirSync(join(prefix, "node_modules", "@githubnext"), { recursive: true });
  writeFileSync(join(prefix, "node_modules", ".package-lock.json"), "{}");
  // npm links a workspace package with a junction, which holds the full path of the folder it was made in.
  const link = join(prefix, "node_modules", "@githubnext", "pdd-kit-core");
  if (!existsSync(link)) symlinkSync(join(prefix, "packages", "core"), link, "junction");
}
`;

/** A PDD Kit whose command records its version and arguments. */
function fakePddKit(dir: string, version: string) {
  for (const folder of ["bin", "scripts", join("packages", "natives"), join("packages", "core")]) mkdirSync(join(dir, folder), { recursive: true });
  writeFileSync(join(dir, "packages", "core", "package.json"), `{ "name": "@githubnext/pdd-kit-core" }\n`);
  writeFileSync(join(dir, "package.json"), `{\n  "name": "@githubnext/pdd-kit",\n  "version": "${version}",\n  "type": "module"\n}\n`);
  writeFileSync(join(dir, "package-lock.json"), "{}\n");
  writeFileSync(join(dir, "packages", "natives", "package.json"), "{}\n");
  writeFileSync(
    join(dir, "bin", "pdd-kit.mjs"),
    // Like PDD Kit's command, it needs its core package through node_modules once npm has installed the dependencies.
    `import { appendFileSync, existsSync } from "node:fs";
if (existsSync(new URL("../node_modules", import.meta.url)) && !existsSync(new URL("../node_modules/@githubnext/pdd-kit-core/package.json", import.meta.url))) { console.error("Cannot find package '@githubnext/pdd-kit-core'"); process.exit(1); }
appendFileSync(process.env.CALLS, ["pdd-kit ${version}", ...process.argv.slice(2)].join(" ") + "\\n");
if (process.argv[2] === "--version" && process.env.CLI_FAILS) { console.error("Unsupported Node.js runtime"); process.exit(1); }
console.log("pdd-kit ${version}", ...process.argv.slice(2));
if (process.argv[2] === "setup") {
  if (process.env.SETUP_FAILS) { console.error("Could not set up Claude Code."); process.exit(2); }
  console.log("setup mode:", process.env.PDD_KIT_INSTALL);
}
`,
  );
  cpSync(join(repo, "scripts", "install.ps1"), join(dir, "scripts", "install.ps1"));
  cpSync(join(repo, "scripts", "install.cmd"), join(dir, "scripts", "install.cmd"));
  for (const file of ["installed-copy.ts", "copy-plan.ts"]) cpSync(join(repo, "packages", "setup", "src", file), join(dir, "packages", "setup", "src", file));
}

/** Runs the .cmd file `file` with `args` through cmd.exe, as a prompt does: the path quoted, and each argument with a space. */
const runCmd = (file: string, args: string[], options: { cwd?: string; env: NodeJS.ProcessEnv }) =>
  spawnSync(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", `""${file}" ${args.map(arg => (/\s/.test(arg) ? `"${arg}"` : arg)).join(" ")}"`], {
    ...options,
    encoding: "utf8",
    windowsVerbatimArguments: true,
    timeout: 300_000,
  });

/** Where `program` is on this machine's PATH: the tests' own PATH leaves out PowerShell 7's folder. */
const onPath = (program: string) => spawnSync("where.exe", [program], { encoding: "utf8" }).stdout.split(/\r?\n/)[0]!.trim();

const powershell = (command: string) => spawnSync("powershell.exe", ["-NoProfile", "-Command", command], { encoding: "utf8" });

/** The releases API's list of releases, newest first: each tag, and whether it is a prerelease. */
function releaseList(...releases: [string, boolean][]) {
  return JSON.stringify(releases.map(([tag, prerelease]) => ({ tag_name: tag, draft: false, prerelease })));
}

let worlds = 0;
function world({ checkoutName = "pdd-kit", latest = "v0.3.0", previous = "0.2.0", gh = true, bundle = true } = {}) {
  const root = join(scratch, `world-${worlds++}`);
  // A home whose path has a space and letters outside ASCII, as many Windows profiles do.
  const home = join(root, "home Ñ é");
  const bin = join(root, "fakebin");
  const localAppData = join(home, "AppData", "Local");
  const checkout = join(root, checkoutName);
  const releases = join(root, "releases");
  for (const dir of [home, bin, localAppData, releases]) mkdirSync(dir, { recursive: true });
  fakePddKit(checkout, "0.1.0");
  for (const tag of [previous, latest]) {
    const version = tag.replace(/^v/, "");
    const unpacked = join(root, `unpacked-${version}`, "pdd-kit");
    fakePddKit(unpacked, version);
    const folder = join(releases, tag);
    mkdirSync(folder);
    const names = ["win32-x64", "win32-arm64"].map(platform => `pdd-kit-${version}-${platform}.zip`);
    for (const name of names) powershell(`Compress-Archive -Path '${unpacked}' -DestinationPath '${join(folder, name)}'`);
    if (bundle) {
      const name = `pdd-kit-${version}-provenance.sigstore.json`;
      writeFileSync(join(folder, name), JSON.stringify({ tag }));
      names.push(name);
    }
    writeFileSync(join(folder, "SHA256SUMS"), names.map(name => `${fileDigest(join(folder, name))}  ${name}\n`).join(""));
  }
  const fake = join(root, "fake.mjs");
  writeFileSync(fake, fakeScript);
  // A node.exe that says it runs on another processor, as one on Windows on ARM64 does: the installer picks the build by it.
  const archPreload = join(root, "node-arch.cjs");
  writeFileSync(archPreload, `
if (process.env.GH_TOKEN || process.env.GITHUB_TOKEN) process.exit(42);
if (process.env.FAKE_NODE_ARCH === "fail") {
  if (process.execArgv.includes("process.arch")) { process.stdout.write("arm64\\n"); process.exit(3); }
} else if (process.env.FAKE_NODE_ARCH) Object.defineProperty(process, "arch", { value: process.env.FAKE_NODE_ARCH });
if (process.env.FAKE_NODE_VERSION) Object.defineProperty(process.versions, "node", { value: process.env.FAKE_NODE_VERSION });
`);
  for (const name of gh ? ["gh", "npm"] : ["npm"]) writeFileSync(join(bin, `${name}.cmd`), `@node "${fake}" ${name} %*\r\n`);
  const calls = join(root, "calls.log");
  const system = join(process.env.SystemRoot ?? "C:\\Windows", "System32");
  const env = (extra: Record<string, string> = {}) => ({
    SystemRoot: process.env.SystemRoot ?? "C:\\Windows",
    ComSpec: process.env.ComSpec ?? join(system, "cmd.exe"),
    PATHEXT: process.env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD",
    TEMP: root,
    TMP: root,
    USERPROFILE: home,
    LOCALAPPDATA: localAppData,
    PATH: [bin, dirname(process.execPath), system, join(system, "WindowsPowerShell", "v1.0")].join(";"),
    // PSModulePath as the programs a pwsh session starts have it, PowerShell 7's module folders first: CI runs these
    // tests from pwsh, and Windows PowerShell must install all the same.
    ...(process.env.PSModulePath ? { PSModulePath: process.env.PSModulePath } : {}),
    CALLS: calls,
    RELEASES: releases,
    LATEST: latest,
    RELEASE_LIST: releaseList([latest, false], [previous, previous.includes("-")]),
    // Every node the installer starts runs on x64 unless a test says otherwise, whatever the runner's processor.
    NODE_OPTIONS: `--require ${JSON.stringify(archPreload)}`,
    FAKE_NODE_ARCH: "x64",
    ...extra,
  });
  const result = (spawned: ReturnType<typeof spawnSync>) => ({ status: spawned.status, out: `${spawned.stdout}${spawned.stderr}` });
  const command = join(localAppData, "pdd-kit", "bin", "pdd-kit.cmd");
  const script = join(root, "install.ps1");
  const source = readFileSync(join(repo, "scripts", "install.ps1"), "utf8");
  const start = source.indexOf("Set-StrictMode");
  assert.notEqual(start, -1);
  writeFileSync(script, source.slice(0, start) + fakeHttp + source.slice(start));
  cpSync(script, join(checkout, "scripts", "install.ps1"));
  const block = join(root, "install-as-block.ps1");
  writeFileSync(block, `$env:PDD_KIT_INSTALL = 'old'\r\n& ([scriptblock]::Create((Get-Content -Raw -LiteralPath '${script}'))) -Agents claude\r\n[Console]::Out.WriteLine("mode after: $env:PDD_KIT_INSTALL")\r\nexit $LASTEXITCODE\r\n`);
  return {
    root,
    home,
    checkout,
    releases,
    command,
    app: join(home, ".pdd-kit", "app"),
    calls: () => (existsSync(calls) ? readFileSync(calls, "utf8").trim().split(/\r?\n/) : []),
    /** install.ps1 run as a downloaded file, outside any checkout. */
    ps1: (args: string[] = [], extra: Record<string, string> = {}, shell = "powershell.exe") =>
      result(spawnSync(onPath(shell), ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, ...args], { cwd: root, env: env(extra), encoding: "utf8", timeout: 300_000 })),
    /** install.ps1 run as a script block with -Agents claude, in Windows PowerShell or in PowerShell 7 (pwsh.exe). */
    asBlock: (shell: string) => result(spawnSync(onPath(shell), ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", block], { cwd: root, env: env(), encoding: "utf8", timeout: 300_000 })),
    /** install.cmd run from the checkout. */
    cmd: (args: string[] = []) => result(runCmd(join(checkout, "scripts", "install.cmd"), args, { env: env() })),
    pddKit: (cwd: string, path: string, ...args: string[]) =>
      runCmd(command, args, { cwd, env: { ...env(), PATH: path } }).stdout.trim(),
    env,
    /** The environment that makes every node.exe the installer starts say it runs on processor `arch`. */
    nodeArch: (arch: string) => ({ FAKE_NODE_ARCH: arch }),
  };
}

/** The user's PATH as the registry holds it, `KIND|TEXT` with its %VARIABLES% unexpanded, or "" when it has none. */
const readUserPath = () =>
  powershell("$k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment'); if ($k -and $null -ne $k.GetValue('Path')) { [Console]::Out.Write($k.GetValueKind('Path').ToString() + '|' + $k.GetValue('Path', '', 'DoNotExpandEnvironmentNames')) }").stdout;

const writeUserPath = (kindAndText: string) => {
  const [kind, ...text] = kindAndText.split("|");
  spawnSync("powershell.exe", ["-NoProfile", "-Command", "$k = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment'); if ($env:PATH_KIND) { $k.SetValue('Path', $env:PATH_TEXT, $env:PATH_KIND) } else { $k.DeleteValue('Path', $false) }"], {
    env: { ...process.env, PATH_KIND: kind ?? "", PATH_TEXT: text.join("|") },
  });
};

if (!skip) {
  const original = readUserPath();
  after(() => writeUserPath(original));
}

const nodePath = () => [dirname(process.execPath), join(process.env.SystemRoot ?? "C:\\Windows", "System32")].join(";");

test("installs the latest release, puts the command first on the user's PATH, and runs pdd-kit setup", { skip }, () => {
  const w = world();
  const { status, out } = w.ps1();
  assert.equal(status, 0, out);
  const record = JSON.parse(readFileSync(join(w.app, ".pdd-kit-installer"), "utf8")) as { files: Record<string, string> };
  assert.equal(record.files["bin/pdd-kit.mjs"], `sha256:${createHash("sha256").update(readFileSync(join(w.app, "bin", "pdd-kit.mjs"))).digest("hex")}`);
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.3.0 --version");
  assert.equal(readUserPath().split("|").slice(1).join("|").split(";")[0], dirname(w.command));
  assert.ok(w.calls().includes("pdd-kit 0.3.0 setup"), w.calls().join("\n"));
  assert.ok(w.calls().some(call => call.includes(" ensure --workspace @githubnext/pdd-kit-natives")), w.calls().join("\n"));
  assert.match(out, /^Open a new terminal to use pdd-kit\.\r?\npdd-kit 0\.3\.0 setup\r?\nsetup mode: 1\r?\n$/);
  const downloads = w.calls().filter(call => call.startsWith("GET "));
  assert.deepEqual(downloads, [
    `GET ${web}/download/v0.3.0/SHA256SUMS`,
    `GET ${web}/download/v0.3.0/pdd-kit-0.3.0-win32-x64.zip`,
    `GET ${web}/download/v0.3.0/pdd-kit-0.3.0-provenance.sigstore.json`,
  ]);
  assert.ok(!w.calls().some(call => /^gh (auth|api|release) /.test(call)), w.calls().join("\n"));
});

test("installs the win32-arm64 release on an ARM64 machine", { skip }, () => {
  const w = world();
  const { status, out } = w.ps1(["-Verbose"], w.nodeArch("arm64"));
  assert.equal(status, 0, out);
  assert.match(out, /Installing PDD Kit v0\.3\.0 \(win32-arm64\)/);
  assert.match(out, /Downloading .*pdd-kit-0\.3\.0-win32-arm64\.zip/);
  assert.match(out, /Loaded digest/);
  assert.match(out, /added 12 packages/);
  assert.match(out, /PDD Kit's native module loads\./);
  assert.match(out, /setup mode: verbose/);
  assert.doesNotMatch(out, /uninstall/);
  assert.ok(w.calls().includes(`GET ${web}/download/v0.3.0/pdd-kit-0.3.0-win32-arm64.zip`), w.calls().join("\n"));
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.3.0 --version");
});

for (const shell of ["powershell.exe", "pwsh.exe"]) {
  test(`run as a script block in ${shell}, it downloads publicly and runs setup with node`, { skip }, () => {
    const w = world();
    const { status, out } = w.asBlock(shell);
    assert.equal(status, 0, out);
    assert.deepEqual(w.calls().slice(0, 2), [`HEAD ${web}/latest`, `GET ${web}/download/v0.3.0/SHA256SUMS`]);
    assert.ok(w.calls().includes("pdd-kit 0.3.0 setup --agents claude"), w.calls().join("\n"));
    assert.match(out, /setup mode: 1\r?\nmode after: old/);
  });
}

for (const shell of ["powershell.exe", "pwsh.exe"]) {
  test(`in ${shell}, a failed install exits non-zero in every form, and with iex leaves the session running`, { skip }, () => {
    const w = world();
    // No Node.js on PATH: the installer stops at once.
    const noNode = {
      PATH: [join(process.env.SystemRoot ?? "C:\\Windows", "System32"), join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0")].join(";"),
      GH_TOKEN: "example-primary", GITHUB_TOKEN: "example-secondary",
    };
    const script = join(w.root, "install.ps1");
    const run = (command: string) => spawnSync(onPath(shell), ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command], { cwd: w.root, env: w.env(noNode), encoding: "utf8", timeout: 300_000 });
    const asFile = spawnSync(onPath(shell), ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Minimal"], { cwd: w.root, env: w.env(noNode), encoding: "utf8", timeout: 300_000 });
    const asBlock = run(`& ([scriptblock]::Create((Get-Content -Raw -LiteralPath '${script}'))) -Minimal`);
    const withIex = run(`Get-Content -Raw -LiteralPath '${script}' | Invoke-Expression`);
    for (const [form, ran] of [["-File", asFile], ["a script block", asBlock], ["iex", withIex]] as const) {
      assert.notEqual(ran.status, 0, `${form}: ${ran.stdout}${ran.stderr}`);
      assert.match(`${ran.stdout}${ran.stderr}`, /PDD Kit needs Node\.js/, form);
    }
    const stays = run(`try { Get-Content -Raw -LiteralPath '${script}' | Invoke-Expression } catch { }; if ($env:GH_TOKEN -ceq 'example-primary' -and $env:GITHUB_TOKEN -ceq 'example-secondary') { 'still here' }`);
    assert.match(stays.stdout, /still here/, `${stays.stdout}${stays.stderr}`);
  });
}

for (const shell of ["powershell.exe", "pwsh.exe"]) {
  test(`in ${shell}, refuses a release whose archive has an entry outside its folder, and writes nothing outside it`, { skip }, () => {
    const w = world();
    const archive = join(w.releases, "v0.3.0", "pdd-kit-0.3.0-win32-x64.zip");
    // An entry named ../escape.txt, which would land beside the folder the installer unpacks into.
    const crafted = powershell(
      `Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem; $z = [IO.Compression.ZipFile]::Open('${archive}', 'Update'); $w = New-Object IO.StreamWriter($z.CreateEntry('../escape.txt').Open()); $w.Write('escaped'); $w.Close(); $z.Dispose()`,
    );
    assert.equal(crafted.status, 0, crafted.stderr);
    writeFileSync(join(w.releases, "v0.3.0", "SHA256SUMS"), `${createHash("sha256").update(readFileSync(archive)).digest("hex")}  pdd-kit-0.3.0-win32-x64.zip\n`);
    const { status, out } = w.ps1(["-Minimal"], {}, shell);
    assert.equal(status, 1, out);
    assert.match(out, /Could not unpack pdd-kit-0\.3\.0-win32-x64\.zip/);
    assert.deepEqual(readdirSync(dirname(w.app)).filter(name => name !== "app" && !name.startsWith("app.new-")), []);
    assert.ok(!existsSync(w.app));
  });
}

test("with a gh too old to check build provenance it explains how to check it before setup's summary", { skip }, () => {
  const w = world();
  const { status, out } = w.ps1([], { GH_OLD: "1" });
  assert.equal(status, 0, out);
  // PowerShell may wrap a warning at the console's width, so whitespace doesn't count.
  const squeezed = (text: string) => text.replace(/\s+/g, "");
  const warning = squeezed("pdd-kit-0.3.0-win32-x64.zip's build provenance wasn't checked, because this gh can't check it (gh attestation verify --cert-identity needs gh 2.52 or later); it was checked only against its SHA-256 in release v0.3.0's SHA256SUMS. To check build provenance, see https://github.com/githubnext/pdd-kit/blob/main/docs/reference/verifying-your-install.md#check-a-release-download");
  assert.equal(squeezed(out).split(warning).length - 1, 1, out);
  assert.match(out, /setup mode: 1\r?\n$/);
  assert.ok(!w.calls().some(call => /^gh attestation verify .*\.zip /.test(call)), w.calls().join("\n"));
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.3.0 --version");
});

test("iex installs a public release without gh or the API and leaves the session running", { skip }, () => {
  const w = world({ gh: false });
  const run = spawnSync(onPath("powershell.exe"), ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "Get-Content -Raw -LiteralPath ./install.ps1 | iex; 'still here'"], {
    cwd: w.root, env: w.env({ LOOKUP_FAILS: "1" }), encoding: "utf8", timeout: 300_000,
  });
  const out = `${run.stdout}${run.stderr}`;
  assert.equal(run.status, 0, out);
  assert.match(out, /still here/);
  assert.match(out.replace(/\s+/g, ""), /buildprovenancewasn'tchecked.*verifying-your-install\.md#check-a-release-download/);
  assert.doesNotMatch(out, /gh auth|sign in/);
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.3.0 --version");
  assert.ok(!w.calls().some(call => call.startsWith(`GET ${api}`) || call.startsWith("gh ")), w.calls().join("\n"));
});

test("a listed attestation bundle must download, match its SHA-256 and verify, even with cached credentials", { skip }, () => {
  const w = world();
  const bundle = join(w.releases, "v0.3.0", "pdd-kit-0.3.0-provenance.sigstore.json");
  const failed = w.ps1(["-Minimal"], { ATTESTATION_FAILS: "1" });
  assert.equal(failed.status, 1, failed.out);
  assert.match(failed.out, /No matching certificate/);
  assert.match(failed.out, /has no build provenance .*attestation bundle/);
  writeFileSync(bundle, "changed");
  const changed = w.ps1(["-Minimal"]);
  assert.equal(changed.status, 1, changed.out);
  assert.match(changed.out, /provenance\.sigstore\.json does not match its SHA-256/);
  rmSync(bundle);
  const missing = w.ps1(["-Minimal"]);
  assert.equal(missing.status, 1, missing.out);
  assert.match(missing.out, /Could not download pdd-kit-0\.3\.0-provenance\.sigstore\.json/);
  assert.ok(!w.calls().some(call => /^(gh auth|npm) /.test(call)), w.calls().join("\n"));
  assert.ok(!existsSync(w.app));
});

test("a legacy release without a bundle requires verification when gh holds a login, otherwise it warns", { skip }, () => {
  const w = world({ bundle: false });
  const failed = w.ps1(["-Minimal"], { ATTESTATION_FAILS: "1" });
  assert.equal(failed.status, 1, failed.out);
  assert.match(failed.out, /has no build provenance/);
  assert.ok(w.calls().some(call => call.startsWith("gh attestation verify ") && call.endsWith("release.yml@refs/tags/v0.3.0")), w.calls().join("\n"));
  assert.ok(!existsSync(w.app));
  const signedOut = w.ps1(["-Minimal"], { GH_SIGNED_OUT: "1" });
  assert.equal(signedOut.status, 0, signedOut.out);
  assert.match(signedOut.out.replace(/\s+/g, ""), /noattestationbundle.*verifying-your-install\.md#check-a-release-download/);
  assert.doesNotMatch(signedOut.out, /gh auth login/);
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.3.0 --version");
});

test("a script block isolates children from tokens and restores the session's GitHub environment", { skip }, () => {
  const w = world();
  const block = join(w.root, "gh-host-block.ps1");
  writeFileSync(block, `& ([scriptblock]::Create((Get-Content -Raw -LiteralPath ./install.ps1))) -Verbose
if ($env:GH_TOKEN -cne 'example-primary' -or $env:GITHUB_TOKEN -cne 'example-secondary') { throw 'Tokens not restored' }
[Console]::Out.WriteLine("GH_HOST after: $env:GH_HOST")
exit $LASTEXITCODE
`);
  const env = w.env({ GH_HOST: "elsewhere.example", GH_TOKEN: "example-primary", GITHUB_TOKEN: "example-secondary" });
  const ran = spawnSync(onPath("powershell.exe"), ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", block], { cwd: w.root, env, encoding: "utf8", timeout: 300_000 });
  assert.equal(ran.status, 0, `${ran.stdout}${ran.stderr}`);
  assert.match(ran.stdout, /GH_HOST after: elsewhere\.example/);
  assert.doesNotMatch(`${ran.stdout}${ran.stderr}`, /example-(primary|secondary)/);
  assert.ok(w.calls().includes("pdd-kit 0.3.0 setup"), w.calls().join("\n"));
  assert.ok(!w.calls().some(call => call.startsWith("gh ran for GH_HOST=")), w.calls().join("\n"));
  assert.ok(w.calls().some(call => /^gh attestation verify .*pdd-kit-0\.3\.0-win32-x64\.zip -R githubnext\/pdd-kit --cert-identity https:\/\/github\.com\/githubnext\/pdd-kit\/\.github\/workflows\/release\.yml@refs\/tags\/v0\.3\.0 --bundle .*pdd-kit-0\.3\.0-provenance\.sigstore\.json$/.test(call)), w.calls().join("\n"));
});

test("refuses a release file whose SHA-256 doesn't match SHA256SUMS, and keeps the installed PDD Kit", { skip }, () => {
  const w = world();
  assert.equal(w.ps1(["-Version", "0.2.0"]).status, 0);
  writeFileSync(join(w.releases, "v0.3.0", "SHA256SUMS"), `${"0".repeat(64)}  pdd-kit-0.3.0-win32-x64.zip\n`);
  const { status, out } = w.ps1();
  assert.equal(status, 1);
  assert.match(out, /does not match its SHA-256/);
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.2.0 --version");
});

test("on both Windows processors a release is built for, install.ps1 and install.cmd ask for the archive the platform rule names, and refuse it before unpacking when its SHA-256 doesn't match SHA256SUMS", { skip }, () => {
  for (const arch of ["x64", "arm64"]) {
    for (const via of ["install.ps1", "install.cmd"]) {
      const w = world();
      const file = `pdd-kit-0.3.0-${platformName("win32", arch, false)}.zip`;
      writeFileSync(join(w.releases, "v0.3.0", "SHA256SUMS"), `${"0".repeat(64)}  ${file}\n`);
      // install.cmd beside the downloaded install.ps1, outside any checkout, runs that installer.
      cpSync(join(repo, "scripts", "install.cmd"), join(w.root, "install.cmd"));
      const cmd = () => runCmd(join(w.root, "install.cmd"), ["-Minimal"], { cwd: w.root, env: w.env(w.nodeArch(arch)) });
      const { status, out } = via === "install.ps1" ? w.ps1(["-Minimal"], w.nodeArch(arch)) : (ran => ({ status: ran.status, out: `${ran.stdout}${ran.stderr}` }))(cmd());
      assert.equal(status, 1, `${via} ${arch}: ${out}`);
      assert.ok(out.replace(/\r?\n/g, " ").includes(`${file} does not match its SHA-256 in release v0.3.0's SHA256SUMS. Nothing was installed.`), `${via} ${arch}: ${out}`);
      assert.deepEqual(w.calls(), [`HEAD ${web}/latest`, `GET ${web}/download/v0.3.0/SHA256SUMS`, `GET ${web}/download/v0.3.0/${file}`], `${via} ${arch}`);
      assert.ok(!existsSync(w.app), `${via} ${arch}`);
    }
  }
});

test("a release whose command cannot start with this Node.js leaves the previous command working", { skip }, () => {
  const w = world();
  assert.equal(w.ps1(["-Minimal", "-Version", "0.2.0"]).status, 0);
  const { status, out } = w.ps1(["-Minimal"], { CLI_FAILS: "1" });
  assert.equal(status, 1, out);
  assert.match(out, /Unsupported Node\.js runtime/);
  assert.match(out, /PDD Kit v0\.3\.0 could not start with this Node\.js\. PDD Kit is as it was before this run\./);
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.2.0 --version");
});

test("an update removes only the files the installer put in the copy it replaces, and names the ones it keeps", { skip }, () => {
  const w = world();
  assert.equal(w.ps1(["-Version", "0.2.0", "-Minimal"]).status, 0);
  writeFileSync(join(w.app, "notes.md"), "mine\n");
  const { status, out } = w.ps1(["-Minimal"]);
  assert.equal(status, 0, out);
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.3.0 --version");
  const aside = readdirSync(dirname(w.app)).filter(name => name !== "app");
  assert.equal(aside.length, 1, aside.join(" "));
  const old = join(dirname(w.app), aside[0]!, "app");
  assert.deepEqual(readdirSync(old), ["notes.md"]);
  assert.equal(readFileSync(join(old, "notes.md"), "utf8"), "mine\n");
  assert.match(out, /Kept .+app, with files the installer didn't put there\. Remove what you don't need with Remove-Item -Recurse -Force <path>:\r?\n  .+notes\.md/);
  assert.ok(!existsSync(join(w.app, "notes.md")));
});

test("refuses a ~/.pdd-kit/app that is a junction, and removes nothing through it", { skip }, () => {
  const w = world();
  assert.equal(w.ps1(["-Minimal"]).status, 0);
  const moved = join(w.root, "moved-app");
  renameSync(w.app, moved);
  assert.equal(powershell(`New-Item -ItemType Junction -Path '${w.app}' -Target '${moved}' | Out-Null`).status, 0);
  const { status, out } = w.ps1(["-Minimal"]);
  assert.equal(status, 1);
  assert.match(out, /exists and this installer did not create it/);
  assert.ok(existsSync(join(moved, "bin", "pdd-kit.mjs")) && existsSync(join(moved, ".pdd-kit-installer")));
});

test("refuses a ~/.pdd-kit that is a junction, and puts nothing in the folder it points to", { skip }, () => {
  const w = world();
  const elsewhere = join(w.root, "elsewhere");
  mkdirSync(elsewhere);
  assert.equal(powershell(`New-Item -ItemType Junction -Path '${dirname(w.app)}' -Target '${elsewhere}' | Out-Null`).status, 0);
  const { status, out } = w.ps1(["-Minimal"]);
  assert.equal(status, 1);
  assert.match(out, /\.pdd-kit is a link, or not a folder, so the installer won't put PDD Kit in it/);
  assert.deepEqual(readdirSync(elsewhere), []);
});

/** The SHA-256 of the regular file at `path`, read through the one open file that is checked to be regular. */
function fileDigest(path: string): string {
  const fd = openSync(path, "r");
  try {
    assert.ok(fstatSync(fd).isFile(), `${path} is a regular file`);
    return createHash("sha256").update(readFileSync(fd)).digest("hex");
  } finally {
    closeSync(fd);
  }
}

/**
 * Every file, folder and link in `folder`, with what each file holds and where each link points, to tell a folder left
 * exactly as it was. Each entry is typed by lstat, so the walk never goes through a junction.
 */
function tree(folder: string): string[] {
  const lines: string[] = [];
  const visit = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const stat = lstatSync(path);
      if (stat.isSymbolicLink()) {
        lines.push(`${path} -> ${readlinkSync(path)}`);
      } else if (stat.isDirectory()) {
        lines.push(path);
        visit(path);
      } else {
        lines.push(`${path} ${fileDigest(path)}`);
      }
    }
  };
  visit(folder);
  return lines.sort();
}

for (const shell of ["powershell.exe", "pwsh.exe"]) {
  test(`in ${shell}, stops when the installed copy can't move aside: readies nothing, and leaves that copy as it was`, { skip }, () => {
    const w = world();
    assert.equal(w.ps1(["-Version", "0.2.0", "-Minimal"], {}, shell).status, 0);
    const before = tree(w.app);
    const calls = w.calls().length;
    // Windows doesn't move a folder that is a program's current folder: here, this test's.
    const here = process.cwd();
    process.chdir(w.app);
    try {
      const { status, out } = w.ps1(["-Minimal"], {}, shell);
      assert.equal(status, 1, out);
      assert.match(out, /Could not move the installed PDD Kit in .+ aside: .+ Nothing was replaced\./);
      assert.ok(!w.calls().slice(calls).some(call => / ci /.test(call)), w.calls().join("\n"));
    } finally {
      process.chdir(here);
    }
    assert.deepEqual(tree(w.app), before);
    assert.deepEqual(readdirSync(dirname(w.app)), ["app"]);
  });

  test(`in ${shell}, says where the installed copy is when putting it back fails too`, { skip }, () => {
    const w = world();
    assert.equal(w.ps1(["-Version", "0.2.0", "-Minimal"], {}, shell).status, 0);
    const before = tree(w.app);
    const holder = join(w.root, "holder.pid");
    // The process the stand-in npm leaves keeps the pipes it inherits open, so the installer writes to a file here: through
    // a pipe, the run would last until that process ends.
    const fd = openSync(join(w.root, "rollback.log"), "w+");
    try {
      const { status } = spawnSync(onPath(shell), ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(w.root, "install.ps1"), "-Minimal"], { cwd: w.root, env: w.env({ HOLD_AND_FAIL: holder }), stdio: ["ignore", fd, fd], timeout: 300_000 });
      // Read back through the same open file, from its start.
      const written = Buffer.alloc(fstatSync(fd).size);
      readSync(fd, written, 0, written.length, 0);
      const out = written.toString("utf8");
      assert.equal(status, 1, out);
      const aside = readdirSync(dirname(w.app)).filter(name => name.startsWith("app.old-"));
      assert.equal(aside.length, 1, out);
      const old = join(dirname(w.app), aside[0]!, "app");
      assert.match(out, /Installing PDD Kit's dependencies failed; .+ Putting the previous PDD Kit back failed too: .+ It is in .+; move its app folder to .+ yourself\./s);
      assert.deepEqual(tree(old).map(line => line.replace(old, w.app)), before);
    } finally {
      closeSync(fd);
      // The process the stand-in npm left, by the id it wrote once it ran; none when it never ran, and the file is empty.
      const pid = Number(readFileSync(holder, { encoding: "utf8", flag: "a+" }));
      // It may have ended on its own already (ESRCH), which leaves nothing to stop.
      if (pid > 0) {
        try {
          process.kill(pid);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
        }
      }
    }
  });
}

test("installs the newest prerelease while there is no stable release, and says it is one", { skip }, () => {
  const w = world();
  const { status, out } = w.ps1(["-Minimal"], { LATEST: "", RELEASE_LIST: releaseList(["v0.3.0", true], ["v0.2.0", true]) });
  assert.equal(status, 0, out);
  assert.match(out, /githubnext\/pdd-kit has no stable release yet, so this installs its newest prerelease, v0\.3\.0\./);
  assert.doesNotMatch(out, /Not Found/);
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.3.0 --version");
  assert.deepEqual(w.calls().slice(0, 3), [`HEAD ${web}/latest`, `GET ${api}/latest`, `GET ${api}?per_page=100`]);
});

test("-Version keeps a legacy tag; the next install gets GitHub's latest stable release, even at a lower version", { skip }, () => {
  const w = world({ previous: "v0.1.0-alpha.3", latest: "0.0.1" });
  const legacy = w.ps1(["-Minimal", "-Version", "v0.1.0-alpha.3"], { LOOKUP_FAILS: "1", GH_SIGNED_OUT: "1" });
  assert.equal(legacy.status, 0, legacy.out);
  assert.ok(!w.calls().some(call => call.startsWith("HEAD ") || call.startsWith(`GET ${api}`)), w.calls().join("\n"));
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.1.0-alpha.3 --version");
  const stable = w.ps1(["-Minimal"], { RELEASE_LIST: releaseList(["v0.1.0-alpha.3", true]) });
  assert.equal(stable.status, 0, stable.out);
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.0.1 --version");
  const verified = w.calls().filter(call => call.startsWith("gh attestation verify ") && !call.includes("--help"));
  assert.deepEqual(verified.map(call => call.split(" --cert-identity ")[1]?.split(" --bundle ")[0]), [
    "https://github.com/githubnext/pdd-kit/.github/workflows/release.yml@refs/tags/v0.1.0-alpha.3",
    "https://github.com/githubnext/pdd-kit/.github/workflows/release.yml@refs/tags/0.0.1",
  ]);
});

test("-Prerelease installs the newest release, and never with -Version", { skip }, () => {
  const w = world({ previous: "0.0.1", latest: "0.0.2-rc.1" });
  const { status, out } = w.ps1(["-Minimal", "-Prerelease"], { LATEST: "0.0.1", RELEASE_LIST: releaseList(["tools-lean", true], ["0.0.2-rc.1", true]) });
  assert.equal(status, 0, out);
  assert.match(out, /0\.0\.2-rc\.1, the newest release of githubnext\/pdd-kit, is a prerelease\./);
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.0.2-rc.1 --version");
  assert.equal(w.calls()[0], `GET ${api}?per_page=100`);
  const both = w.ps1(["-Prerelease", "-Version", "0.0.1"]);
  assert.equal(both.status, 2);
  assert.match(both.out, /-Version names one release, so it takes no -Prerelease/);
});

test("only the project's latest release redirect can replace a public API lookup", { skip }, () => {
  const w = world();
  for (const extra of [{ HEAD_FAILS: "1" }, { REDIRECT: "https://example.org/githubnext/pdd-kit/releases/tag/0.2.0" }, { REDIRECT: "https://github.com/another/pdd-kit/releases/tag/0.2.0" }] as Record<string, string>[]) {
    const { status, out } = w.ps1(["-DryRun"], extra);
    assert.equal(status, 0, out);
    assert.match(out, /from release v0\.3\.0/);
    assert.deepEqual(w.calls().slice(-2), [`HEAD ${web}/latest`, `GET ${api}/latest`]);
  }
});

test("only API metadata gets a token, preferring GH_TOKEN over GITHUB_TOKEN and rejecting control characters", { skip }, () => {
  const w = world();
  const tokens = { GH_TOKEN: "example-primary", GITHUB_TOKEN: "example-secondary" };
  const cases: [string[], Record<string, string>, string[]][] = [
    [[], tokens, [`HEAD ${web}/latest`]],
    [["-Version", "0.2.0"], tokens, []],
    [["-Prerelease"], tokens, [`GET ${api}?per_page=100 primary`]],
    [[], { GITHUB_TOKEN: "example-secondary", HEAD_FAILS: "1" }, [`HEAD ${web}/latest`, `GET ${api}/latest secondary`]],
    [["-Prerelease"], { GH_TOKEN: "example-primary\r\ninvalid" }, [`GET ${api}?per_page=100`]],
  ];
  for (const [args, env, expected] of cases) {
    const before = w.calls().length;
    const { status, out } = w.ps1(["-DryRun", "-Verbose", ...args], env);
    assert.equal(status, 0, out);
    assert.deepEqual(w.calls().slice(before), expected);
    assert.doesNotMatch(out, /example-(primary|secondary)|Unexpected header logging/);
  }
});

test("a failed token retries anonymously before deciding whether a stable release exists", { skip }, () => {
  const w = world();
  for (const code of ["401", "403", "404", "429", "302"]) {
    const before = w.calls().length;
    const { status, out } = w.ps1(["-DryRun"], { GH_TOKEN: "example-primary", HEAD_FAILS: "1", AUTH_STATUS: code });
    assert.equal(status, 0, out);
    assert.match(out, /from release v0\.3\.0/);
    assert.deepEqual(w.calls().slice(before), [`HEAD ${web}/latest`, `GET ${api}/latest primary`, `GET ${api}/latest`]);
    assert.doesNotMatch(out, /example-primary|sign in|prerelease/);
  }
});

test("a rate limit is not a missing stable release or a reason to sign in", { skip }, () => {
  const w = world();
  const { status, out } = w.ps1([], { HEAD_FAILS: "1", LATEST_STATUS: "429" });
  assert.equal(status, 1, out);
  assert.match(out, /HTTP 429/);
  assert.match(out, /-Version TAG/);
  assert.doesNotMatch(out, /gh auth|sign in|prerelease/);
  assert.deepEqual(w.calls(), [`HEAD ${web}/latest`, `GET ${api}/latest`]);
});

test("stops when the releases can't be looked up, never taking that for no stable release", { skip }, () => {
  const w = world();
  for (const extra of [{ LATEST: "", RELEASE_LIST: "<html>" }, { LATEST: "", RELEASE_LIST: '{"message":"Bad credentials"}' }, { HEAD_FAILS: "1", LOOKUP_FAILS: "1" }] as Record<string, string>[]) {
    const { status, out } = w.ps1(["-Minimal"], extra);
    assert.equal(status, 1, out);
    assert.match(out, /Could not look up the releases of githubnext\/pdd-kit\./);
    assert.doesNotMatch(out, /prerelease/);
  }
  const empty = w.ps1(["-Minimal"], { LATEST: "", RELEASE_LIST: "[]" });
  assert.equal(empty.status, 1, empty.out);
  assert.match(empty.out, /githubnext\/pdd-kit has no release to install yet\./);
  assert.ok(!w.calls().some(call => call.includes("/download/") || call.startsWith("gh ")), w.calls().join("\n"));
});

test("a 200 answer with no release tag, or an odd one, stops the install, never taking it for no stable release", { skip }, () => {
  const w = world();
  for (const extra of [{ LATEST: "", LATEST_NO_TAG: "1" }, { LATEST: "v0.3.0/../x" }, { LATEST: "0.0.0" }, { LATEST: "0.0.1-rc..1" }, { REDIRECT: `${web}/tag/v0.3.0?other=1` }] as Record<string, string>[]) {
    const { status, out } = w.ps1(["-Minimal"], { ...extra, RELEASE_LIST: releaseList(["v0.4.0", true]) });
    assert.equal(status, 1, out);
    assert.match(out, /The release of githubnext\/pdd-kit to install has no release tag, such as 0\.0\.1, so nothing was installed\./);
    assert.doesNotMatch(out, /prerelease|\.\.\//);
  }
});

test("stops before any release request when node.exe can't say which processor it runs on, even after printing one", { skip }, () => {
  const w = world();
  const { status, out } = w.ps1(["-Minimal"], w.nodeArch("fail"));
  assert.equal(status, 1, out);
  assert.match(out.replace(/\r?\n/g, " "), /Could not ask .*node\.exe which processor it runs on \(node -p process\.arch failed\), so nothing was installed\./);
  assert.deepEqual(w.calls(), []);
  assert.ok(!existsSync(w.app));
});

test("refuses a machine no release is built for before it downloads anything, and names the platforms that have one", { skip }, () => {
  const w = world();
  const { status, out } = w.ps1(["-Minimal"], w.nodeArch("ia32"));
  assert.equal(status, 1, out);
  assert.ok(
    out.replace(/\r?\n/g, " ").includes("No release of PDD Kit is built for this machine (Windows, with a node.exe for ia32), so nothing was installed. Releases are built for darwin-x64, darwin-arm64, linux-x64, linux-arm64, linux-x64-musl, linux-arm64-musl, win32-x64 and win32-arm64. To build PDD Kit from source here, see https://github.com/githubnext/pdd-kit/blob/main/CONTRIBUTING.md."),
    out,
  );
  assert.deepEqual(w.calls(), []);
  assert.ok(!existsSync(dirname(w.app)), out);
});

test("says a release that has no build for this machine has none, and installs nothing", { skip }, () => {
  const w = world();
  const sums = join(w.releases, "v0.3.0", "SHA256SUMS");
  writeFileSync(sums, readFileSync(sums, "utf8").split("\n").filter(line => !line.includes("win32-arm64")).join("\n"));
  const { status, out } = w.ps1(["-Minimal"], w.nodeArch("arm64"));
  assert.equal(status, 1, out);
  assert.match(out, /Release v0\.3\.0 has no build for this machine \(win32-arm64\), so nothing was installed\./);
  assert.deepEqual(w.calls(), [`HEAD ${web}/latest`, `GET ${web}/download/v0.3.0/SHA256SUMS`]);
  assert.ok(!existsSync(w.app));
});

test("a missing pinned release stops after the exact public download, without asking for a login", { skip }, () => {
  const w = world();
  const { status, out } = w.ps1(["-Version", "v0.2.0"]);
  assert.equal(status, 1, out);
  assert.match(out, /Could not download SHA256SUMS from release v0\.2\.0/);
  assert.doesNotMatch(out, /gh auth|sign in/);
  assert.deepEqual(w.calls(), [`GET ${web}/download/v0.2.0/SHA256SUMS`]);
  assert.ok(!existsSync(w.app));
});

test("takes only a release tag from -Version", { skip }, () => {
  const w = world();
  for (const tag of ["0.0.0", "v0.0.0", "00.0.1", "vv0.0.1", "0.0.1-rc..1", "0.0.1+build", "v0.2;x"]) {
    const { status, out } = w.ps1(["-Version", tag]);
    assert.equal(status, 2, tag);
    assert.match(out, /-Version takes a release tag, such as 0\.0\.1/);
  }
  assert.deepEqual(w.calls(), []);
});

test("-Minimal sets up no agent, and refuses -Agents", { skip }, () => {
  const w = world();
  const { status, out } = w.ps1(["-Minimal"]);
  assert.equal(status, 0, out);
  assert.match(out, /PDD Kit installed\. To set up your coding agents, run: pdd-kit setup\r?\n$/);
  assert.doesNotMatch(out, /uninstall|added 12 packages|native module loads/);
  assert.ok(!w.calls().some(call => call.includes(" setup")), w.calls().join("\n"));
  assert.equal(w.ps1(["-Minimal", "-Agents", "claude"]).status, 2);
});

test("-DryRun downloads and changes nothing", { skip }, () => {
  const w = world();
  const { status, out } = w.ps1(["-DryRun"]);
  assert.equal(status, 0, out);
  assert.match(out, /would download pdd-kit-0\.3\.0-win32-x64\.zip/);
  assert.match(out, /would run: pdd-kit setup --dry-run/);
  assert.match(out, /Dry run: nothing changed/);
  assert.doesNotMatch(out, /PDD Kit installed/);
  assert.deepEqual(w.calls(), [`HEAD ${web}/latest`]);
  assert.ok(!existsSync(w.app) && !existsSync(w.command));
});

test("quiet installs still show warnings and failures and preserve setup's exit code", { skip }, () => {
  const w = world();
  const native = w.ps1([], { NATIVE_FAILS: "1", NPM_WARNING: "update npm" });
  assert.equal(native.status, 1, native.out);
  assert.match(native.out, /npm warn update npm/);
  assert.match(native.out, /Load errors: ERR_DLOPEN_FAILED/);
  assert.ok(!existsSync(w.app));
  const setup = w.ps1([], { SETUP_FAILS: "1" });
  assert.equal(setup.status, 2, setup.out);
  assert.match(setup.out, /Could not set up Claude Code\./);
  assert.doesNotMatch(setup.out, /installed|uninstall/);
});

test("install.cmd installs the checkout it belongs to, and passes verbosity and a comma-separated agent list to setup", { skip }, () => {
  const w = world();
  const { status, out } = w.cmd(["-Verbose", "-Agents", "claude,pi"]);
  assert.equal(status, 0, out);
  assert.match(out, /setup mode: verbose/);
  assert.ok(w.calls().includes("pdd-kit 0.1.0 setup --agents claude,pi"), w.calls().join("\n"));
  assert.ok(!existsSync(w.app));
});

test("the command takes node.exe only from an absolute PATH folder, never the project's", { skip }, () => {
  const w = world();
  assert.equal(w.ps1(["-Minimal"]).status, 0);
  const project = join(w.root, "project");
  mkdirSync(join(project, "tools"), { recursive: true });
  // A node.exe that is not Node.js: whoami prints the account name, or refuses the arguments.
  const planted = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "whoami.exe");
  cpSync(planted, join(project, "node.exe"));
  cpSync(planted, join(project, "tools", "node.exe"));
  // A relative PATH entry first, and Node.js's folder with a trailing backslash, as Node.js's installer writes it.
  const path = ["tools", ".", `${dirname(process.execPath)}\\`, join(process.env.SystemRoot ?? "C:\\Windows", "System32")].join(";");
  assert.equal(w.pddKit(project, path, "--version"), "pdd-kit 0.3.0 --version");
});

test("the command runs a PDD Kit whose path holds characters outside the console's code page", { skip }, () => {
  const w = world({ checkoutName: "pdd-kit-\u00fc-\u65e5\u672c" });
  assert.equal(w.cmd(["-Minimal"]).status, 0);
  assert.equal(w.pddKit(w.root, nodePath(), "--version"), "pdd-kit 0.1.0 --version");
});

test("keeps a PATH entry that was there, with the PATH's kind and %VARIABLES%", { skip }, () => {
  const w = world();
  const mine = `ExpandString|%USERPROFILE%\\keep-me;${dirname(w.command)}`;
  writeUserPath(mine);
  const { status, out } = w.ps1(["-Minimal"]);
  assert.equal(status, 0, out);
  assert.doesNotMatch(out, /Adding .* to your PATH/);
  assert.equal(readUserPath(), mine);
});

test("leaves alone a pdd-kit command it did not write", { skip }, () => {
  const w = world();
  mkdirSync(dirname(w.command), { recursive: true });
  writeFileSync(w.command, "@echo mine\r\n");
  const { status, out } = w.ps1(["-Minimal"]);
  assert.equal(status, 1);
  assert.match(out, /this installer did not write it/);
  assert.equal(readFileSync(w.command, "utf8"), "@echo mine\r\n");
  assert.ok(!existsSync(w.app));
  assert.deepEqual(w.calls(), []);
});

test("a user-owned launcher script stops an upgrade before replacing the app", { skip }, () => {
  const w = world();
  assert.equal(w.ps1(["-Minimal", "-Version", "0.2.0"]).status, 0);
  const marker = join(w.app, ".pdd-kit-installer");
  const before = readFileSync(marker, "utf8");
  const launcher = join(dirname(w.command), "pdd-kit.mjs");
  writeFileSync(launcher, "user command");
  const start = w.calls().length;
  const { status, out } = w.ps1(["-Minimal"]);
  assert.equal(status, 1, out);
  assert.equal(readFileSync(launcher, "utf8"), "user command");
  assert.equal(readFileSync(marker, "utf8"), before);
  assert.equal(JSON.parse(readFileSync(join(w.app, "package.json"), "utf8")).version, "0.2.0");
  assert.equal(w.calls().length, start);
});

test("accepts a capable Node.js reporting 24.14.1 and stops before lookup when TypeScript is disabled", { skip }, () => {
  const w = world();
  const capable = w.ps1(["-DryRun", "-Version", "0.2.0"], { FAKE_NODE_VERSION: "24.14.1" });
  assert.equal(capable.status, 0, capable.out);
  const disabled = w.ps1(["-DryRun"], { NODE_OPTIONS: "--no-experimental-strip-types" });
  assert.equal(disabled.status, 1, disabled.out);
  assert.match(disabled.out, /PDD Kit needs Node\.js .*TypeScript/);
  assert.deepEqual(w.calls(), []);
});
