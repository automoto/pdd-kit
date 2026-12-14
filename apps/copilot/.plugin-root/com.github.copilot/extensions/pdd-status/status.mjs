// What /pdd-status does: prints the checklist, then offers the steps and answers that open, and prints the one picked.
import { installedPddKit, runPddKit } from "../../../scripts/pdd-kit.mjs";

const nothing = "PDD Kit can't show progress: pdd-kit printed nothing.";

/** Runs `pdd-kit tool progress <args>` in the project folder, which is the folder Copilot CLI starts the extension in. */
export function runProgress(args) {
  const installed = installedPddKit();
  if (!installed) return { ok: false, text: "PDD Kit can't show progress: pdd-kit isn't in an absolute folder on PATH." };
  const result = runPddKit(installed, ["tool", "progress", ...args], { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8", timeout: 20_000 });
  if (result.status === 0) return { ok: true, text: result.stdout.trimEnd() };
  return { ok: false, text: (result.stderr || result.stdout || "").trimEnd() || `PDD Kit can't show progress: ${result.error?.message ?? `pdd-kit exited with ${result.status}`}` };
}

/**
 * The rows that open, as `show --format json --links` lists them in `opens`, each as a choice for the picker: its number
 * for `open`, its label, and "chat" when it links to its place in the chat. The digest, when supplied, keeps `open`
 * from showing a different row if the run advances while the picker is open.
 */
export function openRows(json) {
  let opens;
  try {
    opens = JSON.parse(json).opens;
  } catch {
    return [];
  }
  if (!Array.isArray(opens)) return [];
  return opens.flatMap((row) => {
    if (!Number.isSafeInteger(row?.number) || row.number < 1 || typeof row.label !== "string") return [];
    if (row.digest !== undefined && (typeof row.digest !== "string" || !/^[0-9a-f]{64}$/.test(row.digest))) return [];
    return [{ number: String(row.number), label: `${row.number}. ${row.label}${row.chat ? " · chat" : ""}`, digest: row.digest }];
  });
}

const print = (result, log) => log(result.text || nothing, result.ok && result.text ? undefined : "error");

/**
 * `/pdd-status`: the checklist; `/pdd-status links`: the checklist with a number on each row that opens;
 * `/pdd-status <number>`: what that number opens. After a checklist, a picker offers the rows that open, where the
 * person can pick one or press Esc.
 */
export async function pddStatus(args, { run, log, select }) {
  const [word] = args.trim().split(/\s+/);
  if (/^\d+$/.test(word ?? "")) return print(run(["open", word]), log);
  const links = word === "links";
  const shown = run(["show", "--format", "checklist", ...(links ? ["--links"] : [])]);
  await print(shown, log);
  if (!shown.ok || !shown.text || select === undefined) return;
  const listed = run(["show", "--format", "json", "--links"]);
  const rows = listed.ok ? openRows(listed.text) : [];
  if (rows.length === 0) return;
  const picked = await select("Open what happened at a step or answer? Esc closes.", rows.map((row) => row.label));
  const row = rows.find((row) => row.label === picked || row.number === picked?.trim());
  if (row) await print(run(["open", row.number, ...(row.digest === undefined ? [] : ["--expect", row.digest])]), log);
}
