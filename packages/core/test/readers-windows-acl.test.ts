import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { ancestorProblem, inheritanceProblem, ownerOnlyProblem, readFolderAcls, readWhoamiUser, type FolderAcl } from "../src/readers/windows-acl.ts";

const me = "S-1-5-21-1111111111-2222222222-3333333333-500";
const other = "S-1-5-21-1111111111-2222222222-3333333333-1002";
const users = "S-1-5-32-545";
const authenticated = "S-1-5-11";
const domainUsers = "S-1-5-21-1111111111-2222222222-3333333333-513";
const [system, administrators, trustedInstaller] = ["S-1-5-18", "S-1-5-32-544", "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464"];
// Access masks as .NET prints them: full control, modify, read and execute, and the right to make a folder.
const [full, modify, readExecute, addFolder] = [2032127, 1245631, 1179817, 4];

/** What the account's PowerShell prints for one folder, the `index`th asked, owned by `owner`, protected or not. */
const block = (rules: string[], owner = me, protectedList = "True", index = 0) => [`folder ${index}`, `owner ${owner}`, `protected ${protectedList}`, ...rules];
/** The one folder's access list, read from what PowerShell printed. */
const one = (lines: string[]): FolderAcl => {
  const { records, unread } = readFolderAcls(`${lines.join("\r\n")}\r\n`, 1);
  assert.deepEqual(unread, []);
  return records[0]!;
};

test("one of the account's own folders is the user's alone when they own it, its list doesn't inherit, and its only entries are theirs", () => {
  assert.equal(ownerOnlyProblem(one(block([`rule Allow False ${me} ${full} 0 3`])), me), undefined);
  assert.equal(ownerOnlyProblem(one(block([`rule Allow False ${me} ${full} 0 3`], administrators)), me), undefined, "an elevated run's folder is owned by Administrators");
  assert.equal(ownerOnlyProblem(one(block([`rule Allow False ${system} ${full} 0 3`, `rule Allow False ${administrators} ${full} 0 3`, `rule Allow False ${me} ${full} 0 3`], administrators)), me), undefined, "and has SYSTEM's and Administrators' own entries, as Windows gives it");
});

test("one of the account's own folders is refused with another account's entry, an inherited entry or a deny, a list that inherits, or another owner", () => {
  assert.match(ownerOnlyProblem(one(block([`rule Allow False ${me} ${full} 0 3`, `rule Allow False ${users} ${readExecute} 0 3`])), me) ?? "", /grants S-1-5-32-545 access/, "an extra entry");
  assert.match(ownerOnlyProblem(one(block([`rule Allow False ${me} ${full} 0 3`, `rule Allow False ${domainUsers} ${modify} 0 3`])), me) ?? "", /grants S-1-5-21-.*-513 access/, "a group with write");
  assert.match(ownerOnlyProblem(one(block([`rule Allow True ${me} ${full} 0 3`])), me) ?? "", /inherited entry/);
  assert.match(ownerOnlyProblem(one(block([`rule Allow False ${me} ${full} 0 3`], me, "False")), me) ?? "", /inherits from the folder above it/);
  assert.match(ownerOnlyProblem(one(block([`rule Deny False S-1-1-0 ${full} 0 3`, `rule Allow False ${me} ${full} 0 3`])), me) ?? "", /another kind than an allow/);
  assert.match(ownerOnlyProblem(one(block([`rule Allow False ${me} ${full} 0 3`], other)), me) ?? "", /owned by S-1-5-21-.*-1002/);
  assert.match(ownerOnlyProblem(one(block([])), me) ?? "", /grants no one access/);
});

test("a folder on the way passes when only the user and the system can move, remove or replace what it holds, as C:\\ and a profile's folders are", () => {
  const drive = [`rule Allow False ${administrators} ${full} 0 3`, `rule Allow False ${system} ${full} 0 3`, `rule Allow False ${users} ${readExecute} 0 3`, `rule Allow False ${authenticated} ${addFolder} 0 3`, `rule Allow False ${authenticated} ${modify} 2 3`];
  assert.equal(ancestorProblem(one(block(drive, trustedInstaller, "True")), me), undefined, "making a folder, and modify only for what is made inside, can't change one there");
  assert.equal(ancestorProblem(one(block([`rule Allow True ${system} ${full} 0 3`, `rule Allow True ${administrators} ${full} 0 3`, `rule Allow True ${me} ${full} 0 3`], me, "False")), me), undefined, "a folder of the user's profile");
});

