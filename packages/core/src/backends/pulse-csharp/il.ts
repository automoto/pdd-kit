import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { leavesFolder, realPathWithin } from "../../leaves-folder.ts";
import { processFailure, runProcess } from "../../workflows/lib/processes.ts";
import { dotnetEnv, dotnetProgram, dotnetSdk, projectSdk } from "./dotnet.ts";
import { sdkGlobalJson } from "./setup.ts";
import { printedPath, printedTail } from "../../workflows/lib/printed-path.ts";

/** The symbol pal-csharp's intrinsics are conditional on: defined, every `Pal.*` call compiles into what ships. */
export const palSymbol = "PAL";

/** The .NET file-based app that lists the PalLang callees left in an assembly's method bodies. */
export const ilCalleesProgram = fileURLToPath(new URL("./il-callees.cs", import.meta.url));

const escapeXml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;");

/**
 * `files` built as one library the way a stock build compiles them, with PAL undefined and no Directory.Build.props or
 * targets from around the scratch project, against pal-csharp's annotations assembly; then `il-callees.cs` reads the
 * assembly's metadata and lists every method body, [Spec] and [Lemma] ones aside, that still calls into PalLang.
 * pal-csharp's zero-cost claim is that there is none. Returns what happened, as lines.
 */
export async function ilCallees(files: readonly string[], annotations: string, signal: AbortSignal): Promise<string[]> {
    if (!files.length) return ["No C# file to build."];
    let dotnet: string;
    try {
        dotnet = await dotnetSdk();
    } catch (error) {
        return [error instanceof Error ? error.message : String(error)];
    }
    const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-pulse-csharp-il-"));
    try {
        await writeFile(join(scratch, "global.json"), sdkGlobalJson);
        await writeFile(join(scratch, "Stock.csproj"), [
            "<Project Sdk=\"Microsoft.NET.Sdk\">",
            "  <PropertyGroup>",
            "    <TargetFramework>net10.0</TargetFramework>",
            "    <OutputType>Library</OutputType>",
            "    <AssemblyName>PddKitUnit</AssemblyName>",
            "    <EnableDefaultCompileItems>false</EnableDefaultCompileItems>",
            "    <Nullable>enable</Nullable>",
            "    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>",
            "  </PropertyGroup>",
            "  <ItemGroup>",
            ...files.map(file => `    <Compile Include="${escapeXml(file)}" />`),
            `    <Reference Include="Pal.Annotations"><HintPath>${escapeXml(annotations)}</HintPath></Reference>`,
            "  </ItemGroup>",
            "</Project>",
            "",
        ].join("\n"));
        const build = await runProcess([dotnet, "build", join(scratch, "Stock.csproj"), "-c", "Release", "-o", join(scratch, "bin"), "-nologo", "-p:ImportDirectoryBuildProps=false", "-p:ImportDirectoryBuildTargets=false", "-p:DefineConstants=TRACE"], { cwd: scratch, signal, env: { ...process.env, ...dotnetEnv(dotnet) } });
        const buildFailure = processFailure(build);
        if (buildFailure) return [`The C# doesn't build as a stock library with ${palSymbol} undefined: dotnet build ${buildFailure}`, printedTail(build.stdout.slice(-1_500))];
        const read = await runProcess([dotnet, "run", "--file", ilCalleesProgram, "--", join(scratch, "bin", "PddKitUnit.dll")], { cwd: scratch, signal, env: { ...process.env, ...dotnetEnv(dotnet) } });
        const callees = read.stdout.split("\n").filter(line => line.includes(" -> PalLang."));
        if (read.exit_code === 0) return [`The stock build (${palSymbol} undefined, DefineConstants=TRACE) leaves no PalLang callee in a method body outside [Spec] and [Lemma].`];
        if (read.exit_code === 1 && callees.length) return [`The stock build (${palSymbol} undefined) still calls into PalLang from these method bodies:`, ...callees.map(line => `  ${printedTail(line)}`)];
        return [`The IL reader couldn't read the stock build: dotnet run il-callees.cs ${processFailure(read) ?? "failed"}`];
    } finally {
        await rm(scratch, { recursive: true, force: true });
    }
}

/**
 * Each .csproj in the directories of `files` or above them up to `project`, each directory and .csproj inside `project`
 * by its real path too, whose own evaluation, `dotnet msbuild -getProperty:DefineConstants` with every
 * Directory.Build.props and .targets it imports, defines PAL in its Release or Debug configuration: a production build
 * that compiles every annotation in. Returns what it read, as lines.
 */
export async function palDefinedIn(project: string, files: readonly string[], signal: AbortSignal): Promise<string[]> {
    const inside = (dir: string) => !leavesFolder(relative(project, dir));
    const directories = new Set<string>();
    for (const file of files) {
        for (let dir = dirname(file); inside(dir); dir = dirname(dir)) {
            directories.add(dir);
            if (dir === project) break;
        }
    }
    const projects: string[] = [];
    for (const dir of directories) {
        if (await realPathWithin(project, dir) === undefined) continue;
        for (const name of await readdir(dir).catch(() => [] as string[])) if (name.endsWith(".csproj") && await realPathWithin(project, join(dir, name)) !== undefined) projects.push(join(dir, name));
    }
    if (!projects.length) return ["No .csproj around the unit."];
    let dotnet: string;
    try {
        dotnet = dotnetProgram();
    } catch (error) {
        return [error instanceof Error ? error.message : String(error)];
    }
    const lines: string[] = [];
    for (const csproj of projects.sort()) {
        lines.push(`${printedPath(relative(project, csproj))} (.NET SDK ${await projectSdk(dotnet, dirname(csproj))}): the SDK its own global.json selects, which evaluates it below`);
        for (const configuration of ["Release", "Debug"]) {
            const run = await runProcess([dotnet, "msbuild", csproj, "-getProperty:DefineConstants", `-p:Configuration=${configuration}`, "-nologo"], { cwd: dirname(csproj), timeoutMs: 300_000, signal });
            const failure = processFailure(run, 300_000);
            const name = relative(project, csproj);
            if (failure) lines.push(`${printedPath(name)} (${configuration}): dotnet msbuild can't evaluate DefineConstants: ${failure}`);
            else if (run.stdout.trim().split(";").map(word => word.trim()).includes(palSymbol)) lines.push(`${printedPath(name)} (${configuration}) DEFINES ${palSymbol}: a production build that compiles every annotation in`);
            else lines.push(`${printedPath(name)} (${configuration}): DefineConstants = ${printedTail(run.stdout.trim()) || "(empty)"}`);
        }
    }
    return lines;
}
