/**
 * Readers of what Windows prints about this user and folders' access lists: `whoami /user /fo csv /nh`, and the lines
 * the Verus account's PowerShell prints from .NET's own read of each folder's security descriptor, each account named
 * by its full SID and each right by its number, never an alias or a name, so they read alike in every language. They
 * import only printed-path.ts, which imports nothing, since the committed Verus gate carries them.
 */
import { printedText } from "../workflows/lib/printed-path.ts";

/** What `whoami /user /fo csv /nh` printed, read whole: the user's SID, and each line that isn't the user's name and SID. */
export type WhoamiUser = { records: string[]; unread: string[] };

/** A SID as Windows writes it in full: `S-1-` and its authority and parts. */
const sidPattern = "S-1-[0-9]+(?:-[0-9]+)+";

/** The SID `whoami /user /fo csv /nh` prints after the user's name, one line `"<domain>\<name>","<SID>"`. */
export function readWhoamiUser(output: string): WhoamiUser {
  const records: string[] = [];
  const unread: string[] = [];
  for (const line of output.split(/\r?\n/).map(entry => entry.trim()).filter(Boolean)) {
    const user = new RegExp(`^"[^"]+","(${sidPattern})"$`).exec(line);
    if (user) records.push(user[1]!);
    else unread.push(`"${printedText(line)}" isn't a user's name and SID`);
  }
  return { records, unread };
}

/**
 * One entry of a folder's access list: whether it allows or denies, whether it is inherited, the SID it names, the
 * rights it gives (its access mask), whether it is only for what is made inside the folder (inherit-only), and whether
 * a folder made inside inherits it (container-inherit).
 */
export type AclEntry = { allows: boolean; inherited: boolean; sid: string; rights: number; inheritOnly: boolean; toFolders: boolean; text: string };

/** A folder's owner, whether its access list is protected from inheritance, and its entries. */
export type FolderAcl = { owner: string; protected: boolean; entries: AclEntry[] };

/** Folders' access lists, read whole: one record a folder, in the order asked, and each line this can't read. */
export type FolderAcls = { records: FolderAcl[]; unread: string[] };

/**
 * The PowerShell that prints what readFolderAcls reads, for the folders `$env:PDD_KIT_ACL_FOLDERS` names, one a line:
 * for each, `folder <its index>`, `owner <SID>`, `protected <True|False>`, then for each entry of its access list
 * `rule <Allow|Deny> <inherited: True|False> <SID> <access mask> <propagation flags> <inheritance flags>`, all in
 * numbers and SIDs. It reads
 * each descriptor with .NET's own types, so it loads no PowerShell module, and stops at the first it can't read.
 */
export const folderAclScript = [
  "$ErrorActionPreference = 'Stop'",
  "$sid = [System.Security.Principal.SecurityIdentifier]",
  "$index = 0",
  "foreach ($path in $env:PDD_KIT_ACL_FOLDERS.Split([char]10)) { "
  + "$acl = ([System.IO.DirectoryInfo]::new($path)).GetAccessControl('Owner, Access'); "
  + "'folder ' + $index; "
  + "'owner ' + $acl.GetOwner($sid).Value; "
  + "'protected ' + $acl.AreAccessRulesProtected; "
  + "foreach ($rule in $acl.GetAccessRules($true, $true, $sid)) { "
  + "'rule ' + $rule.AccessControlType + ' ' + $rule.IsInherited + ' ' + $rule.IdentityReference.Value + ' ' "
  + "+ ([int64][int]$rule.FileSystemRights -band 4294967295) + ' ' + [int]$rule.PropagationFlags + ' ' + [int]$rule.InheritanceFlags }; "
  + "$index++ }",
].join("; ");

/** The access lists of `count` folders as folderAclScript prints them; any line this can't read is in `unread`. */
export function readFolderAcls(output: string, count: number): FolderAcls {
  const records: FolderAcl[] = [];
  const unread: string[] = [];
  let at: { owner?: string; protected?: boolean; entries: AclEntry[] } | undefined;
  const close = () => {
    if (at === undefined) return;
    if (at.owner === undefined || at.protected === undefined) unread.push(`folder ${records.length} names no owner, or doesn't say whether its access list inherits`);
    else records.push({ owner: at.owner, protected: at.protected, entries: at.entries });
    at = undefined;
  };
  for (const line of output.split(/\r?\n/).map(entry => entry.trim()).filter(Boolean)) {
    const folder = /^folder ([0-9]+)$/.exec(line);
    const owned = new RegExp(`^owner (${sidPattern})$`).exec(line);
    const guarded = /^protected (True|False)$/.exec(line);
    const rule = new RegExp(`^rule (Allow|Deny) (True|False) (${sidPattern}) ([0-9]+) ([0-9]+) ([0-9]+)$`).exec(line);
    if (folder) {
      close();
      if (Number(folder[1]) === records.length) at = { entries: [] };
      else unread.push(`"${printedText(line)}" isn't the next folder, ${records.length}`);
    } else if (at !== undefined && owned && at.owner === undefined) at.owner = owned[1]!;
    else if (at !== undefined && guarded && at.protected === undefined) at.protected = guarded[1] === "True";
    else if (at !== undefined && rule) {
      // PropagationFlags.InheritOnly is 2; InheritanceFlags.ContainerInherit is 1.
      at.entries.push({ allows: rule[1] === "Allow", inherited: rule[2] === "True", sid: rule[3]!, rights: Number(rule[4]), inheritOnly: (Number(rule[5]) & 2) !== 0, toFolders: (Number(rule[6]) & 1) !== 0, text: line });
    } else unread.push(`"${printedText(line)}" isn't a folder's owner, its protection or an entry of its access list`);
  }
  close();
  if (records.length !== count) unread.push(`it read ${records.length} of the ${count} folders asked`);
  return { records, unread };
}

