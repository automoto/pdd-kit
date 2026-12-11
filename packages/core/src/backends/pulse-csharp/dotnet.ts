import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { commandProgram, notOnPath, spawnProgram } from "../../program-launch.ts";
import { readDotnetSdks } from "../../readers/dotnet-sdks.ts";
import { realPathAsStored } from "../../workflows/lib/repository-paths.ts";
import { programOnPath } from "../path-program.ts";
import { toolsHome } from "../tools-home.ts";
import { dotnetSdkFolder, palcsSdkPin, sdkCliHome, sdkGlobalJson, sdkInstalledMark } from "./setup.ts";
import { printedTail } from "../../workflows/lib/printed-path.ts";

/** How to get the pinned SDK, for a refusal. */
export const sdkInstallHint = `install .NET SDK ${palcsSdkPin.version} exactly (pdd-setup does: it unpacks Microsoft's archive of that SDK, which ${palcsSdkPin.source} lists, into ${dotnetSdkFolder}, the folder pdd-kit takes it from, once the archive has the SHA-256 pdd-kit pins), or put a dotnet that has it on PATH`;

/** The folder pdd-setup installs the pinned SDK in (setup.ts's `dotnetSdkFolder`): its own in pdd-kit's tools folder. */
export const dotnetSdkHome = (env: NodeJS.ProcessEnv = process.env) => resolve(toolsHome(env), palcsSdkPin.tool, palcsSdkPin.version);

/**
 * What `program` runs with besides `env`: for the pinned folder's dotnet, DOTNET_ROOT on that folder, its CLI's home
 * inside it (`sdkCliHome`), and no logo, telemetry or first-run setup, so no other installation's SDKs or workloads mix in
 * and a fresh HOME sets nothing up; and TMPDIR as the real path of the temporary folder it names, since .NET opens that
 * folder for a named mutex refusing a link (as NuGet's restore does on macOS). Nothing for any other dotnet.
 */
export function dotnetEnv(program: string, env: NodeJS.ProcessEnv = process.env): Record<string, string> {
    const home = dotnetSdkHome(env);
    if (dirname(program) !== home) return {};
    const temporary = realTemporaryFolder(env);
    return { DOTNET_ROOT: home, DOTNET_CLI_HOME: join(home, sdkCliHome), DOTNET_NOLOGO: "1", DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_SKIP_FIRST_TIME_EXPERIENCE: "1", ...temporary === undefined ? {} : { TMPDIR: temporary } };
}

/** The real path of the temporary folder TMPDIR names, or undefined when it names none, where .NET takes its own. */
function realTemporaryFolder(env: NodeJS.ProcessEnv): string | undefined {
    if (!env.TMPDIR) return undefined;
    try {
        return realPathAsStored(env.TMPDIR);
    } catch {
        return undefined;
    }
}

type Ran = { code: number | null; stdout: string; stderr: string };
const run = (argv: readonly string[], cwd: string, env: NodeJS.ProcessEnv): Promise<Ran> => new Promise(done => {
    const file = commandProgram(argv[0]!, cwd, env);
    if (file === undefined) return done({ code: null, stdout: "", stderr: notOnPath(argv[0]!) });
    const child = spawnProgram(file, argv.slice(1), { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += String(chunk); });
    child.stderr.on("data", chunk => { stderr += String(chunk); });
    child.on("error", error => done({ code: null, stdout, stderr: `${stderr}${error.message}` }));
    child.on("close", code => done({ code, stdout, stderr }));
});

/**
 * The dotnet on PATH, from its absolute folders only, so a folder a command runs in can't put a dotnet of its own in its
 * place. It runs the user's own project, which selects its own SDK by its global.json. Throws when there is none.
 */
export function dotnetProgram(env: NodeJS.ProcessEnv = process.env): string {
    const program = programOnPath("dotnet", env);
    if (program === undefined) throw new Error(`dotnet isn't on PATH: ${sdkInstallHint}.`);
    return program;
}

/**
 * The tools folder's dotnet (`dotnetSdkHome`), when `dotnet --list-sdks` there, run with `dotnetEnv` and LC_ALL=C in
 * `cwd`, exits 0 and lists the pinned SDK, with no line it can't read; else undefined.
 */
