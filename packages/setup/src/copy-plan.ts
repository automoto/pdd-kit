// The decisions behind the installer's record of its copy of PDD Kit and behind removing that copy: what the record
// lists, and which entries a removal takes. installed-copy.ts walks the copy and hashes its files; this file only
// decides, so LemmaScript proves it (copy-plan.proof.lean).

/**
 * One entry of an installed copy, named by its path in the copy with / between folders. `kind` is what the walk found
 * there: "file", a regular file it read; "unread", a regular file it left unread; "link", a link or a Windows junction;
 * "git", the copy's own .git folder, which it doesn't enter; or "other", any other kind of file, such as a pipe.
 * `digestOrTarget` is a read file's SHA-256 in hex, or a link's target, and empty for every other kind.
 */
export interface Found {
  name: string;
  kind: string;
  digestOrTarget: string;
}

/** One entry of the installer's record: a path in the copy, and what the installer put there. */
export interface Entry {
  name: string;
  holds: string;
}

/** What a removal of a copy does with each of its entries, by name. */
export interface RemovalPlan {
  remove: string[];
  keep: string[];
}

/** Whether `recorded`, the installer's record, lists `found` with exactly the SHA-256 or link target it has now. */
//@ pure
export function removable(recorded: Map<string, string>, found: Found): boolean {
  // Note: the rule planRemoval applies to each entry, and removeCopy applies again to each file just before it goes.
  //@ ensures \result === (recorded.has(found.name) && ((found.kind === "file" && recorded.get(found.name) === "sha256:" + found.digestOrTarget) || (found.kind === "link" && recorded.get(found.name) === "link:" + found.digestOrTarget)))
  const holds = recorded.get(found.name);
  if (holds === undefined) return false;
  if (found.kind === "file") return holds === "sha256:" + found.digestOrTarget;
  if (found.kind === "link") return holds === "link:" + found.digestOrTarget;
  return false;
}

/**
 * The record of a copy whose entries are `found`, each named once: each file with its SHA-256, and each link with its
 * target, each named once.
 */
export function recordEntries(found: Found[]): Entry[] {
  //@ requires forall(i: nat, forall(j: nat, i < found.length && j < found.length && found[i].name === found[j].name ==> i === j))
  // The record lists each regular file with its SHA-256 and each link with its target, and never the copy's own .git folder or any other kind of file
  //@ ensures forall(i: nat, i < found.length && found[i].kind === "file" ==> exists(k: nat, k < \result.length && \result[k].name === found[i].name && \result[k].holds === "sha256:" + found[i].digestOrTarget))
  //@ ensures forall(i: nat, i < found.length && found[i].kind === "link" ==> exists(k: nat, k < \result.length && \result[k].name === found[i].name && \result[k].holds === "link:" + found[i].digestOrTarget))
  //@ ensures forall(k: nat, k < \result.length ==> exists(i: nat, i < found.length && \result[k].name === found[i].name && ((found[i].kind === "file" && \result[k].holds === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && \result[k].holds === "link:" + found[i].digestOrTarget))))
  //@ ensures forall(k: nat, forall(m: nat, k < \result.length && m < \result.length && \result[k].name === \result[m].name ==> k === m))
  //@ ensures \result.length <= found.length
  //@ type i nat
  const entries: Entry[] = [];
  for (let i = 0; i < found.length; i++) {
    //@ invariant i <= found.length
    //@ invariant entries.length <= i
    //@ invariant forall(j: nat, j < i && found[j].kind === "file" ==> exists(k: nat, k < entries.length && entries[k].name === found[j].name && entries[k].holds === "sha256:" + found[j].digestOrTarget))
    //@ invariant forall(j: nat, j < i && found[j].kind === "link" ==> exists(k: nat, k < entries.length && entries[k].name === found[j].name && entries[k].holds === "link:" + found[j].digestOrTarget))
    //@ invariant forall(k: nat, k < entries.length ==> exists(j: nat, j < i && entries[k].name === found[j].name && ((found[j].kind === "file" && entries[k].holds === "sha256:" + found[j].digestOrTarget) || (found[j].kind === "link" && entries[k].holds === "link:" + found[j].digestOrTarget))))
    //@ invariant forall(k: nat, forall(m: nat, k < entries.length && m < entries.length && entries[k].name === entries[m].name ==> k === m))
    //@ decreases found.length - i
    const f = found[i]!;
    if (f.kind === "file") entries.push({ name: f.name, holds: "sha256:" + f.digestOrTarget });
    else if (f.kind === "link") entries.push({ name: f.name, holds: "link:" + f.digestOrTarget });
  }
  return entries;
}

/**
 * Which of `found`, the entries of a copy, each named once, a removal takes: each one that `recorded`, the installer's
 * record, lists with exactly the SHA-256 or link target it has now. It keeps the rest.
 */
export function planRemoval(recorded: Map<string, string>, found: Found[]): RemovalPlan {
  //@ requires forall(i: nat, forall(j: nat, i < found.length && j < found.length && found[i].name === found[j].name ==> i === j))
  // The removal plan removes an entry only when the record lists it with the SHA-256 or link target it has now
  //@ ensures forall(k: nat, k < \result.remove.length ==> exists(i: nat, i < found.length && \result.remove[k] === found[i].name && recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget))))
  // The removal plan puts every entry it is given in exactly one of remove and keep
  //@ ensures forall(i: nat, i < found.length ==> ((found[i].name in \result.remove) <==> !(found[i].name in \result.keep)))
  //@ ensures forall(i: nat, i < found.length && recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget)) ==> found[i].name in \result.remove)
  //@ ensures forall(i: nat, i < found.length && !(recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget))) ==> found[i].name in \result.keep)
  //@ ensures forall(k: nat, k < \result.keep.length ==> exists(i: nat, i < found.length && \result.keep[k] === found[i].name))
  //@ ensures \result.remove.length + \result.keep.length === found.length
  //@ type i nat
  const remove: string[] = [];
  const keep: string[] = [];
  for (let i = 0; i < found.length; i++) {
    //@ invariant i <= found.length
    //@ invariant remove.length + keep.length === i
    //@ invariant forall(k: nat, k < remove.length ==> exists(j: nat, j < i && remove[k] === found[j].name && removable(recorded, found[j])))
    //@ invariant forall(k: nat, k < keep.length ==> exists(j: nat, j < i && keep[k] === found[j].name && !removable(recorded, found[j])))
    //@ invariant forall(j: nat, j < i ==> (removable(recorded, found[j]) ==> found[j].name in remove) && (!removable(recorded, found[j]) ==> found[j].name in keep))
    //@ decreases found.length - i
    const f = found[i]!;
    if (removable(recorded, f)) remove.push(f.name);
    else keep.push(f.name);
  }
  return { remove, keep };
}
