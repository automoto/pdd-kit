/**
 * The reader of what macOS's `/bin/ls -led <folder>` prints, with LC_ALL=C: the folder's long listing, whose third
 * column is its owner, then one line for each entry of its access list, `<n>: <user|group>:<name> [inherited ]<allow|
 * deny> <right>,<right>…`. macOS's mode bits don't show an access list, so this is where its entries are read. It
 * imports only printed-path.ts, which imports nothing, since the committed Verus gate carries it.
 */
import { printedText } from "../workflows/lib/printed-path.ts";

/** One entry of a folder's access list: who it names, whether it is inherited, whether it allows, and its rights. */
export type MacAclEntry = { principal: string; inherited: boolean; allows: boolean; rights: string[]; text: string };

/** A folder's owner, by name as ls prints it, and the entries of its access list. */
export type MacFolderAcl = { owner: string; entries: MacAclEntry[] };

/** What `ls -led` printed for one folder, read whole: its owner and access list, and each line it can't read. */
export function readMacAcl(output: string): { records: MacFolderAcl[]; unread: string[] } {
  const lines = output.split("\n").filter(line => line !== "");
  const listing = /^d[rwxsStT-]{9}[@+]? +[0-9]+ +(\S+) +\S+ /.exec(lines[0] ?? "");
  if (listing === null) return { records: [], unread: [`"${printedText(lines[0] ?? "")}" isn't a folder's long listing`, ...lines.slice(1).map(line => `"${printedText(line)}" follows no listing`)] };
  const entries: MacAclEntry[] = [];
  const unread: string[] = [];
  for (const line of lines.slice(1)) {
    const entry = /^ *([0-9]+): ((?:user|group):\S+) (inherited )?(allow|deny) ([a-z_]+(?:,[a-z_]+)*)$/.exec(line);
    if (entry === null || Number(entry[1]) !== entries.length) unread.push(`"${printedText(line)}" isn't the access list's next entry, ${entries.length}`);
    else entries.push({ principal: entry[2]!, inherited: entry[3] !== undefined, allows: entry[4] === "allow", rights: entry[5]!.split(","), text: line.trim() });
  }
  return { records: [{ owner: listing[1]!, entries }], unread };
}

/**
 * The rights that let an account change what a folder holds, or the folder itself, or who may: write and append (their
 * names for a file), add_file, add_subdirectory, delete_child, delete, writesecurity and chown.
 */
const changing = ["write", "append", "add_file", "add_subdirectory", "delete_child", "delete", "writesecurity", "chown"];

/**
 * Which entries of a folder's access list count: those for the folder itself (`itself`, a folder on the way); those
 * and the ones a folder made inside inherits (`folders`, a folder the account is to make one in); or those and every
 * one a file or folder made inside inherits (`all`, one of the account's own, where its builds make both).
 */
export type MacAclScope = "itself" | "folders" | "all";

/**
 * Why the folder whose access list is `acl` lets an account other than its owner change it or, as `scope` says, what is
 * made inside, or nothing when it doesn't: an allow entry that counts for anyone but the owner with a right that
 * changes a folder or file. An entry only for what is made inside (only_inherit) counts only through what inherits it;
 * a deny entry, as a home folder's "everyone deny delete", takes nothing away from the owner's guard.
 */
export function macAclProblem(acl: MacFolderAcl, scope: MacAclScope = "itself"): string | undefined {
  for (const entry of acl.entries) {
    if (!entry.allows || entry.principal === `user:${acl.owner}`) continue;
    const itself = !entry.rights.includes("only_inherit");
    const toFolders = scope !== "itself" && entry.rights.includes("directory_inherit");
    const toFiles = scope === "all" && entry.rights.includes("file_inherit");
    if (!itself && !toFolders && !toFiles) continue;
    const granted = entry.rights.filter(right => changing.includes(right));
    if (granted.length) return `its access list lets ${entry.principal} ${granted.join(", ")}${itself ? "" : " in what is made inside it"} (${entry.text})`;
  }
  return undefined;
}
