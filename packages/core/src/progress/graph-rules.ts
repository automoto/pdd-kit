/**
 * The facts both views of a plan's progress draw, on plain values, proven with LemmaScript: each milestone's status,
 * the moves back the plan's history recorded, how often each milestone was redone, which moves back a milestone shows
 * and which it folds, and how many repairs the current round of security testing made. The checklist and the graph
 * (/pdd-status and /pdd-graph) read these same facts, so the two views can't disagree. A history is given as the
 * milestone of each recorded step, in order (step-rules.ts's milestoneOf), whether the move into each step from the one
 * before it is one step-rules.ts's transitionRefusal allows, and whether each step was a repair.
 */
import { milestoneLabel, milestoneShortName } from "./marks.ts";

/** A milestone's status, in the words the checklist uses. */
export type MilestoneStatus = "done" | "now" | "to-do" | "stopped";

/** How many moves back from one milestone are shown before the older ones fold into one "+N earlier" item. */
export const shownJumps = 3;

/**
 * The status of milestone `index` when the plan is on milestone `at` (-1 before its first step): `finished` says the
 * plan's step finishes that milestone, and `stopped` that the step is blocked or failed.
 */
export function milestoneStatus(index: number, at: number, finished: boolean, stopped: boolean): MilestoneStatus {
  // Every milestone before the plan's is done, every one after it is to do, and the plan's own is done, stopped or now
  //@ ensures \result === "done" <==> (index < at || (index === at && finished))
  //@ ensures \result === "to-do" <==> index > at
  //@ ensures \result === "stopped" <==> (index === at && !finished && stopped)
  //@ ensures \result === "now" <==> (index === at && !finished && !stopped)
  if (index < at) return "done";
  if (index > at) return "to-do";
  if (finished) return "done";
  return stopped ? "stopped" : "now";
}

/**
 * Whether entry `k` of a history moved the plan back: the move into it is an allowed one, and it is at an earlier
 * milestone than the entry before it.
 */
//@ pure
export function isJump(ms: number[], legal: boolean[], k: number): boolean {
  //@ type k nat
  // Note: the rule itself, so the counts' proofs and their callers can rely on it.
  //@ ensures \result <==> (k >= 1 && k < ms.length && k < legal.length && legal[k] === true && ms[k] < ms[k - 1])
  return k >= 1 && k < ms.length && k < legal.length && legal[k]! && ms[k]! < ms[k - 1]!;
}

/** How many of the first `n` entries of a history are moves back into milestone `m`. */
//@ pure
export function jumpsInto(ms: number[], legal: boolean[], m: number, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n <= 0 || n > ms.length) return 0;
  return jumpsInto(ms, legal, m, n - 1) + (isJump(ms, legal, n - 1) && ms[n - 1]! === m ? 1 : 0);
}

/** How many of the first `n` entries of a history are moves back out of milestone `m`. */
//@ pure
export function jumpsOutOf(ms: number[], legal: boolean[], m: number, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n <= 0 || n > ms.length) return 0;
  return jumpsOutOf(ms, legal, m, n - 1) + (n >= 2 && isJump(ms, legal, n - 1) && ms[n - 2]! === m ? 1 : 0);
}

/** How many times milestone `m` was redone: how many moves back the history records into it. */
export function redoneCount(ms: number[], legal: boolean[], m: number): number {
  //@ requires legal.length === ms.length
  //@ type k nat
  // A milestone counts once as redone for each move back into it that the history records
  //@ ensures \result === jumpsInto(ms, legal, m, ms.length)
  let count = 0;
  let k = 0;
  while (k < ms.length) {
    //@ invariant k <= ms.length
    //@ invariant count === jumpsInto(ms, legal, m, k)
    //@ decreases ms.length - k
    if (k >= 1 && legal[k]! && ms[k]! < ms[k - 1]! && ms[k]! === m) count = count + 1;
    k = k + 1;
  }
  return count;
}

/** How many moves back out of milestone `m` the history records. */
export function leftCount(ms: number[], legal: boolean[], m: number): number {
  //@ requires legal.length === ms.length
  //@ type k nat
  // Note: a call is the count itself, which foldStart's proof uses.
  //@ ensures \result === jumpsOutOf(ms, legal, m, ms.length)
  let count = 0;
  let k = 0;
  while (k < ms.length) {
    //@ invariant k <= ms.length
    //@ invariant count === jumpsOutOf(ms, legal, m, k)
    //@ decreases ms.length - k
    if (k >= 1 && legal[k]! && ms[k]! < ms[k - 1]! && ms[k - 1]! === m) count = count + 1;
    k = k + 1;
  }
  return count;
}

/**
 * The first entry of a history whose move back out of milestone `m` is shown: the moves back out of `m` from this entry
 * on are shown, and those before it fold into one "+N earlier" item.
 */
export function foldStart(ms: number[], legal: boolean[], m: number): number {
  //@ requires legal.length === ms.length
  //@ type k nat
  //@ type start nat
  //@ type \result nat
  // A milestone shows its three most recent moves back and folds every older one
  //@ ensures \result <= ms.length
  //@ ensures jumpsOutOf(ms, legal, m, ms.length) - jumpsOutOf(ms, legal, m, \result) === (jumpsOutOf(ms, legal, m, ms.length) < shownJumps ? jumpsOutOf(ms, legal, m, ms.length) : shownJumps)
  //@ ensures jumpsOutOf(ms, legal, m, ms.length) <= shownJumps ==> \result === 0
  //@ ensures jumpsOutOf(ms, legal, m, ms.length) > shownJumps ==> (\result >= 1 && \result < ms.length && isJump(ms, legal, \result) && ms[\result - 1] === m)
  const total = leftCount(ms, legal, m);
  if (total <= shownJumps) return 0;
  const folded = total - shownJumps;
  let start = 0;
  let found = false;
  let seen = 0;
  let k = 0;
  while (k < ms.length) {
    //@ invariant k <= ms.length
    //@ invariant total === jumpsOutOf(ms, legal, m, ms.length) && total > shownJumps && folded === total - shownJumps
    //@ invariant seen === jumpsOutOf(ms, legal, m, k)
    //@ invariant found <==> seen > folded
    //@ invariant found ==> (start >= 1 && start < k && isJump(ms, legal, start) && ms[start - 1] === m && jumpsOutOf(ms, legal, m, start) === folded)
    //@ decreases ms.length - k
    if (k >= 1 && legal[k]! && ms[k]! < ms[k - 1]! && ms[k - 1]! === m) {
      if (!found && seen === folded) {
        start = k;
        found = true;
      }
      seen = seen + 1;
    }
    k = k + 1;
  }
  return start;
}

/**
 * Where the current round of proving starts among the first `n` entries of a history: the entry after the last one in
 * planning (milestones 0 to 4) that the plan moved into by a move the rules allow (`legal`), or 0 when none of them is.
 * A refused move is drawn as no move, so it starts no round.
 */
//@ pure
export function roundStart(ms: number[], legal: boolean[], n: number): number {
  //@ type n nat
  //@ type \result nat
  //@ decreases n
  // Note: the round starts right after the last entry in planning among the first n entries that the plan moved into legally, or at 0 when none is.
  //@ ensures \result <= n && \result <= ms.length
  //@ ensures \result >= 1 ==> \result <= ms.length && \result <= legal.length && ms[\result - 1] < 5 && legal[\result - 1]
  //@ ensures forall(k: nat, (n <= ms.length && n <= legal.length && \result <= k && k < n && k < ms.length && k < legal.length) ==> ms[k] >= 5 || !legal[k])
  //@ ensures (n <= 0 || n > ms.length || n > legal.length) ==> \result === 0
  if (n <= 0 || n > ms.length || n > legal.length) return 0;
  if (ms[n - 1]! < 5 && legal[n - 1]!) return n;
  return roundStart(ms, legal, n - 1);
}

/** How many of the entries from `from` up to entry `n` are repairs. */
//@ pure
export function repairsBetween(repairs: boolean[], from: number, n: number): number {
  //@ type from nat
  //@ type n nat
  //@ decreases n
  if (n <= 0 || n > repairs.length || n <= from) return 0;
  return repairsBetween(repairs, from, n - 1) + (repairs[n - 1]! ? 1 : 0);
}

/**
 * How many repairs the current round of proving made: the repairs recorded after the plan last went back into
 * planning (milestones 0 to 4), since a changed contract starts proving over.
 */
export function repairCount(ms: number[], legal: boolean[], repairs: boolean[]): number {
  //@ requires repairs.length === ms.length && legal.length === ms.length
  //@ type i nat
  //@ type start nat
  //@ type k nat
  // The repair count covers only the repairs since the plan last went back into planning
  //@ ensures \result === repairsBetween(repairs, roundStart(ms, legal, ms.length), ms.length)
  let start = 0;
  let i = 0;
  while (i < ms.length) {
    //@ invariant i <= ms.length
    //@ invariant start === roundStart(ms, legal, i)
    //@ decreases ms.length - i
    if (ms[i]! < 5 && legal[i]!) start = i + 1;
    i = i + 1;
  }
  let count = 0;
  let k = start;
  while (k < ms.length) {
    //@ invariant start <= k && k <= ms.length
    //@ invariant count === repairsBetween(repairs, start, k)
    //@ decreases ms.length - k
    if (repairs[k]!) count = count + 1;
    k = k + 1;
  }
  return count;
}

/** The try of the last of the first `n` entries that `flags` marks, or 0 when none of them is. */
//@ pure
export function lastTryIn(flags: boolean[], tries: number[], n: number): number {
  //@ type n nat
  //@ decreases n
  if (n <= 0 || n > flags.length || n > tries.length) return 0;
  if (flags[n - 1]!) return tries[n - 1]!;
  return lastTryIn(flags, tries, n - 1);
}

/**
 * How many tries a loop took: the try of its last recorded step, since a round that starts over begins again at try 1.
 * `flags` marks the loop's steps (the reviewers' or the security tests') and `tries` gives each step's try.
 */
export function lastTry(flags: boolean[], tries: number[]): number {
  //@ requires tries.length === flags.length
  //@ type k nat
  // A finished loop took as many tries as its last recorded step's try
  //@ ensures \result === lastTryIn(flags, tries, flags.length)
  let last = 0;
  let k = 0;
  while (k < flags.length) {
    //@ invariant k <= flags.length
    //@ invariant last === lastTryIn(flags, tries, k)
    //@ decreases flags.length - k
    if (flags[k]!) last = tries[k]!;
    k = k + 1;
  }
  return last;
}

