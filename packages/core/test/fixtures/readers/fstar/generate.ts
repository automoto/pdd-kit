/**
 * Regenerates the F* reader's corpus: each fixture checked by the pinned F* as pdd-kit's backends run it
 * (`--report_assumes warn --message_format json`, its output and errors in one file), with F*'s version and commit in
 * manifest.json. Run it after a change to a fixture or to the F* pin, with that F* first on PATH:
 *
 *   node tests/fixtures/readers/fstar/generate.ts
 *
 * The outputs are what F* printed, but for the folder F* is installed in, which becomes `<fstar>` so the corpus is the
 * same on every machine.
 */
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const fstar = spawnSync("sh", ["-c", "command -v fstar.exe"], { encoding: "utf8" }).stdout.trim();
if (!fstar) throw new Error("fstar.exe isn't on PATH");
const home = dirname(dirname(spawnSync("realpath", [fstar], { encoding: "utf8" }).stdout.trim()));
const version = spawnSync(fstar, ["--version"], { encoding: "utf8" }).stdout;
const field = (name: string) => new RegExp(`^${name}=(.*)$`, "m").exec(version)?.[1] ?? /^F\* (\S+)$/m.exec(version)?.[1];

const dir = await mkdtemp(join(tmpdir(), "pdd-kit-fstar-corpus-"));
try {
  const sources = (await readdir(here)).filter(name => /\.fsti?$/.test(name)).sort();
  for (const name of sources) await cp(join(here, name), join(dir, name));
  const outputs: { file: string; source: string }[] = [];
  for (const source of sources) {
    const ran = spawnSync(fstar, ["--report_assumes", "warn", "--message_format", "json", source], { cwd: dir, encoding: "utf8", env: { ...process.env, LC_ALL: "C" } });
    const file = `${source}.messages`;
    await writeFile(join(here, file), `${ran.stdout}${ran.stderr}`.split(home).join("<fstar>"));
    outputs.push({ file, source });
  }
  await writeFile(join(here, "manifest.json"), `${JSON.stringify({ fstar: { version: /^F\* (\S+)$/m.exec(version)?.[1], commit: field("commit") }, outputs }, null, 2)}\n`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
