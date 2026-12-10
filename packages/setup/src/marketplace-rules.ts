/**
 * The rules setup decides an agent's plugin marketplace and OpenCode's plugin list by, as functions of what the caller
 * read: who holds the marketplace named pdd-kit, what adding or removing it does, and which plugin entries stay. The
 * caller runs the agent's commands, reads its lists and settings, and passes in what it found.
 */

/** Who holds the marketplace that serves this PDD Kit in an agent: this PDD Kit, another source, nobody, or setup can't tell. */
export type Holder = "ours" | "other" | "none" | "unknown";

/**
 * What adding the marketplace does: use the one this PDD Kit holds, add one, or refuse, because another source holds the
 * name or the agent's list can't be read.
 */
export type AddStep = "use" | "add" | "refuse-other" | "refuse-unread";

/**
 * What removing it does: remove the one this PDD Kit holds, keep another source's, do nothing when there is none, or
 * refuse because the agent's list can't be read.
 */
export type RemoveStep = "remove" | "keep" | "nothing" | "refuse-unread";

/**
 * Who holds the marketplace named pdd-kit, from one agent's list of marketplaces: `read` says the list could be read,
 * `found` that it names a marketplace pdd-kit, and `sameRoot` that the folder it comes from is this PDD Kit's.
 */
export function namedHolder(read: boolean, found: boolean, sameRoot: boolean): Holder {
  // The marketplace rule counts the marketplace named pdd-kit as this PDD Kit's only when the agent's list reads, names it, and shows it comes from this PDD Kit's folder
  //@ ensures \result === "ours" <==> (read && found && sameRoot)
  //@ ensures \result === "other" <==> (read && found && !sameRoot)
  //@ ensures \result === "none" <==> (read && !found)
  //@ ensures \result === "unknown" <==> !read
  if (!read) return "unknown";
  if (!found) return "none";
  return sameRoot ? "ours" : "other";
}

/** What adding the marketplace that serves this PDD Kit does, given who holds the name pdd-kit in the agent. */
export function addStep(holder: Holder): AddStep {
  // The marketplace rule adds the marketplace named pdd-kit only when the agent has none, reuses the one this PDD Kit holds, and never takes over one from another source
  //@ ensures \result === "add" <==> holder === "none"
  //@ ensures \result === "use" <==> holder === "ours"
  //@ ensures \result === "refuse-other" <==> holder === "other"
  //@ ensures \result === "refuse-unread" <==> holder === "unknown"
  if (holder === "ours") return "use";
  if (holder === "none") return "add";
  if (holder === "other") return "refuse-other";
  return "refuse-unread";
}

/** What removing the marketplace that serves this PDD Kit does, given who holds the name pdd-kit in the agent. */
export function removeStep(holder: Holder): RemoveStep {
  // The marketplace rule removes the marketplace named pdd-kit only when this PDD Kit holds it, and keeps one from another source
  //@ ensures \result === "remove" <==> holder === "ours"
  //@ ensures \result === "keep" <==> holder === "other"
  //@ ensures \result === "nothing" <==> holder === "none"
  //@ ensures \result === "refuse-unread" <==> holder === "unknown"
  if (holder === "ours") return "remove";
  if (holder === "other") return "keep";
  if (holder === "none") return "nothing";
  return "refuse-unread";
}

/** Whether OpenCode's plugin list holds this PDD Kit's entry, given which of its entries are this PDD Kit's. */
export function listsOurPlugin(isOurs: boolean[]): boolean {
  //@ type i nat
  // The plugin list rule finds this PDD Kit's OpenCode entry exactly when the list holds it
  //@ ensures \result <==> exists(k: nat, k < isOurs.length && isOurs[k])
  let found = false;
  let i = 0;
  while (i < isOurs.length) {
    //@ invariant i <= isOurs.length
    //@ invariant found <==> exists(k: nat, k < i && isOurs[k])
    //@ decreases isOurs.length - i
    if (isOurs[i]) found = true;
    i = i + 1;
  }
  return found;
}

/**
 * The positions of the entries OpenCode's plugin list keeps when setup removes this PDD Kit's entry, given which of its
 * entries are this PDD Kit's: every other entry's position, in order. The contract is one clause read at each position
 * k: a kept position is another entry's, the next kept one comes after it, and another entry's position is kept. The
 * loop counts each position twice, as the index `i` and as the number `at`, the type the kept positions have.
 */
export function keptPlugins(isOurs: boolean[]): number[] {
  //@ type i nat
  // The plugin list rule keeps every OpenCode plugin entry but this PDD Kit's, in order, and nothing else
  //@ ensures forall(k: nat, (k < \result.length ==> \result[k] >= 0 && \result[k] < isOurs.length && !isOurs[\result[k]]) && (k + 1 < \result.length ==> \result[k] < \result[k + 1]) && (k < isOurs.length && !isOurs[k] ==> exists(m: nat, m < \result.length && \result[m] === k)))
  const kept: number[] = [];
  let i = 0;
  let at = 0;
  while (i < isOurs.length) {
    //@ invariant i <= isOurs.length
    //@ invariant at === i
    //@ invariant forall(k: nat, k < kept.length ==> kept[k] >= 0 && kept[k] < i && !isOurs[kept[k]])
    //@ invariant forall(k: nat, k + 1 < kept.length ==> kept[k] < kept[k + 1])
    //@ invariant forall(j: nat, j < i && !isOurs[j] ==> exists(k: nat, k < kept.length && kept[k] === j))
    //@ decreases isOurs.length - i
    if (!isOurs[i]) kept.push(at);
    i = i + 1;
    at = at + 1;
  }
  return kept;
}
