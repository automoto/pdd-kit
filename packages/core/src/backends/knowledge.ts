import { shellQuote as quote } from "../shell-lines.ts";
import { setupCommand } from "./install.ts";
import { asUnit } from "./resolve.ts";
import type { Ci, Command, ProofBackend } from "./types.ts";

/** What `pdd-kit tool <backend> knowledge` prints of a backend, from its own definition. It decides nothing. */

/**
 * A folder as `cd` reads it literally: a relative one starts with `./` (unless its first part is already `.` or `..`), so
 * neither CDPATH nor `-` can take `cd` somewhere else.
 */
const literalFolder = (folder: string) => folder.startsWith("/") || /^\.\.?(?:\/|$)/.test(folder) ? folder : `./${folder}`;

/** A command as one line to paste into a shell: its working directory, then its argv. */
export const shellLine = (command: Command) => `${command.cwd === undefined ? "" : `cd ${quote(literalFolder(command.cwd))} && `}${command.argv.map(quote).join(" ")}`;

/**
 * A unit of `files` in the backend's language, named by the placeholder `<Unit>`, as the runner commands are shown for.
 * A path written Windows' way, with backslashes, reads as the same path with slashes, as the commands' shell lines write it.
 */
const unitOf = (backend: ProofBackend, files: readonly string[], spots: readonly string[] = []) => {
    const paths = files.map(file => file.replaceAll("\\", "/"));
    return asUnit({ name: "<Unit>", language: backend.languages.find(entry => entry !== "*") ?? "python", source: paths[0] ?? "<source file>", files: paths, spots: spots.map(file => file.replaceAll("\\", "/")) });
};

/** The backend's own check command for a unit of `files` in the project at `project` (the working directory when omitted). */
export const checkCommand = (backend: ProofBackend, files: readonly string[], project?: string, spots?: readonly string[]) => backend.commands.check(unitOf(backend, files, spots), project);

/** The backend's own prove command for a unit of `files` in the project at `project` (the working directory when omitted). */
export const proveCommand = (backend: ProofBackend, files: readonly string[], project?: string, spots?: readonly string[]) => backend.commands.prove(unitOf(backend, files, spots), project);

/** The step of the backend's check that runs in pdd-kit after its line, for a unit of `files`, when its check has one. */
export const checkStep = (backend: ProofBackend, files: readonly string[], project?: string, spots?: readonly string[]) => backend.commands.checkStep?.(unitOf(backend, files, spots), project);

/** The files the backend compiles as one unit with `files` in the project at `project`, when it tells them (`BackendCommands.sources`). */
export const sourcesOf = (backend: ProofBackend, files: readonly string[], project: string, signal: AbortSignal) => backend.commands.sources?.(unitOf(backend, files), project, signal);

const list = (commands: readonly Command[]) => commands.map(command => `\`${shellLine(setupCommand(command))}\``).join("; then ");

/**
 * What `pdd-kit tool <backend> knowledge [<source file>]` prints: everything pdd-setup and pdd-ship need from one backend,
 * from its own definition: the skills to load, the pinned tools, the ready check and install commands, the runner
 * commands for a unit in `file`, the project layout, the CI steps and the optional tools. It decides nothing.
 */
export function backendSetupKnowledge(backend: ProofBackend, file = "<source file>"): string {
    const unit = unitOf(backend, [file]);
    const extract = backend.commands.extract?.(unit);
    const layout = backend.setup.layout;
    const cache = (step: Ci["install"][number]) => step.cachePath === undefined ? "" : ` (cache ${step.cachePath} between runs under the key ${[...step.cacheKey ?? [], "<the runner's OS and architecture>"].join("-")}: restore it before the install steps, and save it after this step when the restore missed, even if a later step fails)`;
    const steps = (entries: Ci["install"]) => entries.map(step => `- ${step.name}: \`${shellLine(step.run)}\`${cache(step)}`);
    return [
        `<backend id="${backend.id}" title="${backend.title}">`,
        `Languages: ${backend.languages.join(", ") || "the default for none; a unit reaches it by its subject, a project setting or the plan's choice"}.`,
        `Skills to load: ${[...new Set(backend.skills)].join(", ") || "(none)"}.`,
        `Pinned tools: ${backend.setup.pins.map(pin => `${pin.tool} ${pin.version} (${pin.source})`).join("; ") || "(none)"}.`,
        `Ready check, which must exit 0 before you rely on any result: \`${shellLine(backend.setup.ready)}\`. \`pdd-kit tool ${backend.id} ready\` runs it in the project and records the result for the progress record.`,
        `When it fails, install, in order: ${list(backend.setup.install) || "(nothing to install)"}; then run the ready check again. Never use sudo: name a command that needs it as a blocker.`,
        `Runner commands for ${file}: check \`${shellLine(checkCommand(backend, [file]))}\`; prove \`${shellLine(proveCommand(backend, [file]))}\`${extract === undefined ? "" : `; extract \`${shellLine(extract)}\``}.`,
        `Project layout (<Pkg>, <Unit>, <crate>, <package> and the like are placeholders): root ${layout.root}${layout.model === undefined ? "" : `; model ${layout.model}`}${layout.env === undefined ? "" : `; environment ${layout.env}`}; spec ${layout.spec}${layout.specModule === undefined ? "" : `; spec module, one per crate or package, for outside specs and shared lemmas, ${layout.specModule}`}${layout.trust === undefined ? "" : `; each assumption's reason ${layout.trust}`}; SPOTs ${layout.spots}; clients ${layout.clients}; crosscheck ${layout.crosscheck}.`,
        "CI, so the project's CI fails when the proof breaks, before anything is published or deployed. It runs the backend's pinned tools and checks committed in the project, so it works in any repository. Put pdd-kit on PATH. For uncached downloads, gh must be signed in to github.com with read access to githubnext/pdd-kit. Install:",
        ...steps(backend.ci.install),
        ...backend.ci.files?.length ? ["Commit these with the verified code, each written by its command outside CI; the steps run them:", ...backend.ci.files.map(file => `- ${file.path}, written by \`${shellLine(file.write)}\`: ${file.describe}.`)] : [],
        "Then each of these, failing the job on a non-zero exit:",
        ...steps(backend.ci.steps),
        ...Object.keys(backend.tools).length ? ["Optional tools, which the runner commands don't need: each prints what it finds, and a gate among them (`trust`, `trust-gate --check`, `spec-quality`) exits non-zero when it fails:", ...Object.entries(backend.tools).map(([name, tool]) => `- \`pdd-kit tool ${backend.id} ${name}\`: ${tool.describe}`)] : [],
        "</backend>",
    ].join("\n");
}