/**
 * The items the checklist and the graph draw, on plain values: render.ts's progressGroups reads the record, hands these
 * functions the focused plan's history as above (only its plan steps, each with its milestone, whether the move into it
 * is allowed, whether it is a review, a security test or a repair, its try, its step, its time and where it is in the
 * history), and turns what they return into its groups. Every count and status comes from the rules above.
 */

/** What an item of a group is: a milestone, a move back, the fold of older moves back, a backend's setup or the inline check. */
export type ItemKind = "milestone" | "move" | "fold" | "setup" | "quick";

/**
 * One item of a group. `entries` are where its recorded steps are: positions in the plan's history for a milestone, a
 * move back or a fold, the setup entry's position for a setup, and 0 for the inline check. A field that doesn't apply
 * holds "" or 0 (-1 for `milestone`, `from`, `to` and `entry`); `entry` is the position, among the plan steps, of the
 * step a move back moved to.
 */
export interface GroupItem {
  kind: ItemKind;
  status: MilestoneStatus;
  label: string;
  tries: string;
  key: string;
  entries: number[];
  milestone: number;
  redone: number;
  repairs: number;
  from: number;
  to: number;
  at: string;
  folded: number;
  stop: string;
  entry: number;
}

/**
 * A group of items: its label, its status from its steps', whether it counts them, how many of its steps are done of
 * how many, and where its items are: `count` items from `first` on.
 */
export interface ItemGroup { label: string; status: MilestoneStatus; counted: boolean; done: number; total: number; first: number; count: number }

/** The groups the checklist and the graph draw, and their items, in order. */
export interface ItemGroups { groups: ItemGroup[]; items: GroupItem[] }

/**
 * Where the reviewers' current round starts among the first `n` entries of a history: the entry where the plan last
 * went back into planning (milestones 0 to 4) from proving or shipping (5 to 7) or from its approval, by a move the
 * rules allow (`legal`), or 0 when it never did. Approval sets the reviewers' count back to 0, as step-rules.ts's
 * triesAfter does, and a refused move is drawn as no move, so it starts no round.
 */
//@ pure
export function reentryStart(ms: number[], legal: boolean[], steps: string[], n: number): number {
  //@ type n nat
  //@ type \result nat
  //@ decreases n
  if (n <= 1 || n > ms.length || n > legal.length || n > steps.length) return 0;
  if (legal[n - 1]! && ms[n - 1]! < 5 && (ms[n - 2]! >= 5 || steps[n - 2]! === "approved")) return n - 1;
  return reentryStart(ms, legal, steps, n - 1);
}

/**
 * Where the current round of milestone `index`'s loop starts: security testing's (6) right after the plan's last entry
 * in planning, as for its repairs, and the reviewers' where the plan last went back from proving into planning. Both
 * count only the round since the plan last went back into planning.
 */
//@ pure
export function loopStart(ms: number[], legal: boolean[], steps: string[], index: number): number {
  //@ type \result nat
  return index === 6 ? roundStart(ms, legal, ms.length) : reentryStart(ms, legal, steps, ms.length);
}

/** The try of the last of the entries from `from` up to entry `n` that `flags` marks, or 0 when none of them is. */
//@ pure
export function lastTryFrom(flags: boolean[], tries: number[], from: number, n: number): number {
  //@ type from nat
  //@ type n nat
  //@ decreases n
  if (n <= from || n > flags.length || n > tries.length) return 0;
  if (flags[n - 1]!) return tries[n - 1]!;
  return lastTryFrom(flags, tries, from, n - 1);
}

/** How many of the entries from `from` up to entry `n` `flags` marks. */
//@ pure
export function flagsBetween(flags: boolean[], from: number, n: number): number {
  //@ type from nat
  //@ type n nat
  //@ decreases n
  if (n <= from || n > flags.length) return 0;
  return flagsBetween(flags, from, n - 1) + (flags[n - 1]! ? 1 : 0);
}

/** How many of the first `n` entries of a history are at milestone `m`. */
//@ pure
export function atMilestone(ms: number[], m: number, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n <= 0 || n > ms.length) return 0;
  return atMilestone(ms, m, n - 1) + (ms[n - 1]! === m ? 1 : 0);
}

/**
 * How many tries a milestone's finished loop shows: the reviewers' (milestone 2) or security testing's (milestone 6)
 * last try in the loop's current round, when it is above 1 or the loop's step was recorded more than once in that
 * round, and 0 otherwise, a round with no try included.
 */
//@ pure
export function shownTries(index: number, status: MilestoneStatus, ms: number[], legal: boolean[], steps: string[], reviews: boolean[], attacks: boolean[], tries: number[]): number {
  return (index === 2 || index === 6) && status === "done"
    && (lastTryFrom(index === 2 ? reviews : attacks, tries, loopStart(ms, legal, steps, index), (index === 2 ? reviews : attacks).length) > 1
      || flagsBetween(index === 2 ? reviews : attacks, loopStart(ms, legal, steps, index), (index === 2 ? reviews : attacks).length) > 1)
    ? lastTryFrom(index === 2 ? reviews : attacks, tries, loopStart(ms, legal, steps, index), (index === 2 ? reviews : attacks).length) : 0;
}

/**
 * A milestone's tries in words: while the plan is on the reviewers' or security testing's loop, that milestone says
 * which try it is, as "try 2 of 5"; once its loop is done, the tries its current round took, as "3 tries"; "" when it
 * shows none.
 */
//@ pure
export function triesWords(index: number, status: MilestoneStatus, step: string, reviewTries: number, attackTries: number, ms: number[], legal: boolean[], steps: string[], reviews: boolean[], attacks: boolean[], tries: number[]): string {
  return status === "now" && index === 2 && step === "plan.review" ? "try " + reviewTries + " of 5"
    : status === "now" && index === 6 && step === "prove.attack" ? "try " + attackTries + " of 10"
    : shownTries(index, status, ms, legal, steps, reviews, attacks, tries) > 0
      ? shownTries(index, status, ms, legal, steps, reviews, attacks, tries) + (shownTries(index, status, ms, legal, steps, reviews, attacks, tries) === 1 ? " try" : " tries") : "";
}

/** The fold key of milestone `m` of the plan `slug`, which opens and shuts its older moves back. */
//@ pure
export function foldKey(slug: string, m: number): string {
  // Note: the fold key names the plan and the milestone, so each milestone's fold opens alone.
  //@ ensures \result === "fold:plan:" + slug + ":" + m
  return "fold:plan:" + slug + ":" + m;
}

/** Whether entries `j` and `k` make the same move: from the same step, to the same step, at the same time. */
//@ pure
export function sameMove(steps: string[], ats: string[], j: number, k: number): boolean {
  //@ type j nat
  //@ type k nat
  return j >= 1 && k >= 1 && j < steps.length && k < steps.length && j < ats.length && k < ats.length
    && steps[j - 1]! === steps[k - 1]! && steps[j]! === steps[k]! && ats[j]! === ats[k]!;
}

/** How many of the first `n` entries are moves back out of milestone `m` that move as entry `k` does. */
//@ pure
export function sameMovesBefore(ms: number[], legal: boolean[], steps: string[], ats: string[], m: number, k: number, n: number): number {
  //@ type k nat
  //@ type n nat
  //@ decreases n
  if (n <= 0 || n > ms.length) return 0;
  return sameMovesBefore(ms, legal, steps, ats, m, k, n - 1) + (n >= 2 && isJump(ms, legal, n - 1) && ms[n - 2]! === m && sameMove(steps, ats, n - 1, k) ? 1 : 0);
}

/** jumpsOutOf as a natural number, which the item counts below add up: the same count, entry by entry. */
//@ pure
export function movesOutOf(ms: number[], legal: boolean[], m: number, n: number): number {
  //@ type n nat
  //@ type \result nat
  //@ decreases n
  if (n <= 0 || n > ms.length) return 0;
  return movesOutOf(ms, legal, m, n - 1) + (n >= 2 && isJump(ms, legal, n - 1) && ms[n - 2]! === m ? 1 : 0);
}

/** How many moves back out of milestone `m` show: all of them when its fold is open, else the three most recent. */
//@ pure
export function shownMoves(ms: number[], legal: boolean[], m: number, open: boolean): number {
  //@ type \result nat
  return open || movesOutOf(ms, legal, m, ms.length) <= 3 ? movesOutOf(ms, legal, m, ms.length) : 3;
}

/** How many moves back out of milestone `m` fold into its "+N earlier" item: all but the three most recent. */
//@ pure
export function foldedMoves(ms: number[], legal: boolean[], m: number): number {
  return jumpsOutOf(ms, legal, m, ms.length) > 3 ? jumpsOutOf(ms, legal, m, ms.length) - 3 : 0;
}

/** How many items milestone `m` adds: its own, its fold when it has one, and each move back it shows. */
//@ pure
export function itemCount(ms: number[], legal: boolean[], slug: string, expanded: string[], m: number): number {
  //@ type \result nat
  return 1 + (foldedMoves(ms, legal, m) > 0 ? 1 : 0) + shownMoves(ms, legal, m, expanded.includes(foldKey(slug, m)));
}

/** Item `i` of `items`, or a placeholder past their end. */
//@ pure
export function itemAt(items: GroupItem[], i: number): GroupItem {
  // Note: the call is the function itself, which the proof tests that read an item rely on.
  //@ ensures \result === itemAt(items, i)
  return i >= 0 && i < items.length ? items[i]! : { kind: "quick", status: "to-do", label: "", tries: "", key: "", entries: [], milestone: -1, redone: 0, repairs: 0, from: -1, to: -1, at: "", folded: 0, stop: "", entry: -1 };
}

/**
 * Whether `item` is milestone `index`'s own item: its status by milestoneStatus, its label, its tries in words, how
 * often it was redone, the current round's repairs on security testing once it started, its key when it opens, and the
 * blocked or failed step it stopped on.
 */
//@ pure
export function isMilestoneItem(item: GroupItem, slug: string, index: number, step: string, at: number, finished: boolean, reviewTries: number, attackTries: number,
  ms: number[], legal: boolean[], steps: string[], reviews: boolean[], attacks: boolean[], repairs: boolean[], tries: number[]): boolean {
  return item.kind === "milestone" && item.milestone === index
    && item.status === milestoneStatus(index, at, finished, step === "blocked" || step === "failed")
    && item.label === milestoneLabel(index)
    && item.tries === triesWords(index, item.status, step, reviewTries, attackTries, ms, legal, steps, reviews, attacks, tries)
    && item.redone === jumpsInto(ms, legal, index, ms.length)
    && item.repairs === (index === 6 && item.status !== "to-do" ? repairsBetween(repairs, roundStart(ms, legal, ms.length), ms.length) : 0)
    && item.entries.length === atMilestone(ms, index, ms.length)
    && item.key === (item.entries.length > 0 ? "plan:" + slug + ":" + index : "")
    && item.stop === (item.status === "stopped" && (step === "blocked" || step === "failed") ? step : "")
    && item.from === -1 && item.to === -1 && item.at === "" && item.folded === 0 && item.entry === -1;
}

