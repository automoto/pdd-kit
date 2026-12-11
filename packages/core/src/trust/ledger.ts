/**
 * The ledger a trust account fills as it reads, and the verdict it ends with. An account records each input it was
 * given (a source), each obligation it has to check, which names the source it was enumerated from, and each piece of
 * evidence the tools' own output shows; each problem it finds, each tool record it can't read and each source it can't
 * read whole, printing their lines as it goes. The verdict adds a line for a missing set of sources, each source not
 * accounted for, each obligation with no evidence and each piece of evidence with no obligation, then the last line,
 * which ledger-rules.ts decides: `trust account: justified` only on positive evidence for every obligation, with every
 * source accounted for. A ledger's facts are private to it, so only this module adds to them or reads them, and only a
 * ledger this module made can be judged. Each record goes through ledger-record-rules.ts, which says what it adds. It
 * imports only those two rule files, so the committed trust gate can carry it.
 */
import { withEvidence, withIncomplete, withNothingToCheck, withObligation, withRefusal, withSource, withUnread } from "./ledger-record-rules.ts";
import { accountedFor, hasMatch, justified, problemCount, type Ledger, type TrustFact } from "./ledger-rules.ts";
import { printedPath } from "../workflows/lib/printed-path.ts";

/** The last line of an account that holds, which the prove command and CI read. */
export const justifiedLine = "trust account: justified";

/** The line for an obligation no evidence covers. */
const uncoveredLine = (fact: TrustFact) => `UNPROVED   ${fact.where}  ${fact.kind} ${fact.key}: the tools' output holds no evidence for it`;

/**
 * An entry a reader couldn't read, as an account prints it: without the control sequences and characters a terminal acts
 * on (an ESC or 8-bit CSI sequence whole, then each C0 or C1 control and DEL), and at most 300 code points, ending in `…`
 * when cut, so a line a tool printed can neither drive the terminal nor flood the account.
 */
