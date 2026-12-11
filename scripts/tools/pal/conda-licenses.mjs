// Copies into <stage>/licenses/ the license files of each conda package that PAL's package bundles a file of, when the
// package's LLVM came from conda-forge (darwin-x64): `node conda-licenses.mjs <conda environment> <stage> <sources JSON>`.
// Each library in the package's lib/, and each of Clang's builtin headers under lib/clang/, is matched to the package that
// installed a file of that path in the environment (its conda-meta records), and that package's own license files
// (info/licenses/ in micromamba's package cache) go to licenses/<package>/, with conda.txt listing each package, version and
// license. A package under the LGPL or GPL also gets licenses/<package>/SOURCE.txt, which names its exact source from
// <sources JSON> (palLlvmDarwinX64.sources: package, file, url, sha256; the release carries each file) and says the person
// may put their own build of it in place of the bundled one. A bundled file that no package installed, a package with no
// license file, and an LGPL or GPL package with no pinned source stop the build.
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";

const [environment, stage, sourcesJson] = process.argv.slice(2);
const sources = JSON.parse(sourcesJson);
const owners = new Map();
for (const record of readdirSync(join(environment, "conda-meta")).filter(name => name.endsWith(".json"))) {
  const conda = JSON.parse(readFileSync(join(environment, "conda-meta", record), "utf8"));
  for (const file of conda.files) owners.set(file, conda);
}
const bundled = readdirSync(join(stage, "lib")).filter(name => name.endsWith(".dylib")).map(name => `lib/${name}`);
if (existsSync(join(stage, "lib/clang"))) {
  for (const entry of readdirSync(join(stage, "lib/clang"), { recursive: true, withFileTypes: true })) {
    // conda-meta names files with "/", as the stage's own paths read on macOS, where the build runs.
    if (entry.isFile()) bundled.push(relative(stage, join(entry.parentPath, entry.name)).split(sep).join(posix.sep));
  }
}
const used = new Map();
const missing = [];
for (const file of bundled) {
  const conda = owners.get(file);
  if (!conda) missing.push(`${file} has no license: no conda package installed it`);
  else used.set(conda.name, { conda, files: [...(used.get(conda.name)?.files ?? []), file] });
}
for (const { conda, files } of used.values()) {
  const licenses = join(conda.extracted_package_dir ?? "", "info/licenses");
  if (!conda.extracted_package_dir || !existsSync(licenses) || readdirSync(licenses).length === 0) {
    missing.push(`${conda.name} has no license file`);
    continue;
  }
  cpSync(licenses, join(stage, "licenses", conda.name), { recursive: true });
  if (!/GPL/.test(conda.license)) continue;
  const own = sources.filter(source => source.package === conda.name);
  if (own.length === 0) {
    missing.push(`${conda.name} (${conda.license}) needs its source in the release, and no pin names it`);
    continue;
  }
  writeFileSync(join(stage, "licenses", conda.name, "SOURCE.txt"), [
    `${conda.name} ${conda.version} (${conda.license}), conda-forge's build ${conda.build}, is in this package as ${files.join(", ")}.`,
    "Its complete source is in the same pdd-kit tool set release as this package, unchanged:",
    ...own.map(source => `- ${source.file}, from ${source.url}, SHA-256 ${source.sha256}`),
    `You may modify ${conda.name} and relink: build it from this source, changed or not, and put your build in place of`,
    `${files.join(", ")}. The programs here load it as a shared library (@rpath), so they use yours with no other change.`,
    "",
  ].join("\n"));
}
if (missing.length > 0) {
  process.stderr.write(`conda-licenses.mjs: ${missing.join("; ")}\n`);
  process.exit(1);
}
const rows = [...used.values()].map(({ conda }) => `${conda.name} ${conda.version} ${conda.build}: ${conda.license}`);
writeFileSync(join(stage, "licenses", "conda.txt"), `${rows.sort().join("\n")}\n`);