async function pinnedDotnet(env: NodeJS.ProcessEnv, cwd: string): Promise<string | undefined> {
    const pinned = join(dotnetSdkHome(env), process.platform === "win32" ? "dotnet.exe" : "dotnet");
    // A folder an install left unfinished can list the SDK all the same: only one it finished counts (see setup.ts).
    if (!existsSync(pinned) || !existsSync(join(dotnetSdkHome(env), sdkInstalledMark))) return undefined;
    const listed = await run([pinned, "--list-sdks"], cwd, { ...env, ...dotnetEnv(pinned, env), LC_ALL: "C" });
    if (listed.code !== 0) return undefined;
    const sdks = readDotnetSdks(listed.stdout);
    return !sdks.unread.length && sdks.records.includes(palcsSdkPin.version) ? pinned : undefined;
}

/**
 * The tools folder's dotnet when it has the pinned SDK (see `pinnedDotnet`), asked in `cwd`, else undefined: the muxer
 * pdd-kit runs its own framework-dependent programs, such as palcs, through, so they run on the .NET runtime that folder
 * holds.
 */
export const pinnedDotnetProgram = (cwd: string, env: NodeJS.ProcessEnv = process.env) => pinnedDotnet(env, cwd);

const checked = new Map<string, Promise<string>>();

/**
 * The dotnet pdd-kit's own projects build with, checked to run exactly the pinned SDK in a project of pdd-kit's own: the
 * pinned folder's (`dotnetSdkHome`) when `dotnet --list-sdks` there lists that SDK, else the dotnet on PATH (see
 * `dotnetProgram`). In a folder holding only `sdkGlobalJson`, its `dotnet --version`, run with `dotnetEnv`, must print
 * the pinned version. Every .NET project pdd-kit builds itself (palcs's, the trust account's TrustMarkers, the il tool's
 * stock build) builds with this dotnet, `dotnetEnv` and that global.json. Throws, saying how to install the pinned SDK,
 * otherwise. A dotnet checked once isn't checked again.
 */
export function dotnetSdk(env: NodeJS.ProcessEnv = process.env): Promise<string> {
    const pinned = join(dotnetSdkHome(env), process.platform === "win32" ? "dotnet.exe" : "dotnet");
    const onPath = programOnPath("dotnet", env);
    // What else picks the SDK a dotnet runs: a check under other values of these says nothing of this one.
    const key = JSON.stringify([pinned, onPath ?? null, ...["DOTNET_ROOT", "DOTNET_ROOT_X64", "DOTNET_ROOT_ARM64", "DOTNET_ROOT_X86", "DOTNET_MULTILEVEL_LOOKUP"].map(name => env[name] ?? null)]);
    const known = checked.get(key);
    if (known !== undefined) return known;
    const check = (async () => {
        const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-dotnet-sdk-"));
        try {
            const program = await pinnedDotnet(env, scratch) ?? dotnetProgram(env);
            await writeFile(join(scratch, "global.json"), sdkGlobalJson);
            const version = await run([program, "--version"], scratch, { ...env, ...dotnetEnv(program, env) });
            const reported = version.stdout.trim();
            if (version.code === 0 && reported === palcsSdkPin.version) return program;
            const said = version.code === 0 ? `runs SDK ${printedTail(reported) || "(nothing)"}` : `can't run it: ${printedTail((version.stdout + version.stderr).trim().split("\n").slice(-2).join(" "))}`;
            throw new Error(`pdd-kit's own .NET projects build with .NET SDK ${palcsSdkPin.version} exactly, and ${program}, under a global.json that pins it, ${said}: ${sdkInstallHint}.`);
        } finally {
            await rm(scratch, { recursive: true, force: true });
        }
    })();
    checked.set(key, check);
    check.catch(() => checked.delete(key));
    return check;
}

/** The SDK `dotnet --version` reports in `folder`, as the project there selects it by its own global.json; for the record. */
export async function projectSdk(program: string, folder: string, env: NodeJS.ProcessEnv = process.env): Promise<string> {
    const version = await run([program, "--version"], folder, env);
    return version.code === 0 && version.stdout.trim() ? printedTail(version.stdout.trim()) : `unknown (dotnet --version exited ${version.code ?? "without starting"})`;
}