function displayed(entry: string): string {
  // One pass that keeps at most 300 code points and stops at the 301st, so an entry's size never sets what it allocates.
  const csi = /(?:\u001b\[|\u009b)[0-?]*[ -/]*[@-~]/y;
  let shown = "";
  let kept = 0;
  for (let at = 0; at < entry.length;) {
    csi.lastIndex = at;
    if (csi.test(entry)) {
      at = csi.lastIndex;
      continue;
    }
    const point = entry.codePointAt(at)!;
    const width = point > 0xffff ? 2 : 1;
    if (point > 0x1f && (point < 0x7f || point > 0x9f)) {
      if (kept === 300) return `${shown}…`;
      shown += entry.slice(at, at + width);
      kept++;
    }
    at += width;
  }
  return shown;
}

/** The line refusing a source the account wasn't given, which an obligation or a declaration named. */
const unknownLine = (name: string) => `UNKNOWN    ${name}: not a source the account was given`;

/** The line for evidence that covers no obligation. */
const strayLine = (fact: TrustFact) => `STRAY      ${fact.where}  ${fact.kind} ${fact.key}: evidence for nothing the account had to check`;

/** One trust account's ledger. A new one has no source, so nothing it could be justified on. */
export class TrustLedger {
  #facts: Ledger = { sources: [], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] };

  /**
   * Records `name`, an input the account was given, which it must account for: by an obligation enumerated from it, or
   * by its obligation source's word that it holds nothing to check. A name given again is recorded once.
   */
  source(name: string): void {
    this.#facts = withSource(name, this.#facts);
  }

  /**
   * Records something the account has to check, enumerated from the source `from`: `kind` names what checks it, `key`
   * which one, so that evidence of the same kind and key, and only that, covers it; `where` is only shown. A source the
   * account wasn't given is a problem, and the line naming it comes back for the account to print.
   */
  obligation(from: string, kind: string, key: string, where: string): string | undefined {
    const line = unknownLine(from);
    const known = this.#facts.sources.includes(from);
    this.#facts = withObligation({ kind, key, source: from, where }, this.#facts, line);
    return known ? undefined : line;
  }

  /** Records what the tools' own output shows was checked, for the obligation of the same kind and key. */
  evidence(kind: string, key: string, where: string): void {
    this.#facts = withEvidence({ kind, key, source: "", where }, this.#facts);
  }

  /** Records a problem the account found, and gives back `line`, its line, for the account to print. */
  refusal(line: string): string {
    this.#facts = withRefusal(line, this.#facts);
    return line;
  }

  /** Records a tool record the account can't read, and gives back `line`, its line, for the account to print. */
  unread(line: string): string {
    this.#facts = withUnread(line, this.#facts);
    return line;
  }

  /** Records a source the account couldn't read whole, and gives back `line`, its line, for the account to print. */
  incomplete(line: string): string {
    this.#facts = withIncomplete(line, this.#facts);
    return line;
  }

  /**
   * The records a tool-output reader read, after recording each record it couldn't read as unread, its line, `UNREAD`
   * and `subject` before the reader's own words, added to `lines` for the account to print.
   */
  records<T>(read: { records: T[]; unread: string[] }, subject: string, lines: string[]): T[] {
    return this.readWhole(read, subject, lines).records;
  }

  /**
   * What a tool-output reader read, whole but for the entries it couldn't read, for a reader whose result holds more than
   * its records: each such entry is recorded as unread, its line, `UNREAD` and `subject` before the reader's own words as
   * an account can show them (`displayed`), added to `lines` for the account to print, and the rest of the result comes
   * back without them, so no account can count or fold them into another reason, with `complete`, whether there was
   * none: a caller that must not build on a reading in part stops on it.
   */
  readWhole<R extends { unread: readonly string[] }>(read: R, subject: string, lines: string[]): Omit<R, "unread"> & { complete: boolean } {
    const { unread, ...rest } = read;
    for (const entry of unread) lines.push(this.unread(`UNREAD     ${subject}: ${displayed(entry)}`));
    return { ...rest, complete: unread.length === 0 };
  }

  /**
   * Says that the obligation source read all of the source `name` and found nothing in it to check. Only that source
   * calls it, after reading everything: a read that fails records the source as incomplete instead. A source the account
   * wasn't given is a problem, and the line naming it comes back for the account to print.
   */
  nothingToCheck(name: string): string | undefined {
    const line = unknownLine(name);
    const known = this.#facts.sources.includes(name);
    this.#facts = withNothingToCheck(name, this.#facts, line);
    return known ? undefined : line;
  }

  /**
   * The lines the verdict adds after the account's own, ending with its last line, and whether the account holds: a
   * line for a missing set of sources, each source not accounted for, each obligation no evidence of its kind and key
   * covers, and each piece of evidence that covers no obligation, then `trust account: justified` only when the ledger
   * has no problem at all, else how many. An account compared with a trust list (`against`, the list's file, as Verus's
   * earlier layout keeps one) ends `trust account: matches <file>` where it holds, else `trust account: DIFFERS from <file>`.
   */
  verdict(against?: string): { lines: string[]; justified: boolean } {
    const facts = this.#facts;
    const lines: string[] = [];
    if (facts.sources.length === 0) lines.push("EMPTY      the account was given nothing to check: an account with no source proves nothing");
    for (const name of facts.sources) if (!accountedFor(name, facts.obligations, facts.empty)) lines.push(`SKIPPED    ${name}: no obligation was enumerated from it, and nothing says it holds none`);
    for (const fact of facts.obligations) if (!hasMatch(fact, facts.evidence)) lines.push(uncoveredLine(fact));
    for (const fact of facts.evidence) if (!hasMatch(fact, facts.obligations)) lines.push(strayLine(fact));
    const holds = justified(facts);
    if (against !== undefined) lines.push(holds ? `trust account: matches ${printedPath(against)}` : `trust account: DIFFERS from ${printedPath(against)}`);
    else lines.push(holds ? justifiedLine : `trust account: ${problemCount(facts)} problem(s): read the lines above`);
    return { lines, justified: holds };
  }
}
