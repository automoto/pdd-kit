/**
 * The decisions of the install lock (install.ts, takeInstallLock), as functions of plain values. `jobRecordOf` reads
 * `<version>.job`, where an install that holds the lock on Windows records the job its commands run in. `takeover`
 * decides what the next install to take the lock does about that job. install.ts reads the file, asks Windows whether a
 * session is live, ends a job's processes and waits for them.
 */

/**
 * What `<version>.job` holds: `kind` 0 when it is empty, so no job is recorded; 1 when it holds anything but what an
 * install writes; 2 for a job, the `session` of its install and its `name`.
 */
export type JobRecord = { kind: number; session: number; name: string };

/** The largest session number Windows gives, 0xffff_ffff. */
//@ pure
function maxSession(): number {
  // Note: the call is the number itself, which the proofs rely on.
  //@ ensures \result === 4294967295
  return 4294967295;
}

/** Whether `c` is one decimal digit. */
//@ pure
function isDigit(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isDigit(c)
  return c !== "" && "0123456789".indexOf(c) >= 0;
}

/** Whether `c` is one lower-case hexadecimal digit. */
//@ pure
function isHexDigit(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isHexDigit(c)
  return c !== "" && "0123456789abcdef".indexOf(c) >= 0;
}

/** The prefix every name of an install's job has: `Local\pdd-kit-install-`. */
//@ pure
function jobNamePrefix(): string {
  // Note: the call is the text itself, which the proofs rely on.
  //@ ensures \result === "Local\\pdd-kit-install-"
  return "Local\\pdd-kit-install-";
}

/**
 * Whether the rest of a job's name, from `p` in `name`, ends it well, when `count` hexadecimal digits of its `part` came
 * before: part 0 is the lock file's volume and part 1 its file id, each at least one digit and then `-`; part 2 is
 * exactly 16 digits, at the end.
 */
//@ pure
export function jobNameFrom(name: string, p: number, part: number, count: number): boolean {
  //@ type p nat
  //@ decreases name.length - p
  if (p >= name.length) return part === 2 && count === 16;
  const c = name.slice(p, p + 1);
  if (isHexDigit(c)) return !(part === 2 && count === 16) && jobNameFrom(name, p + 1, part, count + 1);
  return c === "-" && part < 2 && count > 0 && jobNameFrom(name, p + 1, part + 1, 0);
}

/**
 * Whether `name` is the name of a job an install makes: `Local\pdd-kit-install-`, then the lock file's volume and file
 * id in hexadecimal, each followed by `-`, then 16 hexadecimal digits, and nothing after them.
 */
//@ pure
export function isJobName(name: string): boolean {
  return name.slice(0, 22) === jobNamePrefix() && jobNameFrom(name, 22, 0, 0);
}

/** Whether `name` is the name of a job an install makes, as {@link isJobName} says, read with a loop. */
function jobNameValid(name: string): boolean {
  //@ type p nat
  //@ ensures \result === isJobName(name)
  if (name.slice(0, 22) !== jobNamePrefix()) return false;
  let p = 22;
  let part = 0;
  let count = 0;
  let well = true;
  while (well && p < name.length) {
    //@ invariant p <= name.length || !well
    //@ invariant well ==> jobNameFrom(name, p, part, count) === jobNameFrom(name, 22, 0, 0)
    //@ invariant !well ==> !jobNameFrom(name, 22, 0, 0)
    //@ decreases name.length - p
    const c = name.slice(p, p + 1);
    if (isHexDigit(c) && !(part === 2 && count === 16)) {
      count = count + 1;
    } else if (c === "-" && part < 2 && count > 0) {
      part = part + 1;
      count = 0;
    } else {
      well = false;
    }
    p = p + 1;
  }
  return well && part === 2 && count === 16;
}

/** The decimal digits JavaScript writes for the whole number `n`. */
//@ pure
export function decimal(n: number): string {
  // Note: the call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === decimal(n)
  return `${n}`;
}

/** The end of the run of decimal digits that starts at the start of `text`. */
function digitsEnd(text: string): number {
  //@ type end nat
  //@ ensures \result >= 0 && \result <= text.length
  //@ ensures forall(k: nat, k < \result ==> isDigit(text.slice(k, k + 1)))
  //@ ensures \result === text.length || !isDigit(text.slice(\result, \result + 1))
  let end = 0;
  let more = end < text.length && isDigit(text.slice(end, end + 1));
  while (more) {
    //@ invariant end <= text.length
    //@ invariant forall(k: nat, k < end ==> isDigit(text.slice(k, k + 1)))
    //@ invariant more <==> end < text.length && isDigit(text.slice(end, end + 1))
    //@ decreases text.length - end
    end = end + 1;
    more = end < text.length && isDigit(text.slice(end, end + 1));
  }
  return end;
}

