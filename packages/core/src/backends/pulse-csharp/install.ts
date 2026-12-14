import { constants } from "node:fs";
import { access, lstat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import { openBelow } from "../../progress/project-files.ts";
import { splitOutput } from "../../readers/fstar-rules.ts";
import { printedPath } from "../../workflows/lib/printed-path.ts";
import { runProcess } from "../../workflows/lib/processes.ts";
import { containedFolder } from "../contained-writes.ts";
import { pinnedToolHome, platformOf, ToolInstallStop, toolsHome } from "../install.ts";
import { writeNewFile } from "../new-file.ts";
import { fstarReleases, type FStarPlatform } from "../pulse-c/toolchain.ts";
import { fileSha256, verifierText, verifierTool } from "../verifier-archives.ts";
import { checkoutHome, configuredArchive, palcsDotnet } from "./palcs.ts";
import { dotnetRuntimePin, palcsCheckout, palcsFStar, palcsPaths, palcsPin, palcsSdkPin } from "./setup.ts";

const file = (path: string) => lstat(path).then(info => info.isFile(), () => false);

export const palcsTool = verifierTool(palcsPin.tool, palcsPin.version, async dir => {
    const paths = palcsPaths(dir, true);
    const build = JSON.parse(await verifierText(dir, "pdd-kit-build.json"));
    if (build.builtWith?.[palcsSdkPin.tool] !== palcsSdkPin.version || !Array.isArray(build.uses)) return false;
    const requires = (tool: string, version: string) => build.uses.some((use: { tool?: string; version?: string }) => use?.tool === tool && use.version === version);
    if (!requires("fstar", palcsFStar.commit) || !requires(dotnetRuntimePin.tool, dotnetRuntimePin.version)) return false;
    const files = [
        paths.palcsDll, paths.annotations,
        ...["Pal.Compiler.dll", "Microsoft.CodeAnalysis.dll", "Microsoft.CodeAnalysis.CSharp.dll", "palcs.runtimeconfig.json", "palcs.deps.json"].map(name => join(dir, "palcs", name)),
        join(paths.library, "Pulse.Lib.CSharp.Arith.fst"), join(paths.libraryCache, "Pulse.Lib.CSharp.Arith.fst.checked"),
    ];
    return (await Promise.all(files.map(file))).every(Boolean);
});

async function checkedFStar(dir: string, digest: string | undefined, signal: AbortSignal): Promise<boolean> {
    const fstar = resolve(dir, "bin", "fstar.exe");
    const z3 = join(dir, "lib", "fstar", `z3-${palcsFStar.z3}`, "bin", "z3");
    if (!digest || !await file(fstar) || !await file(z3)) return false;
    try {
        if ((await verifierText(dir, "version.txt")).trimEnd() !== palcsFStar.commit) return false;
        await access(z3, constants.X_OK);
        if (await fileSha256(z3) !== digest) return false;
    } catch {
        return false;
    }
    const version = await runProcess([fstar, "--version"], { cwd: dir, signal, timeoutMs: 60_000, env: { ...process.env, LC_ALL: "C" } });
    signal.throwIfAborted();
    return version.exit_code === 0 && splitOutput(version.stdout).includes(`commit=${palcsFStar.commit}`);
}

const fstarTool = verifierTool("fstar", palcsFStar.commit, (dir, signal) =>
    checkedFStar(dir, fstarReleases[platformOf() as FStarPlatform]?.checksums.z3, signal));

export async function ensurePalcs(cwd: string, signal: AbortSignal, translateOnly = false): Promise<string> {
    const archive = configuredArchive(cwd);
    const checkout = archive ? undefined : checkoutHome(cwd);
    const external = archive === resolve(toolsHome(), palcsPin.tool, palcsPin.version) ? undefined : archive;
    if (external && !await palcsTool.installed(external, signal)) {
        throw new ToolInstallStop(palcsPin.tool, palcsPin.version, `${printedPath(external)} does not contain the pinned pal-csharp archive ${palcsPin.version}.`);
    }
    const home = checkout ?? external ?? resolve(await pinnedToolHome(palcsTool, signal));
    if (translateOnly) return home;
    if (!checkout) await pinnedToolHome(fstarTool, signal);
    else {
        const pin = palcsFStar.z3Builds[platformOf() as keyof typeof palcsFStar.z3Builds];
        if (!await checkedFStar(join(home, "tools", "fstar"), pin?.z3, signal)) {
            throw new ToolInstallStop("fstar", palcsFStar.commit, `${printedPath(home)} does not have pal-csharp's pinned F* ${palcsFStar.commit} with Z3 ${palcsFStar.z3}.`);
        }
    }
    await palcsDotnet(cwd, signal);
    return home;
}

async function assemblyBytes(root: string, path: string): Promise<Buffer> {
    const opened = await openBelow(resolve(root), path);
    if (opened.kind !== "file") throw new Error(`${printedPath(path)} is not a regular file (${opened.kind}).`);
    try {
        return await opened.handle.readFile();
    } finally {
        await opened.handle.close();
    }
}

export async function installPalcs(cwd: string, signal: AbortSignal): Promise<void> {
    const home = await ensurePalcs(cwd, signal);
    const project = resolve(cwd, palcsCheckout);
    const archive = await file(join(home, "pdd-kit-build.json"));
    if (home === project && !archive) return;
    const target = palcsPaths(project, false).annotations;
    const license = archive ? join(home, "licenses", "pal-csharp", "LICENSE") : join(home, "LICENSE");
    const files = await containedFolder(cwd);
    try {
        if (await files.kind(join(project, ".git")) !== "missing") throw new Error(`Cannot install annotations over the checkout in ${printedPath(project)}.`);
        const bytes = await assemblyBytes(home, palcsPaths(home, archive).annotations);
        const alreadyInstalled = async () => {
            const kind = await files.kind(target);
            if (kind === "missing") return false;
            if (kind !== "file" || !bytes.equals(await assemblyBytes(cwd, target))) {
                throw new Error(`Cannot replace ${printedPath(target)} with a different file.`);
            }
            return true;
        };
        const installed = await alreadyInstalled();
        const notice = join(dirname(target), "LICENSE");
        const text = await verifierText(dirname(license), "LICENSE");
        if (!text) throw new Error(`Missing pal-csharp license at ${printedPath(license)}.`);
        if (!await files.writeNew(notice, text) && (await files.read(notice))?.text !== text) {
            throw new Error(`Cannot replace ${printedPath(notice)} with a different file.`);
        }
        if (!installed) {
            try {
                await writeNewFile(target, bytes);
            } catch (error) {
                if (!await alreadyInstalled()) throw error;
            }
        }
    } finally {
        files.close();
    }
}
