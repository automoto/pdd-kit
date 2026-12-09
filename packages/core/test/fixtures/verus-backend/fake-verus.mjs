// A stand-in for the `verus` binary in tests of supports(). It reads the crate root it is given (the last argument) and,
// with --error-format=json, prints a diagnostic for each line that asks for one, the way rustc's JSON output does:
//   `// fake-verus: <message>`         an error of Verus's own, with no code, as `unsupported_err!` reports one
//   `// fake-rustc <code>: <message>`  an error of rustc's, with its code, as for an import it can't resolve
// then "aborting due to …" and exit 1 when it printed any error, exit 0 otherwise. It appends its argv to FAKE_VERUS_LOG
// when that is set.
import { appendFileSync, readFileSync } from "node:fs";

const args = process.argv.slice(2);
if (process.env.FAKE_VERUS_LOG) appendFileSync(process.env.FAKE_VERUS_LOG, `${JSON.stringify(args)}\n`);
const source = readFileSync(args.at(-1), "utf8");
const errors = [];
source.split("\n").forEach((line, index) => {
  const verus = /\/\/ fake-verus: (.+)$/.exec(line);
  const rustc = /\/\/ fake-rustc (E\d+): (.+)$/.exec(line);
  const found = verus ? { message: verus[1], code: null } : rustc ? { message: rustc[2], code: { code: rustc[1], explanation: null } } : undefined;
  if (found) errors.push({ $message_type: "diagnostic", ...found, level: "error", spans: [{ file_name: args.at(-1), is_primary: true, line_start: index + 1 }], children: [], rendered: `error: ${found.message}\n` });
});
for (const error of errors) process.stderr.write(`${JSON.stringify(error)}\n`);
if (errors.length) {
  process.stderr.write(`${JSON.stringify({ $message_type: "diagnostic", message: `aborting due to ${errors.length} previous error(s)`, code: null, level: "error", spans: [], children: [], rendered: "" })}\n`);
  process.exit(1);
}