/**
 * Whether `item` is milestone `m`'s "+N earlier" item: done, the number of moves back it folds, its words, which say
 * it folds them again when its fold is open, and its key.
 */
//@ pure
export function isFoldItem(item: GroupItem, slug: string, m: number, open: boolean, folded: number): boolean {
  return item.kind === "fold" && item.status === "done" && item.folded === folded
    && item.label === (open ? (folded === 1 ? "fold the earlier move back" : "fold the " + folded + " earlier moves back") : folded + " earlier move" + (folded === 1 ? "" : "s") + " back")
    && item.key === foldKey(slug, m) && item.entries.length === folded
    && item.tries === "" && item.milestone === -1 && item.redone === 0 && item.repairs === 0 && item.from === -1 && item.to === -1 && item.at === ""
    && item.stop === "" && item.entry === -1;
}

/**
 * Whether `item` is the move back out of milestone `m` at entry `k`: done, back to the milestone it went to, with its
 * time, its entry, and its key, which names the step it left, the step it moved to, its time, and how many moves back
 * out of the same milestone made the same move before it.
 */
//@ pure
export function isMoveItem(item: GroupItem, slug: string, m: number, k: number, ms: number[], legal: boolean[], steps: string[], ats: string[], origin: number[]): boolean {
  //@ type k nat
  return k >= 1 && k < ms.length && k < steps.length && k < ats.length && k < origin.length && isJump(ms, legal, k) && ms[k - 1]! === m
    && item.kind === "move" && item.status === "done" && item.entry === k && item.from === m && item.to === ms[k]! && item.at === ats[k]!
    && item.label === "back to the " + milestoneShortName(ms[k]!)
    && item.key === "jump:plan:" + slug + ":" + m + ":" + steps[k - 1]! + ">" + steps[k]! + "@" + ats[k]! + "#" + sameMovesBefore(ms, legal, steps, ats, m, k, k)
    && item.entries.length === 1 && item.entries[0]! === origin[k]!
    && item.tries === "" && item.milestone === -1 && item.redone === 0 && item.repairs === 0 && item.folded === 0 && item.stop === "";
}

/** A move back as the Mermaid chart draws it: the milestone it left, the one it went back to, and its entry's place in the history. */
export interface MoveOut { from: number; to: number; entry: number }

/** How many of the first `n` entries of a history are moves back. */
//@ pure
export function jumpsBefore(ms: number[], legal: boolean[], n: number): number {
  //@ type n nat
  //@ type \result nat
  //@ decreases n
  if (n <= 0 || n > ms.length) return 0;
  return jumpsBefore(ms, legal, n - 1) + (isJump(ms, legal, n - 1) ? 1 : 0);
}

/** Move `i` of `moves`, or a placeholder past their end. */
//@ pure
export function moveAt(moves: MoveOut[], i: number): MoveOut {
  // Note: the call is the function itself, which the proof tests that read a move rely on.
  //@ ensures \result === moveAt(moves, i)
  //@ type i nat
  return i < moves.length ? moves[i]! : { from: -1, to: -1, entry: -1 };
}

/**
 * Every move back the history recorded, oldest first, none folded: the Mermaid chart draws each of them, whatever
 * folds the checklist shows. `origin` gives each entry's place in the whole history.
 */
export function allMoves(ms: number[], legal: boolean[], origin: number[]): MoveOut[] {
  //@ requires legal.length === ms.length && origin.length === ms.length
  //@ type k nat
  // Every move back the history records is listed once, in history order, from the milestone it left to the one it went back to
  //@ ensures \result.length === jumpsBefore(ms, legal, ms.length)
  //@ ensures forall(k: nat, (k >= 1 && k < ms.length && isJump(ms, legal, k)) ==> jumpsBefore(ms, legal, k) < \result.length && moveAt(\result, jumpsBefore(ms, legal, k)).from === ms[k - 1] && moveAt(\result, jumpsBefore(ms, legal, k)).to === ms[k] && moveAt(\result, jumpsBefore(ms, legal, k)).entry === origin[k])
  const out: MoveOut[] = [];
  let k = 0;
  while (k < ms.length) {
    //@ invariant k <= ms.length
    //@ invariant out.length === jumpsBefore(ms, legal, k)
    //@ invariant forall(j: nat, (j < k && j >= 1 && j < ms.length && isJump(ms, legal, j)) ==> jumpsBefore(ms, legal, j) < out.length && moveAt(out, jumpsBefore(ms, legal, j)).from === ms[j - 1] && moveAt(out, jumpsBefore(ms, legal, j)).to === ms[j] && moveAt(out, jumpsBefore(ms, legal, j)).entry === origin[j])
    //@ decreases ms.length - k
    if (k >= 1 && legal[k]! && ms[k]! < ms[k - 1]!) out.push({ from: ms[k - 1]!, to: ms[k]!, entry: origin[k]! });
    k = k + 1;
  }
  return out;
}

/** Where milestone `index`'s recorded steps are in the history: each entry at that milestone, in order. */
export function milestoneEntries(ms: number[], origin: number[], index: number): number[] {
  //@ requires origin.length === ms.length
  //@ type k nat
  // Note: each entry at the milestone, in the order the history records them.
  //@ ensures \result.length === atMilestone(ms, index, ms.length)
  //@ ensures forall(k: nat, k < ms.length && ms[k] === index ==> holdsNumber(\result, atMilestone(ms, index, k), origin, k))
  const out: number[] = [];
  let k = 0;
  while (k < ms.length) {
    //@ invariant k <= ms.length
    //@ invariant out.length === atMilestone(ms, index, k)
    //@ invariant forall(j: nat, j < k && ms[j] === index ==> holdsNumber(out, atMilestone(ms, index, j), origin, j))
    //@ decreases ms.length - k
    if (ms[k]! === index && k < origin.length) out.push(origin[k]!);
    k = k + 1;
  }
  return out;
}

/** Where the current round of proving starts: right after the plan's last entry in planning, or 0. */
export function planningRoundStart(ms: number[], legal: boolean[]): number {
  //@ type i nat
  //@ type \result nat
  //@ type start nat
  // Note: the round roundStart says.
  //@ ensures \result === roundStart(ms, legal, ms.length)
  let start = 0;
  let i = 0;
  while (i < ms.length) {
    //@ invariant i <= ms.length
    //@ invariant start === roundStart(ms, legal, i)
    //@ decreases ms.length - i
    if (i >= legal.length) start = 0;
    else if (ms[i]! < 5 && legal[i]!) start = i + 1;
    i = i + 1;
  }
  return start;
}

/** Where the reviewers' current round starts: the entry where the plan last went back from proving into planning, or 0. */
export function reentry(ms: number[], legal: boolean[], steps: string[]): number {
  //@ type i nat
  //@ type \result nat
  //@ type start nat
  // Note: the round reentryStart says.
  //@ ensures \result === reentryStart(ms, legal, steps, ms.length)
  let start = 0;
  let i = 0;
  while (i < ms.length) {
    //@ invariant i <= ms.length
    //@ invariant start === reentryStart(ms, legal, steps, i)
    //@ decreases ms.length - i
    if (i >= legal.length || i >= steps.length) start = 0;
    else if (i >= 1 && legal[i]! && ms[i]! < 5 && (ms[i - 1]! >= 5 || steps[i - 1]! === "approved")) start = i;
    i = i + 1;
  }
  return start;
}

/** The try of the last flagged entry from `from` on, or 0 when none is. */
export function lastTryAfter(flags: boolean[], tries: number[], from: number): number {
  //@ requires tries.length === flags.length
  //@ type from nat
  //@ type k nat
  // Note: the try lastTryFrom says.
  //@ ensures \result === lastTryFrom(flags, tries, from, flags.length)
  let last = 0;
  let k = 0;
  while (k < flags.length) {
    //@ invariant k <= flags.length
    //@ invariant last === lastTryFrom(flags, tries, from, k)
    //@ decreases flags.length - k
    if (k >= from && flags[k]!) last = tries[k]!;
    k = k + 1;
  }
  return last;
}

/** How many flags from `from` on are set. */
export function flagsAfter(flags: boolean[], from: number): number {
  //@ type from nat
  //@ type k nat
  // Note: the count flagsBetween says.
  //@ ensures \result === flagsBetween(flags, from, flags.length)
  let count = 0;
  let k = 0;
  while (k < flags.length) {
    //@ invariant k <= flags.length
    //@ invariant count === flagsBetween(flags, from, k)
    //@ decreases flags.length - k
    if (k >= from && flags[k]!) count = count + 1;
    k = k + 1;
  }
  return count;
}

/**
 * Milestone `index`'s own item, for the plan `slug` on `step` (at milestone `at`, `finished` saying whether the step
 * finishes it): what the checklist and the graph both draw for it.
 */
export function milestoneItem(slug: string, index: number, step: string, at: number, finished: boolean, reviewTries: number, attackTries: number,
  ms: number[], legal: boolean[], steps: string[], reviews: boolean[], attacks: boolean[], repairs: boolean[], tries: number[], origin: number[]): GroupItem {
  //@ requires legal.length === ms.length && reviews.length === ms.length && attacks.length === ms.length && repairs.length === ms.length && tries.length === ms.length && origin.length === ms.length && steps.length === ms.length
  // Every milestone before the plan's is done, every one after it is to do, and the plan's own is done, stopped or now
  //@ ensures isMilestoneItem(\result, slug, index, step, at, finished, reviewTries, attackTries, ms, legal, steps, reviews, attacks, repairs, tries)
  // Note: the milestone's recorded steps, each entry at it in order.
  //@ ensures forall(k: nat, k < ms.length && ms[k] === index ==> holdsEntry(\result, atMilestone(ms, index, k), origin, k))
  //@ type from nat
  const status = milestoneStatus(index, at, finished, step === "blocked" || step === "failed");
  const from = index === 6 ? planningRoundStart(ms, legal) : reentry(ms, legal, steps);
  const last = lastTryAfter(index === 2 ? reviews : attacks, tries, from);
  const runs = flagsAfter(index === 2 ? reviews : attacks, from);
  const taken = (index === 2 || index === 6) && status === "done" && (last > 1 || runs > 1) ? last : 0;
  const words = status === "now" && index === 2 && step === "plan.review" ? "try " + reviewTries + " of 5"
    : status === "now" && index === 6 && step === "prove.attack" ? "try " + attackTries + " of 10"
    : taken > 0 ? taken + (taken === 1 ? " try" : " tries") : "";
  const round = repairCount(ms, legal, repairs);
  const entries = milestoneEntries(ms, origin, index);
  return {
    kind: "milestone", status, label: milestoneLabel(index), tries: words, key: entries.length > 0 ? "plan:" + slug + ":" + index : "", entries,
    milestone: index, redone: redoneCount(ms, legal, index), repairs: index === 6 && status !== "to-do" ? round : 0, from: -1, to: -1, at: "", folded: 0,
    stop: status === "stopped" && (step === "blocked" || step === "failed") ? step : "", entry: -1,
  };
}