/** SYSTEM, Administrators and TrustedInstaller, which own and may change Windows' own folders. */
const system = ["S-1-5-18", "S-1-5-32-544", "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464"];

/**
 * The rights that let an account move, remove or replace what a folder holds, or the folder itself, or change who may:
 * DELETE, FILE_DELETE_CHILD, WRITE_DAC, WRITE_OWNER, MAXIMUM_ALLOWED, GENERIC_ALL and GENERIC_WRITE; and those that let it
 * turn the folder into a junction or another reparse point leading elsewhere, which changes its data and attributes:
 * FILE_WRITE_DATA (FILE_ADD_FILE, for a folder), FILE_WRITE_EA and FILE_WRITE_ATTRIBUTES.
 */
const replacing = 0x10000 | 0x40 | 0x40000 | 0x80000 | 0x2000000 | 0x10000000 | 0x40000000 | 0x2 | 0x10 | 0x100;

/**
 * Why the folder whose access list is `acl` can't be on the way to the account's builds for the user `sid`, or nothing
 * when it can: it is owned by the user or the system (SYSTEM, Administrators, TrustedInstaller), and no entry that
 * applies to the folder itself lets any other account move, remove or replace what it holds, turn it into a junction,
 * or change its access list.
 * Making a new folder in it is no such right: a folder on the way that someone else made is owned by them.
 */
export function ancestorProblem(acl: FolderAcl, sid: string): string | undefined {
  const trusted = [sid, ...system];
  if (!trusted.includes(acl.owner)) return `it is owned by ${acl.owner}, who can change its access list`;
  for (const entry of acl.entries) {
    if (entry.allows && !entry.inheritOnly && !trusted.includes(entry.sid) && (entry.rights & replacing) !== 0) {
      return `its access list lets ${entry.sid} move, remove or replace what it holds, turn it into a junction, or change the list: ${entry.text}`;
    }
  }
  return undefined;
}

/**
 * Why a folder made in the folder whose access list is `acl` could be moved, removed or replaced by another account
 * from the moment it is made, or nothing when it couldn't: no entry a folder made inside inherits lets an account other
 * than the user, the system or the folder's creator (CREATOR OWNER, which a made folder gives its maker) do so. The
 * account makes its folders only in such a folder, so each is safe from the moment it is made, before its own list is
 * set.
 */
export function inheritanceProblem(acl: FolderAcl, sid: string): string | undefined {
  const trusted = [sid, ...system, "S-1-3-0"];
  for (const entry of acl.entries) {
    if (entry.allows && entry.toFolders && !trusted.includes(entry.sid) && (entry.rights & replacing) !== 0) {
      return `a folder made in it would let ${entry.sid} move, remove or replace it, or turn it into a junction, from the start: ${entry.text}`;
    }
  }
  return undefined;
}

/**
 * Why the folder whose access list is `acl` isn't the user `sid`'s alone, or nothing when it is: it is owned by the
 * user (or, for an elevated run, Administrators or SYSTEM), its access list doesn't inherit from the folder above it,
 * and every entry is an allow for the user or the system (SYSTEM, Administrators, TrustedInstaller, which Windows gives
 * a folder an elevated run makes, and which may do anything there anyway), none of them inherited.
 */
export function ownerOnlyProblem(acl: FolderAcl, sid: string): string | undefined {
  if (![sid, "S-1-5-32-544", "S-1-5-18"].includes(acl.owner)) return `it is owned by ${acl.owner}, not by you (${sid})`;
  if (!acl.protected) return "its access list inherits from the folder above it";
  if (acl.entries.length === 0) return "its access list grants no one access";
  for (const entry of acl.entries) {
    if (!entry.allows) return `its access list holds an entry of another kind than an allow: ${entry.text}`;
    if (entry.inherited) return `its access list holds an inherited entry: ${entry.text}`;
    if (entry.sid !== sid && !system.includes(entry.sid)) return `its access list grants ${entry.sid} access: ${entry.text}`;
  }
  return undefined;
}
