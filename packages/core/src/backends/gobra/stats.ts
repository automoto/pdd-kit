import { printedTail } from "../../workflows/lib/printed-path.ts";

/** One Viper member entry inside Gobra's `stats.json`. */
export interface GobraViperMemberStat {
  name: string;
  taskName: string;
  time: number;
  nodeType: string;
  success: boolean;
  cached: boolean;
  fromImport: boolean;
  hasBody: boolean;
  verified: boolean;
}

/** One Gobra member entry inside Gobra's `stats.json`. */
export interface GobraMemberStat {
  id: string;
  pkgId: string;
  pkg: string;
  name: string;
  args: string;
  nodeType: string;
  trusted: boolean;
  abstract: boolean;
  viperMembers: GobraViperMemberStat[];
  dependencies: string[];
}

/** Extracts Gobra error lines from combined output for refusal reasons and summaries. */
export function gobraErrorLines(output: string): string[] {
  const lines = output.replace(/\r\n?/g, "\n").split("\n");
  const errors: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.includes("Error at:") || line.includes("ERROR viper.gobra.") || line.includes("Exception:") || line.includes("LogicException")) {
      errors.push(printedTail(line.trim()));
      const next = lines[i + 1]?.trim();
      if (line.includes("Error at:") && next && !next.startsWith("0") && !next.startsWith("1") && !next.startsWith("2")) {
        errors.push(printedTail(next));
      }
    }
  }
  return errors;
}

/** Parses `stats.json` written by Gobra's `--gobraDirectory`. */
export function parseGobraStats(text: string): GobraMemberStat[] {
  const parsed: unknown = JSON.parse(text);
  if (!Array.isArray(parsed)) throw new Error("Gobra stats.json is not a JSON array");
  return parsed as GobraMemberStat[];
}