/** How many moves back out of milestone `m` before entry `k` move as entry `k` does: the `#<n>` of its key. */
export function sameMoves(ms: number[], legal: boolean[], steps: string[], ats: string[], m: number, k: number): number {
  //@ requires k <= ms.length
  //@ type k nat
  //@ type n nat
  // Note: the count sameMovesBefore says.
  //@ ensures \result === sameMovesBefore(ms, legal, steps, ats, m, k, k)
  let count = 0;
  let n = 0;
  while (n < k && n < ms.length) {
    //@ invariant n <= k
    //@ invariant n <= ms.length
    //@ invariant count === sameMovesBefore(ms, legal, steps, ats, m, k, n)
    //@ decreases ms.length - n
    if (n >= 1 && n < legal.length && legal[n]! && ms[n]! < ms[n - 1]! && ms[n - 1]! === m
      && n < steps.length && n < ats.length && k >= 1 && k < steps.length && k < ats.length && steps[n - 1]! === steps[k - 1]! && steps[n]! === steps[k]! && ats[n]! === ats[k]!) count = count + 1;
    n = n + 1;
  }
  return count;
}

/**
 * The items milestone `m`'s moves back add after its own: the "+N earlier" fold of every move before foldStart, when
 * there is one, then each move shown, oldest first. An open fold shows every move.
 */
export function moveItems(slug: string, m: number, open: boolean, ms: number[], legal: boolean[], steps: string[], ats: string[], origin: number[]): GroupItem[] {
  //@ requires legal.length === ms.length && steps.length === ms.length && ats.length === ms.length && origin.length === ms.length
  //@ type k nat
  //@ type j nat
  // A milestone shows its three most recent moves back and folds every older one
  //@ ensures \result.length === (foldedMoves(ms, legal, m) > 0 ? 1 : 0) + shownMoves(ms, legal, m, open)
  //@ ensures foldedMoves(ms, legal, m) > 0 ==> isFoldItem(itemAt(\result, 0), slug, m, open, foldedMoves(ms, legal, m))
  //@ ensures forall(k: nat, (k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === m && jumpsOutOf(ms, legal, m, k) < foldedMoves(ms, legal, m)) ==> holdsEntry(itemAt(\result, 0), jumpsOutOf(ms, legal, m, k), origin, k))
  //@ ensures forall(k: nat, (k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === m && (open || jumpsOutOf(ms, legal, m, k) >= foldedMoves(ms, legal, m))) ==> isMoveItem(itemAt(\result, (foldedMoves(ms, legal, m) > 0 ? 1 : 0) + jumpsOutOf(ms, legal, m, k) - (open ? 0 : foldedMoves(ms, legal, m))), slug, m, k, ms, legal, steps, ats, origin))
  const start = foldStart(ms, legal, m);
  const older: number[] = [];
  let k = 0;
  while (k < ms.length) {
    //@ invariant k <= ms.length
    //@ invariant older.length === (jumpsOutOf(ms, legal, m, k) < foldedMoves(ms, legal, m) ? jumpsOutOf(ms, legal, m, k) : foldedMoves(ms, legal, m))
    //@ invariant forall(i: nat, (i < k && i >= 1 && i < ms.length && isJump(ms, legal, i) && ms[i - 1] === m && jumpsOutOf(ms, legal, m, i) < foldedMoves(ms, legal, m)) ==> holdsNumber(older, jumpsOutOf(ms, legal, m, i), origin, i))
    //@ decreases ms.length - k
    if (k >= 1 && k < origin.length && legal[k]! && ms[k]! < ms[k - 1]! && ms[k - 1]! === m && k < start) older.push(origin[k]!);
    k = k + 1;
  }
  const out: GroupItem[] = [];
  if (older.length > 0) {
    const label = open ? (older.length === 1 ? "fold the earlier move back" : "fold the " + older.length + " earlier moves back") : older.length + " earlier move" + (older.length === 1 ? "" : "s") + " back";
    out.push({ kind: "fold", status: "done", label, tries: "", key: foldKey(slug, m), entries: older, milestone: -1, redone: 0, repairs: 0, from: -1, to: -1, at: "", folded: older.length, stop: "", entry: -1 });
  }
  let j = 0;
  while (j < ms.length) {
    //@ invariant j <= ms.length
    //@ invariant out.length === (foldedMoves(ms, legal, m) > 0 ? 1 : 0) + (open ? jumpsOutOf(ms, legal, m, j) : (jumpsOutOf(ms, legal, m, j) < foldedMoves(ms, legal, m) ? 0 : jumpsOutOf(ms, legal, m, j) - foldedMoves(ms, legal, m)))
    //@ invariant foldedMoves(ms, legal, m) > 0 ==> isFoldItem(itemAt(out, 0), slug, m, open, foldedMoves(ms, legal, m))
    //@ invariant forall(k: nat, (k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === m && jumpsOutOf(ms, legal, m, k) < foldedMoves(ms, legal, m)) ==> holdsEntry(itemAt(out, 0), jumpsOutOf(ms, legal, m, k), origin, k))
    //@ invariant forall(k: nat, (k < j && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === m && (open || jumpsOutOf(ms, legal, m, k) >= foldedMoves(ms, legal, m))) ==> isMoveItem(itemAt(out, (foldedMoves(ms, legal, m) > 0 ? 1 : 0) + jumpsOutOf(ms, legal, m, k) - (open ? 0 : foldedMoves(ms, legal, m))), slug, m, k, ms, legal, steps, ats, origin))
    //@ decreases ms.length - j
    if (j >= 1 && j < origin.length && j < steps.length && j < ats.length && legal[j]! && ms[j]! < ms[j - 1]! && ms[j - 1]! === m && (open || j >= start)) {
      out.push({
        kind: "move", status: "done", label: "back to the " + milestoneShortName(ms[j]!), tries: "",
        key: "jump:plan:" + slug + ":" + m + ":" + steps[j - 1]! + ">" + steps[j]! + "@" + ats[j]! + "#" + sameMoves(ms, legal, steps, ats, m, j),
        entries: [origin[j]!], milestone: -1, redone: 0, repairs: 0, from: m, to: ms[j]!, at: ats[j]!, folded: 0, stop: "", entry: j,
      });
    }
    j = j + 1;
  }
  return out;
}



/** How many items milestones `from` up to `to` add, each its own, its fold and its moves back shown. */
//@ pure
export function itemsBetween(ms: number[], legal: boolean[], slug: string, expanded: string[], from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ type \result nat
  //@ decreases to
  if (to <= from) return 0;
  return itemsBetween(ms, legal, slug, expanded, from, to - 1) + itemCount(ms, legal, slug, expanded, to - 1);
}

/** Whether `item` holds the history position of entry `k` at its place `place`. */
//@ pure
export function holdsEntry(item: GroupItem, place: number, origin: number[], k: number): boolean {
  return holdsNumber(item.entries, place, origin, k);
}

/** Whether `xs` holds, at its place `place`, entry `k`'s position in the history. */
//@ pure
export function holdsNumber(xs: number[], place: number, origin: number[], k: number): boolean {
  return place >= 0 && place < xs.length && k >= 0 && k < origin.length && xs[place]! === origin[k]!;
}

/** Whether `item` is a backend's setup item: done with the backend's name once it is set up, else what it is doing, and its key. */
//@ pure
export function isSetupItem(item: GroupItem, title: string, step: string, backend: string, place: number): boolean {
  return item.kind === "setup" && item.status === (step === "setup.ready" ? "done" : "now")
    && item.label === (step === "setup.ready" ? title : step === "setup.install" ? title + ": installing it" : step === "setup.connect" ? title + ": connecting it to the project" : title + " is set up")
    && item.key === "setup:" + backend && item.entries.length === 1 && item.entries[0]! === place
    && item.tries === "" && item.milestone === -1 && item.redone === 0 && item.repairs === 0 && item.from === -1 && item.to === -1 && item.at === ""
    && item.folded === 0 && item.stop === "" && item.entry === -1;
}

/** Whether `item` is the inline check's item: now, with its note. */
//@ pure
export function isQuickItem(item: GroupItem, label: string): boolean {
  return item.kind === "quick" && item.status === "now" && item.label === label && item.key === "quick" && item.entries.length === 1 && item.entries[0]! === 0
    && item.tries === "" && item.milestone === -1 && item.redone === 0 && item.repairs === 0 && item.from === -1 && item.to === -1 && item.at === ""
    && item.folded === 0 && item.stop === "" && item.entry === -1;
}

/** Whether `item` is a move back or a fold, which a group doesn't count among its steps. */
//@ pure
export function isMoveKind(item: GroupItem): boolean {
  // Note: a move back or a fold, and nothing else, is left out of a group's steps.
  //@ ensures \result <==> (item.kind === "move" || item.kind === "fold")
  return item.kind === "move" || item.kind === "fold";
}

/** How many of the `n` items from `first` on are steps, not moves back or folds. */
//@ pure
export function stepsFrom(items: GroupItem[], first: number, n: number): number {
  //@ type first nat
  //@ type n nat
  //@ decreases n
  if (n <= 0) return 0;
  return stepsFrom(items, first, n - 1) + (isMoveKind(itemAt(items, first + (n - 1))) ? 0 : 1);
}

