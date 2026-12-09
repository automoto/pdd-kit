import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { childEnv, launchFile, notOnPath } from "../../program-launch.ts";
import { programOnPath } from "../path-program.ts";
import { palcsSdkPin, sdkGlobalJson } from "./setup.ts";

/** How to get the pinned SDK, for a refusal. */
export const sdkInstallHint = `install .NET SDK ${palcsSdkPin.version} exactly (pdd-setup does: https://dot.net/v1/dotnet-install.sh --version ${palcsSdkPin.version}) and put its dotnet on PATH`;

type Ran = { code: number | null; stdout: string; stderr: string };
const run = (argv: readonly string[], cwd: string, env: NodeJS.ProcessEnv): Promise<Ran> => new Promise(done => {
    const childEnvironment = childEnv(env);
    const file = launchFile(argv[0]!, childEnvironment);
    if (file === undefined) return done({ code: null, stdout: "", stderr: notOnPath(argv[0]!) });
    const child = spawn(file, argv.slice(1), { cwd, env: childEnvironment, stdio: ["ignore", "pipe", "pipe"] });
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

const checked = new Map<string, Promise<string>>();

/**
 * The dotnet on PATH (see `dotnetProgram`), checked to run exactly the pinned SDK in a project of pdd-kit's own: in a
 * folder holding only `sdkGlobalJson`, `dotnet --version` must print the pinned version. Every .NET project pdd-kit
 * builds itself (palcs's, the trust account's TrustMarkers, the il tool's stock build) builds with this dotnet and that
 * global.json. Throws, saying how to install the pinned SDK, otherwise. A dotnet checked once isn't checked again.
 */
export function dotnetSdk(env: NodeJS.ProcessEnv = process.env): Promise<string> {
    let program: string;
    try {
        program = dotnetProgram(env);
    } catch (error) {
        return Promise.reject(error);
    }
    // What else picks the SDK a dotnet runs: a check under other values of these says nothing of this one.
    const key = JSON.stringify([program, ...["DOTNET_ROOT", "DOTNET_ROOT_X64", "DOTNET_ROOT_ARM64", "DOTNET_ROOT_X86", "DOTNET_MULTILEVEL_LOOKUP"].map(name => env[name] ?? null)]);
    const known = checked.get(key);
    if (known !== undefined) return known;
    const check = (async () => {
        const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-dotnet-sdk-"));
        try {
            await writeFile(join(scratch, "global.json"), sdkGlobalJson);
            const version = await run([program, "--version"], scratch, env);
            const reported = version.stdout.trim();
            if (version.code === 0 && reported === palcsSdkPin.version) return program;
            const said = version.code === 0 ? `runs SDK ${reported || "(nothing)"}` : `can't run it: ${(version.stdout + version.stderr).trim().split("\n").slice(-2).join(" ")}`;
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
    return version.code === 0 && version.stdout.trim() ? version.stdout.trim() : `unknown (dotnet --version exited ${version.code ?? "without starting"})`;
}