/** The number the decimal digits `digits` write after the `acc` read before its character `i`. */
//@ pure
export function digitsValueFrom(digits: string, i: number, acc: number): number {
  //@ type i nat
  //@ decreases digits.length - i
  // Note: the call is the function itself, which the proofs of the functions that call it rely on.
  //@ ensures \result === digitsValueFrom(digits, i, acc)
  if (i >= digits.length) return acc;
  return digitsValueFrom(digits, i + 1, acc * 10 + "0123456789".indexOf(digits.slice(i, i + 1)));
}

/**
 * What `<version>.job` holding `text` says: no job for an empty file; a job when it has the form an install writes, a
 * session Windows can have in decimal, a space, a job name and a newline; and unknown for anything else. The form says
 * nothing of who wrote it: `takeover`'s caller compares the name with its own lock file's.
 */
export function jobRecordOf(text: string): JobRecord {
  // The install lock reads a job record as a job only when it has the form an install writes, and anything else but an empty file as unknown
  //@ ensures (\result.kind === 0 <==> text === "") && (\result.kind === 0 || \result.kind === 1 || \result.kind === 2)
  //@ ensures \result.kind === 2 ==> \result.session >= 0 && \result.session <= maxSession() && isJobName(\result.name) && text === decimal(\result.session) + " " + \result.name + "\n"
  //@ ensures forall(s: nat, forall(n: string, s <= maxSession() && isJobName(n) && text === decimal(s) + " " + n + "\n" ==> \result.kind === 2))
  if (text === "") return { kind: 0, session: 0, name: "" };
  const end = digitsEnd(text);
  const digits = text.slice(0, end);
  if (end === 0 || end > 10 || text.slice(end, end + 1) !== " " || text.slice(text.length - 1, text.length) !== "\n") {
    return { kind: 1, session: 0, name: "" };
  }
  const session = digitsValueFrom(digits, 0, 0);
  const name = text.slice(end + 1, text.length - 1);
  if (decimal(session) !== digits || session > maxSession() || !jobNameValid(name)) return { kind: 1, session: 0, name: "" };
  return { kind: 2, session, name };
}

/**
 * What the install that just took the lock does about the job `record` names, given the prefix of its own lock file's
 * job names (`lockPrefix`), its `session`, and whether Windows reports the job's session `live`: 0, go on; 1, end the
 * processes still in that job, an earlier install's in this same session, and wait until none is left before going on;
 * 2, stop, since the record is unknown, of a kind jobRecordOf never gives, or names another lock file's job; 3, stop,
 * since the job's session is another one, still live, whose processes this install can't see. Taking the lock, asking
 * about the session, and ending and waiting for the job's processes are the caller's.
 */
export function takeover(record: JobRecord, lockPrefix: string, session: number, live: boolean): number {
  // The takeover decision goes on only when no job is recorded or its session is reported gone, asks to end and wait for a same-session job of this lock file, and stops on any other record
  //@ ensures \result === 2 <==> record.kind !== 0 && (record.kind !== 2 || record.name.slice(0, lockPrefix.length) !== lockPrefix)
  //@ ensures \result === 3 <==> record.kind === 2 && record.name.slice(0, lockPrefix.length) === lockPrefix && record.session !== session && live
  //@ ensures \result === 1 <==> record.kind === 2 && record.name.slice(0, lockPrefix.length) === lockPrefix && record.session === session
  //@ ensures \result === 0 <==> record.kind === 0 || record.kind === 2 && record.name.slice(0, lockPrefix.length) === lockPrefix && record.session !== session && !live
  if (record.kind === 0) return 0;
  if (record.kind !== 2 || record.name.slice(0, lockPrefix.length) !== lockPrefix) return 2;
  if (record.session === session) return 1;
  return live ? 3 : 0;
}

// The spot functions: exact answers, each proved and each run by install-lock-rules.test.ts. They sit here, beside the
// helpers the contracts name: lsc writes an imported function's contract into another module without those helpers,
// so a spot in the test file couldn't build.

// pdd_spot: an empty record names no job.
//@ ensures \result === 0
export function spotEmptyNamesNone(): number {
  const record = jobRecordOf("");
  return record.kind;
}