/** How many of the `n` items from `first` on are steps with status `status`. */
//@ pure
export function statusFrom(items: GroupItem[], status: MilestoneStatus, first: number, n: number): number {
  //@ type first nat
  //@ type n nat
  //@ decreases n
  if (n <= 0) return 0;
  return statusFrom(items, status, first, n - 1) + (!isMoveKind(itemAt(items, first + (n - 1))) && itemAt(items, first + (n - 1)).status === status ? 1 : 0);
}

/** A group's status from its steps': stopped when one stopped, done when all are, to do when none started, else now. */
//@ pure
export function groupStatus(items: GroupItem[], first: number, n: number): MilestoneStatus {
  //@ type first nat
  //@ type n nat
  return statusFrom(items, "stopped", first, n) > 0 ? "stopped"
    : statusFrom(items, "done", first, n) === stepsFrom(items, first, n) ? "done"
    : statusFrom(items, "to-do", first, n) === stepsFrom(items, first, n) ? "to-do" : "now";
}

/** Group `g` of `groups`, or a placeholder past their end. */
//@ pure
export function groupAt(groups: ItemGroup[], g: number): ItemGroup {
  //@ type g nat
  return g < groups.length ? groups[g]! : { label: "", status: "to-do", counted: false, done: 0, total: 0, first: 0, count: 0 };
}

/** A backend's setup item, for the setup entry at `place`: its name once it is set up, else what it is doing. */
export function setupItem(title: string, step: string, backend: string, place: number): GroupItem {
  // Note: the item isSetupItem describes.
  //@ ensures isSetupItem(\result, title, step, backend, place)
  const label = step === "setup.ready" ? title : step === "setup.install" ? title + ": installing it" : step === "setup.connect" ? title + ": connecting it to the project" : title + " is set up";
  return { kind: "setup", status: step === "setup.ready" ? "done" : "now", label, tries: "", key: "setup:" + backend, entries: [place], milestone: -1, redone: 0, repairs: 0, from: -1, to: -1, at: "", folded: 0, stop: "", entry: -1 };
}

/** The inline check's item, with its note as `label`. */
export function quickItem(label: string): GroupItem {
  // Note: the item isQuickItem describes.
  //@ ensures isQuickItem(\result, label)
  return { kind: "quick", status: "now", label, tries: "", key: "quick", entries: [0], milestone: -1, redone: 0, repairs: 0, from: -1, to: -1, at: "", folded: 0, stop: "", entry: -1 };
}

/**
 * The group `label` of the items `part`, which are the items from `first` on: its status from its steps', and how many
 * of them are done of how many.
 */
export function groupOf(label: string, part: GroupItem[], first: number, counted: boolean): ItemGroup {
  //@ type n nat
  // Note: the group's status and counts, over its steps.
  //@ ensures \result.label === label && \result.counted === counted && \result.first === first && \result.count === part.length
  //@ ensures \result.status === groupStatus(part, 0, part.length)
  //@ ensures \result.done === statusFrom(part, "done", 0, part.length) && \result.total === stepsFrom(part, 0, part.length)
  let steps = 0;
  let done = 0;
  let stopped = 0;
  let todo = 0;
  let n = 0;
  while (n < part.length) {
    //@ invariant n <= part.length
    //@ invariant steps === stepsFrom(part, 0, n) && done === statusFrom(part, "done", 0, n)
    //@ invariant stopped === statusFrom(part, "stopped", 0, n) && todo === statusFrom(part, "to-do", 0, n)
    //@ decreases part.length - n
    const item = part[n]!;
    if (!isMoveKind(item)) {
      steps = steps + 1;
      if (item.status === "done") done = done + 1;
      if (item.status === "stopped") stopped = stopped + 1;
      if (item.status === "to-do") todo = todo + 1;
    }
    n = n + 1;
  }
  const status: MilestoneStatus = stopped > 0 ? "stopped" : done === steps ? "done" : todo === steps ? "to-do" : "now";
  return { label, status, counted, done, total: steps, first, count: part.length };
}

/**
 * The plan the person is most likely looking at, as its place among the record's plans: the active one when the active
 * entry is a plan (-1 when no plan has its slug), else the one whose last step is latest, the first of those when two
 * are, else the first plan; -1 when there is none. `ranks` orders the plans' last steps in time, as whole numbers
 * render.ts's focusPlan computes from their times, and `moved` says which plans have a step.
 */
export function focusIndex(activeKind: string, activeSlug: string, slugs: string[], ranks: number[], moved: boolean[]): number {
  //@ requires ranks.length === slugs.length && moved.length === slugs.length
  //@ type k nat
  //@ type p nat
  // The focused plan is the active one, else the one that moved last, else the first
  //@ ensures -1 <= \result && \result < slugs.length
  //@ ensures activeKind === "plan" ==> (\result === -1 ? forall(j: nat, j < slugs.length ==> slugs[j] !== activeSlug) : (slugs[\result] === activeSlug && forall(j: nat, j < \result ==> slugs[j] !== activeSlug)))
  //@ ensures activeKind !== "plan" ==> (\result === -1 <==> slugs.length === 0)
  //@ ensures activeKind !== "plan" && \result >= 0 && !moved[\result] ==> forall(j: nat, j < slugs.length ==> !moved[j])
  //@ ensures activeKind !== "plan" && \result >= 0 && !moved[\result] ==> \result === 0
  //@ ensures activeKind !== "plan" && \result >= 0 && moved[\result] ==> forall(j: nat, j < slugs.length && moved[j] ==> !(ranks[\result] < ranks[j]) && (j < \result ==> ranks[j] < ranks[\result]))
  if (activeKind === "plan") {
    let found = -1;
    let k = 0;
    while (k < slugs.length) {
      //@ invariant k <= slugs.length
      //@ invariant -1 <= found && found < k
      //@ invariant found === -1 ? forall(j: nat, j < k ==> slugs[j] !== activeSlug) : (slugs[found] === activeSlug && forall(j: nat, j < found ==> slugs[j] !== activeSlug))
      //@ decreases slugs.length - k
      if (found === -1 && slugs[k]! === activeSlug) found = k;
      k = k + 1;
    }
    return found;
  }
  let best = -1;
  let p = 0;
  while (p < slugs.length) {
    //@ invariant p <= slugs.length
    //@ invariant -1 <= best && best < p
    //@ invariant best === -1 ? forall(j: nat, j < p ==> !moved[j]) : (moved[best] && forall(j: nat, j < p && moved[j] ==> !(ranks[best] < ranks[j]) && (j < best ==> ranks[j] < ranks[best])))
    //@ decreases slugs.length - p
    if (moved[p]! && (best === -1 || (best >= 0 && best < ranks.length && p < ranks.length && ranks[best]! < ranks[p]!))) best = p;
    p = p + 1;
  }
  return best === -1 ? (slugs.length > 0 ? 0 : -1) : best;
}

/**
 * The items of milestones `from` up to `to` of the plan `slug` on `step`: each milestone's own item, then its fold and
 * its moves back shown. `expanded` holds the fold keys the person opened.
 */
export function planItems(slug: string, from: number, to: number, step: string, at: number, finished: boolean, reviewTries: number, attackTries: number,
  ms: number[], legal: boolean[], reviews: boolean[], attacks: boolean[], repairs: boolean[], tries: number[], steps: string[], ats: string[], origin: number[],
  expanded: string[]): GroupItem[] {
  //@ requires legal.length === ms.length && reviews.length === ms.length && attacks.length === ms.length && repairs.length === ms.length && tries.length === ms.length
  //@ requires steps.length === ms.length && ats.length === ms.length && origin.length === ms.length
  //@ requires from <= to
  //@ type from nat
  //@ type to nat
  //@ type i nat
  //@ type t nat
  // Note: each milestone adds its own item, its fold and the moves back it shows, in milestone order.
  //@ ensures \result.length === itemsBetween(ms, legal, slug, expanded, from, to)
  // Every milestone before the plan's is done, every one after it is to do, and the plan's own is done, stopped or now
  //@ ensures forall(i: nat, from <= i && i < to ==> isMilestoneItem(itemAt(\result, itemsBetween(ms, legal, slug, expanded, from, i)), slug, i, step, at, finished, reviewTries, attackTries, ms, legal, steps, reviews, attacks, repairs, tries))
  // Note: each milestone's recorded steps, each entry at it in order.
  //@ ensures forall(i: nat, forall(k: nat, (from <= i && i < to && k < ms.length && ms[k] === i) ==> holdsEntry(itemAt(\result, itemsBetween(ms, legal, slug, expanded, from, i)), atMilestone(ms, i, k), origin, k)))
  // A milestone shows its three most recent moves back and folds every older one
  //@ ensures forall(i: nat, (from <= i && i < to && foldedMoves(ms, legal, i) > 0) ==> isFoldItem(itemAt(\result, itemsBetween(ms, legal, slug, expanded, from, i) + 1), slug, i, expanded.includes(foldKey(slug, i)), foldedMoves(ms, legal, i)))
  //@ ensures forall(i: nat, forall(k: nat, (from <= i && i < to && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && jumpsOutOf(ms, legal, i, k) < foldedMoves(ms, legal, i)) ==> holdsEntry(itemAt(\result, itemsBetween(ms, legal, slug, expanded, from, i) + 1), jumpsOutOf(ms, legal, i, k), origin, k)))
  //@ ensures forall(i: nat, forall(k: nat, (from <= i && i < to && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && (expanded.includes(foldKey(slug, i)) || jumpsOutOf(ms, legal, i, k) >= foldedMoves(ms, legal, i))) ==> isMoveItem(itemAt(\result, itemsBetween(ms, legal, slug, expanded, from, i) + 1 + (foldedMoves(ms, legal, i) > 0 ? 1 : 0) + jumpsOutOf(ms, legal, i, k) - (expanded.includes(foldKey(slug, i)) ? 0 : foldedMoves(ms, legal, i))), slug, i, k, ms, legal, steps, ats, origin)))
  let out: GroupItem[] = [];
  let i = from;
  while (i < to) {
    //@ invariant from <= i && i <= to
    //@ invariant out.length === itemsBetween(ms, legal, slug, expanded, from, i)
    //@ invariant forall(p: nat, from <= p && p < i ==> isMilestoneItem(itemAt(out, itemsBetween(ms, legal, slug, expanded, from, p)), slug, p, step, at, finished, reviewTries, attackTries, ms, legal, steps, reviews, attacks, repairs, tries))
    //@ invariant forall(p: nat, forall(k: nat, (from <= p && p < i && k < ms.length && ms[k] === p) ==> holdsEntry(itemAt(out, itemsBetween(ms, legal, slug, expanded, from, p)), atMilestone(ms, p, k), origin, k)))
    //@ invariant forall(p: nat, (from <= p && p < i && foldedMoves(ms, legal, p) > 0) ==> isFoldItem(itemAt(out, itemsBetween(ms, legal, slug, expanded, from, p) + 1), slug, p, expanded.includes(foldKey(slug, p)), foldedMoves(ms, legal, p)))
    //@ invariant forall(p: nat, forall(k: nat, (from <= p && p < i && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === p && jumpsOutOf(ms, legal, p, k) < foldedMoves(ms, legal, p)) ==> holdsEntry(itemAt(out, itemsBetween(ms, legal, slug, expanded, from, p) + 1), jumpsOutOf(ms, legal, p, k), origin, k)))
    //@ invariant forall(p: nat, forall(k: nat, (from <= p && p < i && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === p && (expanded.includes(foldKey(slug, p)) || jumpsOutOf(ms, legal, p, k) >= foldedMoves(ms, legal, p))) ==> isMoveItem(itemAt(out, itemsBetween(ms, legal, slug, expanded, from, p) + 1 + (foldedMoves(ms, legal, p) > 0 ? 1 : 0) + jumpsOutOf(ms, legal, p, k) - (expanded.includes(foldKey(slug, p)) ? 0 : foldedMoves(ms, legal, p))), slug, p, k, ms, legal, steps, ats, origin)))
    //@ decreases to - i
    const own = milestoneItem(slug, i, step, at, finished, reviewTries, attackTries, ms, legal, steps, reviews, attacks, repairs, tries, origin);
    const moves = moveItems(slug, i, expanded.includes(foldKey(slug, i)), ms, legal, steps, ats, origin);
    out = [...out, own, ...moves];
    i = i + 1;
  }
  return out;
}

