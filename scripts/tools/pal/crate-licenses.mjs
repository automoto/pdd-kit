// Reads `cargo metadata --format-version 1` on stdin and copies the license and notice files of every crate from a
// registry into the folder named by the first argument, with crates.txt listing each crate, version and license.
import { copyFileSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const out = process.argv[2];
const metadata = JSON.parse(readFileSync(0, "utf8"));
const rows = [];
for (const crate of metadata.packages) {
  if (crate.source === null) continue;
  rows.push(`${crate.name} ${crate.version}: ${crate.license ?? crate.license_file ?? "no license field"}`);
  const dir = dirname(crate.manifest_path);
  for (const file of readdirSync(dir)) {
    if (/^(LICEN[CS]E|COPYING|NOTICE)/i.test(file) && statSync(join(dir, file)).isFile()) {
      copyFileSync(join(dir, file), join(out, `crate-${crate.name}-${crate.version}-${file}`));
    }
  }
}
writeFileSync(join(out, "crates.txt"), rows.sort().join("\n") + "\n");