// pdd_spot: what an install writes is read as its job, in its session.
//@ ensures \result === 7
export function spotWrittenRecordRead(): number {
  const record = jobRecordOf("7 Local\\pdd-kit-install-ab-cd-0123456789abcdef\n");
  return record.kind === 2 && record.name === "Local\\pdd-kit-install-ab-cd-0123456789abcdef" ? record.session : 0 - 1;
}

// pdd_spot: the largest session Windows gives is read.
//@ ensures \result === 2
export function spotLargestSessionRead(): number {
  const record = jobRecordOf("4294967295 Local\\pdd-kit-install-ab-cd-0123456789abcdef\n");
  return record.kind;
}

// pdd_spot: a session past the largest Windows gives is unknown.
//@ ensures \result === 1
export function spotPastLargestSessionUnknown(): number {
  const record = jobRecordOf("4294967296 Local\\pdd-kit-install-ab-cd-0123456789abcdef\n");
  return record.kind;
}

// pdd_spot: a session written with a leading zero is unknown.
//@ ensures \result === 1
export function spotLeadingZeroUnknown(): number {
  const record = jobRecordOf("07 Local\\pdd-kit-install-ab-cd-0123456789abcdef\n");
  return record.kind;
}

// pdd_spot: a record without its last newline is unknown.
//@ ensures \result === 1
export function spotNoNewlineUnknown(): number {
  const record = jobRecordOf("7 Local\\pdd-kit-install-ab-cd-0123456789abcdef");
  return record.kind;
}

// pdd_spot: a job name with 15 random digits, not 16, is unknown.
//@ ensures \result === 1
export function spotShortNameUnknown(): number {
  const record = jobRecordOf("7 Local\\pdd-kit-install-ab-cd-0123456789abcde\n");
  return record.kind;
}

// pdd_spot: a job name with capital hexadecimal digits is unknown.
//@ ensures \result === 1
export function spotCapitalHexUnknown(): number {
  const record = jobRecordOf("7 Local\\pdd-kit-install-AB-cd-0123456789abcdef\n");
  return record.kind;
}

// pdd_spot: a job name with no volume before its file id is unknown.
//@ ensures \result === 1
export function spotNoVolumeUnknown(): number {
  const record = jobRecordOf("7 Local\\pdd-kit-install--cd-0123456789abcdef\n");
  return record.kind;
}

// pdd_spot: with no job recorded, the install goes on.
//@ ensures \result === 0
export function spotNoJobGoesOn(): number {
  return takeover({ kind: 0, session: 7, name: "Local\\pdd-kit-install-ab-cd-0123456789abcdef" }, "Local\\pdd-kit-install-ab-cd-", 7, true);
}

// pdd_spot: a record that can't be read stops the install.
//@ ensures \result === 2
export function spotUnknownStops(): number {
  return takeover({ kind: 1, session: 7, name: "Local\\pdd-kit-install-ab-cd-0123456789abcdef" }, "Local\\pdd-kit-install-ab-cd-", 7, true);
}

// pdd_spot: a job of another lock file stops the install.
//@ ensures \result === 2
export function spotOtherLockStops(): number {
  return takeover({ kind: 2, session: 7, name: "Local\\pdd-kit-install-ab-ce-0123456789abcdef" }, "Local\\pdd-kit-install-ab-cd-", 7, true);
}

// pdd_spot: a job an earlier install in this session made has its processes ended first.
//@ ensures \result === 1
export function spotSameSessionEnds(): number {
  return takeover({ kind: 2, session: 7, name: "Local\\pdd-kit-install-ab-cd-0123456789abcdef" }, "Local\\pdd-kit-install-ab-cd-", 7, false);
}

// pdd_spot: a job of another session that is still there stops the install.
//@ ensures \result === 3
export function spotOtherLiveSessionStops(): number {
  return takeover({ kind: 2, session: 8, name: "Local\\pdd-kit-install-ab-cd-0123456789abcdef" }, "Local\\pdd-kit-install-ab-cd-", 7, true);
}

// pdd_spot: a job of another session that has ended lets the install go on.
//@ ensures \result === 0
export function spotOtherGoneSessionGoesOn(): number {
  return takeover({ kind: 2, session: 8, name: "Local\\pdd-kit-install-ab-cd-0123456789abcdef" }, "Local\\pdd-kit-install-ab-cd-", 7, false);
}