/**
 * The groups the checklist and the graph draw, and their items: the backends' setup when there is any, then the inline
 * check when it is the active entry, else the focused plan's Plan, Prove and Ship, each with its milestones in order
 * and their moves back; no plan groups when there is no focused plan (`focus` below 0). The setup entries give each
 * backend's title, step and id; the plan's arrays are its plan steps, as planItems reads them.
 */
export function progressGroupsOf(titles: string[], setupSteps: string[], backends: string[], quickShown: boolean, quickLabel: string, focus: number,
  slug: string, step: string, at: number, finished: boolean, reviewTries: number, attackTries: number,
  ms: number[], legal: boolean[], reviews: boolean[], attacks: boolean[], repairs: boolean[], tries: number[], steps: string[], ats: string[], origin: number[],
  expanded: string[]): ItemGroups {
  //@ requires setupSteps.length === titles.length && backends.length === titles.length
  //@ requires legal.length === ms.length && reviews.length === ms.length && attacks.length === ms.length && repairs.length === ms.length && tries.length === ms.length
  //@ requires steps.length === ms.length && ats.length === ms.length && origin.length === ms.length
  //@ type s nat
  //@ type p nat
  // The groups are Set up when there is setup, then the inline check, or Plan, Prove and Ship when a plan is focused, and nothing more
  //@ ensures \result.groups.length === (titles.length > 0 ? 1 : 0) + (quickShown ? 1 : (focus >= 0 ? 3 : 0))
  //@ ensures titles.length > 0 ==> isGroup(groupAt(\result.groups, 0), "Set up", false, \result.items.slice(0, titles.length), 0)
  //@ ensures quickShown ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 1 : 0), "Quick check", false, \result.items.slice(titles.length, titles.length + 1), titles.length)
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 1 : 0), "Plan", true, \result.items.slice(titles.length, titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5)), titles.length)
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 2 : 1), "Prove", true, \result.items.slice(titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7)), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5))
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 3 : 2), "Ship", true, \result.items.slice(titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7) + itemsBetween(ms, legal, slug, expanded, 7, 8)), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7))
  // Note: the items are the setup's, then the inline check's or the plan's, and nothing more.
  //@ ensures \result.items.length === titles.length + (quickShown ? 1 : (focus >= 0 ? itemsBetween(ms, legal, slug, expanded, 0, 8) : 0))
  //@ ensures forall(s: nat, s < titles.length ==> isSetupItem(itemAt(\result.items, s), titles[s], setupSteps[s], backends[s], s))
  //@ ensures quickShown ==> isQuickItem(itemAt(\result.items, titles.length), quickLabel)
  // Every milestone before the plan's is done, every one after it is to do, and the plan's own is done, stopped or now
  //@ ensures forall(i: nat, (!quickShown && focus >= 0 && i < 8) ==> isMilestoneItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i)), slug, i, step, at, finished, reviewTries, attackTries, ms, legal, steps, reviews, attacks, repairs, tries))
  // Note: each milestone's recorded steps, each entry at it in order.
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k < ms.length && ms[k] === i) ==> holdsEntry(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i)), atMilestone(ms, i, k), origin, k)))
  // A milestone shows its three most recent moves back and folds every older one
  //@ ensures forall(i: nat, (!quickShown && focus >= 0 && i < 8 && foldedMoves(ms, legal, i) > 0) ==> isFoldItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1), slug, i, expanded.includes(foldKey(slug, i)), foldedMoves(ms, legal, i)))
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && jumpsOutOf(ms, legal, i, k) < foldedMoves(ms, legal, i)) ==> holdsEntry(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1), jumpsOutOf(ms, legal, i, k), origin, k)))
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && (expanded.includes(foldKey(slug, i)) || jumpsOutOf(ms, legal, i, k) >= foldedMoves(ms, legal, i))) ==> isMoveItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1 + (foldedMoves(ms, legal, i) > 0 ? 1 : 0) + jumpsOutOf(ms, legal, i, k) - (expanded.includes(foldKey(slug, i)) ? 0 : foldedMoves(ms, legal, i))), slug, i, k, ms, legal, steps, ats, origin)))
  const setup: GroupItem[] = [];
  let s = 0;
  while (s < titles.length) {
    //@ invariant s <= titles.length
    //@ invariant setup.length === s
    //@ invariant forall(j: nat, j < s ==> isSetupItem(itemAt(setup, j), titles[j], setupSteps[j], backends[j], j))
    //@ decreases titles.length - s
    setup.push(setupItem(titles[s]!, setupSteps[s]!, backends[s]!, s));
    s = s + 1;
  }
  const planned = !quickShown && focus >= 0;
  const quick = quickShown ? [quickItem(quickLabel)] : [];
  const planning = planned ? planItems(slug, 0, 5, step, at, finished, reviewTries, attackTries, ms, legal, reviews, attacks, repairs, tries, steps, ats, origin, expanded) : [];
  const proving = planned ? planItems(slug, 5, 7, step, at, finished, reviewTries, attackTries, ms, legal, reviews, attacks, repairs, tries, steps, ats, origin, expanded) : [];
  const shipping = planned ? planItems(slug, 7, 8, step, at, finished, reviewTries, attackTries, ms, legal, reviews, attacks, repairs, tries, steps, ats, origin, expanded) : [];
  const items = [...setup, ...quick, ...planning, ...proving, ...shipping];
  const firstProve = titles.length + planning.length;
  const firstShip = firstProve + proving.length;
  const setupGroup = groupOf("Set up", items.slice(0, titles.length), 0, false);
  const quickGroup = groupOf("Quick check", items.slice(titles.length, titles.length + 1), titles.length, false);
  const planGroup = groupOf("Plan", items.slice(titles.length, firstProve), titles.length, true);
  const proveGroup = groupOf("Prove", items.slice(firstProve, firstShip), firstProve, true);
  const shipGroup = groupOf("Ship", items.slice(firstShip, firstShip + shipping.length), firstShip, true);
  const stages: ItemGroup[] = quickShown ? [quickGroup] : planned ? [planGroup, proveGroup, shipGroup] : [];
  const groups: ItemGroup[] = titles.length > 0 ? [setupGroup, ...stages] : stages;
  return { groups, items };
}

/** Whether `group` is the group `label` of the items `part`, the items from `first` on, with its status and counts from its steps'. */
//@ pure
export function isGroup(group: ItemGroup, label: string, counted: boolean, part: GroupItem[], first: number): boolean {
  return group.label === label && group.counted === counted && group.first === first && group.count === part.length
    && group.status === groupStatus(part, 0, part.length) && group.done === statusFrom(part, "done", 0, part.length) && group.total === stepsFrom(part, 0, part.length);
}

// jumpsInto, jumpsOutOf, roundStart, repairsBetween and lastTryIn define what the contracts above mean. They recurse once
// for each entry, so a long history can overflow the stack: the code calls the loops that the contracts tie to them.

// The proof tests of these rules live here: their contracts name the helpers above, which lsc carries only within this file.
// pdd_spot: The first entry does not count as a jump landing on its milestone.
//@ ensures \result === 0
export function spotFirstEntryNotRedone(): number {
  const ms = [2];
  const legal = [true];
  return redoneCount(ms, legal, 2);
}

// pdd_spot: Staying on a milestone does not count as a jump landing on it.
//@ ensures \result === 0
export function spotEqualMilestonesNotRedone(): number {
  const ms = [0, 1, 1];
  const legal = [true, true, true];
  return redoneCount(ms, legal, 1);
}

// pdd_spot: The redo count includes jumps landing on a milestone but not jumps leaving it.
//@ ensures \result === 2
export function spotJumpsLandingOnMilestone(): number {
  const ms = [0, 1, 2, 1, 2, 1, 0];
  const legal = [true, true, true, true, true, true, true];
  return redoneCount(ms, legal, 1);
}

// pdd_spot: A history with one entry has no jumps out of its milestone.
//@ ensures \result === 0
export function spotSingleEntryNotLeft(): number {
  const ms = [2];
  const legal = [true];
  return leftCount(ms, legal, 2);
}

// pdd_spot: Staying on a milestone does not count as a jump leaving it.
//@ ensures \result === 0
export function spotEqualMilestonesNotLeft(): number {
  const ms = [0, 1, 1];
  const legal = [true, true, true];
  return leftCount(ms, legal, 1);
}

// pdd_spot: The departure count includes jumps leaving a milestone but not jumps landing on it.
//@ ensures \result === 1
export function spotJumpsLeavingMilestone(): number {
  const ms = [0, 1, 2, 1, 2, 1, 0];
  const legal = [true, true, true, true, true, true, true];
  return leftCount(ms, legal, 1);
}