test("a folder on the way is refused when another user owns it, or may move, remove or replace what it holds, or change its list", () => {
  assert.match(ancestorProblem(one(block([`rule Allow False ${me} ${full} 0 3`], other)), me) ?? "", /owned by S-1-5-21-.*-1002, who can change its access list/);
  for (const [rights, what] of [[modify, "modify"], [0x40, "delete a child"], [0x10000, "delete"], [0x40000, "change the list"], [0x80000, "take ownership"], [0x10000000, "generic all"], [0x40000000, "generic write"], [0x2, "write data, which makes a junction"], [0x10, "write extended attributes"], [0x100, "write attributes"]] as const) {
    assert.match(ancestorProblem(one(block([`rule Allow False ${me} ${full} 0 3`, `rule Allow True ${users} ${rights} 0 3`], me, "False")), me) ?? "", /lets S-1-5-32-545 move, remove or replace/, what);
  }
});

test("a folder made in another inherits nothing another account could replace it with only when no entry for folders made inside gives one such a right", () => {
  const creatorOwner = "S-1-3-0";
  // C:\'s own list: Authenticated Users may modify what is made inside, so a folder made there is theirs to replace.
  const drive = [`rule Allow False ${administrators} ${full} 0 3`, `rule Allow False ${system} ${full} 0 3`, `rule Allow False ${users} ${readExecute} 0 3`, `rule Allow False ${authenticated} ${addFolder} 0 0`, `rule Allow False ${authenticated} ${modify} 2 3`, `rule Allow False ${creatorOwner} ${full} 2 3`];
  assert.match(inheritanceProblem(one(block(drive, trustedInstaller)), me) ?? "", /a folder made in it would let S-1-5-11 move, remove or replace it/);
  // A profile's folder: only the user and the system, and CREATOR OWNER, which a made folder gives its maker.
  const profile = [`rule Allow True ${system} ${full} 0 3`, `rule Allow True ${administrators} ${full} 0 3`, `rule Allow True ${me} ${full} 0 3`, `rule Allow True ${creatorOwner} ${full} 2 3`];
  assert.equal(inheritanceProblem(one(block(profile, me, "False")), me), undefined);
  // An entry only for files made inside (object-inherit alone) gives a folder made there nothing.
  assert.equal(inheritanceProblem(one(block([`rule Allow False ${me} ${full} 0 3`, `rule Allow False ${users} ${modify} 2 2`])), me), undefined);
});

test("anything else in what PowerShell printed is unread, so a folder whose list can't be read whole is never taken", () => {
  const read = (lines: string[], count = 1) => readFolderAcls(`${lines.join("\r\n")}\r\n`, count);
  assert.equal(read([...block([`rule Allow False ${me} ${full} 0 3`]), ...block([`rule Allow False ${me} ${full} 0 3`], me, "True", 1)], 2).records.length, 2, "two folders, in the order asked");
  assert.equal(read([...block([`rule Allow False ${me} ${full} 0 3`]), "rule Zulassen Falsch S-1-1-0 1 0 3"]).unread.length, 1, "a line in another language");
  assert.equal(read(block([`rule Allow False BUILTIN\\Users ${full} 0 3`])).unread.length, 1, "a name, not a SID");
  assert.equal(read(block([`rule Allow False ${me} FullControl 0 3`])).unread.length, 1, "a right by its name, not its number");
  assert.match(read(["folder 0", "protected True"]).unread.join(), /names no owner/);
  assert.match(read(block([]), 2).unread.join(), /read 1 of the 2 folders/);
  assert.match(read(block([], me, "True", 1)).unread.join(), /isn't the next folder, 0/);
  assert.match(read([]).unread.join(), /read 0 of the 1 folders/);
});

test("whoami's user line reads as the user's SID, and any other line is unread", () => {
  assert.deepEqual(readWhoamiUser(`"runner\\runneradmin","${me}"\r\n`), { records: [me], unread: [] });
  assert.deepEqual(readWhoamiUser("Zugriff verweigert\n").records, []);
  assert.equal(readWhoamiUser("Zugriff verweigert\n").unread.length, 1);
});