// pdd_spot: Exactly three jumps out of a milestone leave the history unfolded.
//@ ensures \result === 0
export function spotThreeJumpsDoNotFold(): number {
  const ms = [0, 1, 2, 1, 2, 1, 2, 1];
  const legal = [true, true, true, true, true, true, true, true];
  return foldStart(ms, legal, 2);
}

// pdd_spot: With four jumps out of a milestone, the visible history starts at the entry for its third most recent jump out.
//@ ensures \result === 4
export function spotFourJumpsFoldToThirdMostRecent(): number {
  const ms = [0, 2, 1, 2, 1, 2, 1, 0, 2, 1];
  const legal = [true, true, true, true, true, true, true, true, true, true];
  return foldStart(ms, legal, 2);
}

// pdd_spot: Repairs made before the last planning entry do not count in the current round.
//@ ensures \result === 1
export function spotRepairsAfterLastPlanningEntry(): number {
  const ms = [5, 6, 6, 1, 5, 6, 6, 4, 5, 6, 6];
  const repairs = [false, false, true, false, false, false, true, false, false, false, true];
  const legal = [true, true, true, true, true, true, true, true, true, true, true];
  return repairCount(ms, legal, repairs);
}

// pdd_spot: Without a planning entry, all repairs count, including one at the first entry.
//@ ensures \result === 2
export function spotRepairsWithoutPlanning(): number {
  const ms = [6, 6, 6, 7];
  const repairs = [true, false, true, false];
  const legal = [true, true, true, true];
  return repairCount(ms, legal, repairs);
}

// pdd_spot: Writing the code and its proof is not planning, so a repair before it still counts in the round.
//@ ensures \result === 2
export function spotCodeEntryIsNotPlanning(): number {
  const ms = [6, 5, 6];
  const repairs = [true, false, true];
  const legal = [true, true, true];
  return repairCount(ms, legal, repairs);
}

// pdd_spot: A move back that the record's rules refuse, such as from a passing proof back to writing the code, is no move back.
//@ ensures \result === 0
export function spotRefusedMoveNotRedone(): number {
  const ms = [0, 1, 2, 3, 4, 5, 6, 5];
  const legal = [true, true, true, true, true, true, true, false];
  return redoneCount(ms, legal, 5);
}

// pdd_spot: The same move counts once the record's rules allow it, as from security testing back to writing the code.
//@ ensures \result === 1
export function spotAllowedMoveRedone(): number {
  const ms = [0, 1, 2, 3, 4, 5, 6, 5];
  const legal = [true, true, true, true, true, true, true, true];
  return redoneCount(ms, legal, 5);
}

// pdd_spot: A loop that started over at try 1 took as many tries as its last round, not its longest.
//@ ensures \result === 2
export function spotTriesAfterRestart(): number {
  const flags = [false, true, true, true, false, true, true];
  const tries = [1, 1, 2, 3, 1, 1, 2];
  return lastTry(flags, tries);
}

// pdd_spot: A loop with no recorded step took no tries.
//@ ensures \result === 0
export function spotNoTries(): number {
  const flags = [false, false];
  const tries = [1, 1];
  return lastTry(flags, tries);
}

// pdd_spot: While the reviewers are on their second try, their milestone says which try of five it is.
//@ ensures \result === "try 2 of 5"
export function spotReviewersOnTheirTry(): string {
  const made = milestoneItem("refunds", 2, "plan.review", 2, false, 2, 0, [0, 1, 2], [true, true, true], ["plan.intent", "plan.spec", "plan.review"], [false, false, true], [false, false, false],
    [false, false, false], [1, 1, 2], [0, 1, 2]);
  return made.tries;
}

// pdd_spot: Once the plan is written, the reviewers' loop shows the tries it took.
//@ ensures \result === "2 tries"
export function spotFinishedLoopTries(): string {
  const made = milestoneItem("refunds", 2, "plan.write", 3, false, 2, 0, [1, 2, 2, 3], [true, true, true, true], ["plan.spec", "plan.review", "plan.review", "plan.write"], [false, true, true, false],
    [false, false, false, false], [false, false, false, false], [1, 1, 2, 1], [0, 1, 2, 3]);
  return made.tries;
}

// pdd_spot: A backend's setup that is still installing says so after the backend's name.
//@ ensures \result === "Verus: installing it"
export function spotSetupInstalling(): string {
  const made = setupItem("Verus", "setup.install", "verus", 0);
  return made.label;
}

// pdd_spot: With no focused plan, the only group is the backends' setup.
//@ ensures \result === 1
export function spotNoPlanNoPlanGroups(): number {
  const none = -1;
  const made = progressGroupsOf(["Verus"], ["setup.ready"], ["verus"], false, "", none, "", "", none, false, 0, 0, [], [], [], [], [], [], [], [], [], []);
  return made.groups.length;
}

// pdd_spot: A focused plan adds its Plan, Prove and Ship groups after the setup.
//@ ensures \result === 4
export function spotPlanAddsItsStages(): number {
  const before = -1;
  const made = progressGroupsOf(["Verus"], ["setup.ready"], ["verus"], false, "", 0, "refunds", "", before, false, 0, 0, [], [], [], [], [], [], [], [], [], []);
  return made.groups.length;
}

// pdd_spot: With the inline check active, the groups are the setup and the check, and no plan, even with one focused.
//@ ensures \result === 2
export function spotQuickCheckShown(): number {
  const before = -1;
  const made = progressGroupsOf(["Verus"], ["setup.ready"], ["verus"], true, "Checking", 0, "refunds", "", before, false, 0, 0, [], [], [], [], [], [], [], [], [], []);
  return made.groups.length;
}

// pdd_spot: A loop that went back into planning and proved without a new attack shows no tries from the old round.
//@ ensures \result === ""
export function spotNoStaleAttacks(): string {
  const made = milestoneItem("refunds", 6, "proved", 6, true, 0, 0, [5, 6, 6, 1, 1, 2, 3, 4, 4, 5, 6],
    [true, true, true, true, true, true, true, true, true, true, true],
    ["prove.implement", "prove.attack", "prove.attack", "plan.spec", "plan.check", "plan.review", "plan.write", "plan.ready", "approved", "prove.implement", "proved"], [false, false, false, false, false, true, false, false, false, false, false],
    [false, true, true, false, false, false, false, false, false, false, false], [false, false, false, false, false, false, false, false, false, false, false],
    [1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  return made.tries;
}

// pdd_spot: Once security testing sends the plan back into planning, the reviewers count only their new round: one clean try shows none.
//@ ensures \result === ""
export function spotReviewersNewRound(): string {
  const made = milestoneItem("refunds", 2, "prove.attack", 6, false, 0, 1, [2, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5, 6],
    [true, true, true, true, true, true, true, true, true, true, true, true, true],
    ["plan.review", "plan.spec", "plan.review", "plan.write", "approved", "prove.implement", "prove.attack", "plan.spec", "plan.review", "plan.write", "approved", "prove.implement", "prove.attack"],
    [true, false, true, false, false, false, false, false, true, false, false, false, false],
    [false, false, false, false, false, false, true, false, false, false, false, false, true],
    [false, false, false, false, false, false, false, false, false, false, false, false, false],
    [1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  return made.tries;
}

// pdd_spot: Only the reviewers' milestone says which review try the plan is on, whatever step it is given.
//@ ensures \result === ""
export function spotReviewTryOnItsMilestone(): string {
  const made = milestoneItem("refunds", 0, "plan.review", 0, false, 3, 0, [0], [true], ["plan.intent"], [false], [false], [false], [1], [0]);
  return made.tries;
}

// pdd_spot: Security testing under way shows the repairs of its current round.
//@ ensures \result === 1
export function spotRoundRepairs(): number {
  const made = milestoneItem("refunds", 6, "prove.attack", 6, false, 0, 2, [4, 5, 6, 6, 6], [true, true, true, true, true], ["approved", "prove.implement", "prove.attack", "prove.repair", "prove.attack"],
    [false, false, false, false, false], [false, false, true, false, true], [false, false, false, true, false], [1, 1, 1, 1, 2], [0, 1, 2, 3, 4]);
  return made.repairs;
}

// pdd_spot: Blocked security testing is stopped on the blocked step.
//@ ensures \result === "blocked"
export function spotStoppedOnBlocked(): string {
  const made = milestoneItem("refunds", 6, "blocked", 6, false, 0, 0, [5, 6], [true, true], ["prove.implement", "blocked"], [false, false], [false, true], [false, false], [1, 1], [0, 1]);
  return made.stop;
}

// pdd_spot: Five moves back from the reviewers with the fold shut fold the two oldest into one item.
//@ ensures \result === "2 earlier moves back"
export function spotFoldShut(): string {
  const made = moveItems("refunds", 2, false, [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1], [true, true, true, true, true, true, true, true, true, true, true],
    ["plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec"],
    ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const item = itemAt(made, 0);
  return item.label;
}

// pdd_spot: With the fold shut, the fold and the three most recent moves back show.
//@ ensures \result === 4
export function spotFoldShutShowsThree(): number {
  const made = moveItems("refunds", 2, false, [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1], [true, true, true, true, true, true, true, true, true, true, true],
    ["plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec"],
    ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  return made.length;
}

// pdd_spot: An open fold says it folds them again, and every move back shows.
//@ ensures \result === "fold the 2 earlier moves back"
export function spotFoldOpen(): string {
  const made = moveItems("refunds", 2, true, [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1], [true, true, true, true, true, true, true, true, true, true, true],
    ["plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec"],
    ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const item = itemAt(made, 0);
  return item.label;
}

// pdd_spot: With the fold open, the fold and all five moves back show.
//@ ensures \result === 6
export function spotFoldOpenShowsAll(): number {
  const made = moveItems("refunds", 2, true, [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1], [true, true, true, true, true, true, true, true, true, true, true],
    ["plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec"],
    ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  return made.length;
}

// pdd_spot: The first of two identical moves back, from the same step to the same step at the same time, is #0.
//@ ensures \result === "jump:plan:refunds:2:plan.review>plan.spec@c#0"
export function spotFirstSameMove(): string {
  const made = moveItems("refunds", 2, false, [1, 2, 1, 2, 1], [true, true, true, true, true], ["plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec"],
    ["a", "b", "c", "d", "c"], [0, 1, 2, 3, 4]);
  const item = itemAt(made, 0);
  return item.key;
}

// pdd_spot: The second of the two is #1, so the two keys differ.
//@ ensures \result === "jump:plan:refunds:2:plan.review>plan.spec@c#1"
export function spotSecondSameMove(): string {
  const made = moveItems("refunds", 2, false, [1, 2, 1, 2, 1], [true, true, true, true, true], ["plan.spec", "plan.review", "plan.spec", "plan.review", "plan.spec"],
    ["a", "b", "c", "d", "c"], [0, 1, 2, 3, 4]);
  const item = itemAt(made, 1);
  return item.key;
}

// pdd_spot: A move back from another step at the same time is another move, so it is #0 too.
//@ ensures \result === "jump:plan:refunds:2:plan.check>plan.spec@c#0"
export function spotOtherSourceMove(): string {
  const made = moveItems("refunds", 2, false, [1, 2, 1, 2, 1], [true, true, true, true, true], ["plan.spec", "plan.review", "plan.spec", "plan.check", "plan.spec"],
    ["a", "b", "c", "d", "c"], [0, 1, 2, 3, 4]);
  const item = itemAt(made, 1);
  return item.key;
}

// pdd_spot: A group with a stopped step is stopped, whatever its other steps.
//@ ensures \result === "stopped"
export function spotStoppedGroup(): MilestoneStatus {
  const made = groupOf("Prove", [
    { kind: "milestone", status: "done", label: "", tries: "", key: "", entries: [], milestone: 5, redone: 0, repairs: 0, from: -1, to: -1, at: "", folded: 0, stop: "", entry: -1 },
    { kind: "move", status: "done", label: "", tries: "", key: "", entries: [], milestone: -1, redone: 0, repairs: 0, from: 6, to: 1, at: "", folded: 0, stop: "", entry: 3 },
    { kind: "milestone", status: "stopped", label: "", tries: "", key: "", entries: [], milestone: 6, redone: 0, repairs: 0, from: -1, to: -1, at: "", folded: 0, stop: "blocked", entry: -1 },
  ], 5, true);
  return made.status;
}

// pdd_spot: A group counts its steps and not its moves back: one of two done.
//@ ensures \result === 2
export function spotGroupCountsSteps(): number {
  const made = groupOf("Prove", [
    { kind: "milestone", status: "done", label: "", tries: "", key: "", entries: [], milestone: 5, redone: 0, repairs: 0, from: -1, to: -1, at: "", folded: 0, stop: "", entry: -1 },
    { kind: "move", status: "done", label: "", tries: "", key: "", entries: [], milestone: -1, redone: 0, repairs: 0, from: 6, to: 1, at: "", folded: 0, stop: "", entry: 3 },
    { kind: "milestone", status: "stopped", label: "", tries: "", key: "", entries: [], milestone: 6, redone: 0, repairs: 0, from: -1, to: -1, at: "", folded: 0, stop: "blocked", entry: -1 },
  ], 5, true);
  return made.total;
}

// pdd_spot: Back into planning right after approval, the reviewers start a new round: one clean review shows no tries.
//@ ensures \result === ""
export function spotApprovedBackToContracts(): string {
  const made = milestoneItem("refunds", 2, "plan.write", 3, false, 0, 0, [0, 0, 1, 1, 2, 1, 2, 3, 4, 4, 1, 2, 3],
    [true, true, true, true, true, true, true, true, true, true, true, true, true],
    ["plan.intent", "plan.backend", "plan.spec", "plan.check", "plan.review", "plan.spec", "plan.review", "plan.write", "plan.ready", "approved", "plan.spec", "plan.review", "plan.write"],
    [false, false, false, false, true, false, true, false, false, false, false, true, false],
    [false, false, false, false, false, false, false, false, false, false, false, false, false],
    [false, false, false, false, false, false, false, false, false, false, false, false, false],
    [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  return made.tries;
}

// pdd_spot: Back into planning after approval with no review yet, the reviewers' old round shows nothing.
//@ ensures \result === ""
export function spotApprovedBackNoReview(): string {
  const made = milestoneItem("refunds", 2, "plan.write", 3, false, 0, 0, [0, 0, 1, 1, 2, 1, 2, 3, 4, 4, 1, 3],
    [true, true, true, true, true, true, true, true, true, true, true, true],
    ["plan.intent", "plan.backend", "plan.spec", "plan.check", "plan.review", "plan.spec", "plan.review", "plan.write", "plan.ready", "approved", "plan.spec", "plan.write"],
    [false, false, false, false, true, false, true, false, false, false, false, false],
    [false, false, false, false, false, false, false, false, false, false, false, false],
    [false, false, false, false, false, false, false, false, false, false, false, false],
    [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  return made.tries;
}

// pdd_spot: From approval on into proving, the reviewers' round goes on: their two tries still show.
//@ ensures \result === "2 tries"
export function spotApprovedOnIntoProving(): string {
  const made = milestoneItem("refunds", 2, "prove.attack", 6, false, 0, 1, [1, 2, 1, 2, 3, 4, 4, 5, 6],
    [true, true, true, true, true, true, true, true, true],
    ["plan.spec", "plan.review", "plan.spec", "plan.review", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack"],
    [false, true, false, true, false, false, false, false, false], [false, false, false, false, false, false, false, false, true],
    [false, false, false, false, false, false, false, false, false], [1, 1, 1, 2, 1, 1, 1, 1, 1], [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  return made.tries;
}

// pdd_spot: A refused move from security testing back to approval starts no round: the reviewers keep their two tries.
//@ ensures \result === "2 tries"
export function spotRefusedReentryKeepsReviews(): string {
  const made = milestoneItem("refunds", 2, "proved", 6, true, 0, 0, [1, 2, 2, 3, 4, 4, 5, 6, 6, 6, 4, 5, 6],
    [true, true, true, true, true, true, true, true, true, true, false, true, true],
    ["plan.spec", "plan.review", "plan.review", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack", "prove.repair", "prove.attack", "approved", "prove.implement", "proved"],
    [false, true, true, false, false, false, false, false, false, false, false, false, false],
    [false, false, false, false, false, false, false, true, false, true, false, false, false],
    [false, false, false, false, false, false, false, false, true, false, false, false, false],
    [1, 1, 2, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  return made.tries;
}

// pdd_spot: The same refused move leaves security testing its two tries.
//@ ensures \result === "2 tries"
export function spotRefusedReentryKeepsAttacks(): string {
  const made = milestoneItem("refunds", 6, "proved", 6, true, 0, 0, [1, 2, 2, 3, 4, 4, 5, 6, 6, 6, 4, 5, 6],
    [true, true, true, true, true, true, true, true, true, true, false, true, true],
    ["plan.spec", "plan.review", "plan.review", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack", "prove.repair", "prove.attack", "approved", "prove.implement", "proved"],
    [false, true, true, false, false, false, false, false, false, false, false, false, false],
    [false, false, false, false, false, false, false, true, false, true, false, false, false],
    [false, false, false, false, false, false, false, false, true, false, false, false, false],
    [1, 1, 2, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  return made.tries;
}

// pdd_spot: The same refused move leaves security testing its repair.
//@ ensures \result === 1
export function spotRefusedReentryKeepsRepairs(): number {
  const made = milestoneItem("refunds", 6, "proved", 6, true, 0, 0, [1, 2, 2, 3, 4, 4, 5, 6, 6, 6, 4, 5, 6],
    [true, true, true, true, true, true, true, true, true, true, false, true, true],
    ["plan.spec", "plan.review", "plan.review", "plan.write", "plan.ready", "approved", "prove.implement", "prove.attack", "prove.repair", "prove.attack", "approved", "prove.implement", "proved"],
    [false, true, true, false, false, false, false, false, false, false, false, false, false],
    [false, false, false, false, false, false, false, true, false, true, false, false, false],
    [false, false, false, false, false, false, false, false, true, false, false, false, false],
    [1, 1, 2, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  return made.repairs;
}

// pdd_spot: Five moves back from the reviewers are five moves for the chart: none is folded.
//@ ensures \result === 5
export function spotAllFiveMoves(): number {
  const made = allMoves([1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1], [true, true, true, true, true, true, true, true, true, true, true], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  return made.length;
}

// pdd_spot: The oldest of them, the one the checklist folds first, is the chart's first move, at its place in the history.
//@ ensures \result === 2
export function spotOldestMoveFirst(): number {
  const made = allMoves([1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1], [true, true, true, true, true, true, true, true, true, true, true], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const first = moveAt(made, 0);
  return first.entry;
}

// pdd_spot: A move back from security testing to the contracts leaves 6 for 1, and a refused one is no move.
//@ ensures \result === 6
export function spotMoveFromSecurity(): number {
  const made = allMoves([5, 6, 1, 4, 5, 6, 1], [true, true, true, true, true, true, false], [0, 2, 3, 4, 5, 6, 8]);
  const first = moveAt(made, 0);
  return made.length === 1 ? first.from : -1;
}

// pdd_spot: A stage holding a fold counts its steps alone: a step, a fold, a move back and a step make two steps.
//@ ensures \result === 2
export function spotFoldNotCounted(): number {
  const made = groupOf("Prove", [
    { kind: "milestone", status: "to-do", label: "", tries: "", key: "", entries: [], milestone: 5, redone: 0, repairs: 0, from: -1, to: -1, at: "", folded: 0, stop: "", entry: -1 },
    { kind: "fold", status: "done", label: "", tries: "", key: "", entries: [], milestone: -1, redone: 0, repairs: 0, from: -1, to: -1, at: "", folded: 1, stop: "", entry: -1 },
    { kind: "move", status: "done", label: "", tries: "", key: "", entries: [], milestone: -1, redone: 0, repairs: 0, from: 6, to: 1, at: "", folded: 0, stop: "", entry: 3 },
    { kind: "milestone", status: "to-do", label: "", tries: "", key: "", entries: [], milestone: 6, redone: 0, repairs: 0, from: -1, to: -1, at: "", folded: 0, stop: "", entry: -1 },
  ], 5, true);
  return made.total;
}

// pdd_spot: Security testing's fold has a key of its own, apart from the reviewers'.
//@ ensures \result === "fold:plan:refunds:6"
export function spotSecurityFoldKey(): string {
  const made = moveItems("refunds", 6, false, [5, 6, 1, 4, 5, 6, 1, 4, 5, 6, 1, 4, 5, 6, 1, 4, 5, 6, 1],
    [true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true],
    ["prove.implement", "prove.attack", "plan.spec", "approved", "prove.implement", "prove.attack", "plan.spec", "approved", "prove.implement", "prove.attack", "plan.spec", "approved", "prove.implement", "prove.attack", "plan.spec", "approved", "prove.implement", "prove.attack", "plan.spec"],
    ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n", "o", "p", "q", "r", "s"],
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
  const item = itemAt(made, 0);
  return item.key;
}
