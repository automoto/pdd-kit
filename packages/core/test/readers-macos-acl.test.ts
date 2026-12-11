import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { macAclProblem, readMacAcl } from "../src/readers/macos-acl.ts";

/** What `ls -led` prints for a folder of alice's, with `entries` in its access list. */
const listing = (entries: string[], flag = entries.length ? "+" : "") => [`drwx------${flag}  5 alice  staff  160 Dec 11 10:00 /Users/alice/.pdd-kit`, ...entries].join("\n") + "\n";
const acl = (entries: string[]) => {
  const { records, unread } = readMacAcl(listing(entries));
  assert.deepEqual(unread, []);
  return records[0]!;
};

test("a folder with no access list, one only its owner may change, a deny entry, or an entry only for what is made inside lets no one else change it", () => {
  assert.equal(macAclProblem(acl([])), undefined);
  assert.equal(acl([]).owner, "alice");
  assert.equal(macAclProblem(acl([" 0: group:everyone deny delete"])), undefined, "a home folder's own entry");
  assert.equal(macAclProblem(acl([" 0: user:alice allow add_file,add_subdirectory,delete_child"])), undefined, "the owner's own");
  assert.equal(macAclProblem(acl([" 0: group:staff allow add_file,directory_inherit,only_inherit"])), undefined, "only for what is made inside, on a folder on the way");
  assert.equal(macAclProblem(acl([" 0: group:staff allow list,search,readattr,readsecurity"])), undefined, "reading only");
});

test("an allow entry for anyone but the owner that may change the folder or what it holds is named, inherited or not", () => {
  assert.match(macAclProblem(acl([" 0: group:everyone allow add_subdirectory"])) ?? "", /lets group:everyone add_subdirectory/);
  assert.match(macAclProblem(acl([" 0: group:everyone deny delete", " 1: user:bob inherited allow list,add_file,delete_child,file_inherit"])) ?? "", /lets user:bob add_file, delete_child/);
  for (const right of ["write", "append", "delete", "writesecurity", "chown"]) assert.match(macAclProblem(acl([` 0: group:staff allow ${right}`])) ?? "", new RegExp(`lets group:staff ${right}`), right);
});

test("an entry only for what is made inside counts for a folder the account makes one in, and for one of the account's own, whose builds make files and folders", () => {
  const folders = acl([" 0: group:everyone allow add_file,directory_inherit,only_inherit"]);
  assert.equal(macAclProblem(folders, "itself"), undefined, "not for the folder itself");
  assert.match(macAclProblem(folders, "folders") ?? "", /lets group:everyone add_file in what is made inside it/);
  assert.match(macAclProblem(folders, "all") ?? "", /lets group:everyone add_file in what is made inside it/);
  const files = acl([" 0: group:staff allow write,append,file_inherit,only_inherit"]);
  assert.equal(macAclProblem(files, "folders"), undefined, "a folder made inside inherits nothing of an entry for files");
  assert.match(macAclProblem(files, "all") ?? "", /lets group:staff write, append in what is made inside it/);
  assert.equal(macAclProblem(acl([" 0: user:alice allow add_file,directory_inherit,file_inherit,only_inherit"]), "all"), undefined, "the owner's own");
  assert.equal(macAclProblem(acl([" 0: group:everyone deny delete,directory_inherit,file_inherit"]), "all"), undefined, "a deny");
});

test("anything ls printed that isn't a folder's listing and its entries, in order, is unread", () => {
  assert.equal(readMacAcl(listing([" 1: group:everyone deny delete"])).unread.length, 1, "an entry out of order");
  assert.equal(readMacAcl(listing([" 0: everyone deny delete"])).unread.length, 1, "no user or group");
  assert.equal(readMacAcl(listing([" 0: FFFFEEEE-DDDD-CCCC-BBBB-AAAA0000000C allow add_file"])).unread.length, 1, "a principal not named");
  assert.equal(readMacAcl(listing([" 0: group:everyone erlauben add_file"])).unread.length, 1, "another language");
  assert.deepEqual(readMacAcl("ls: /nowhere: No such file or directory\n").records, []);
  assert.equal(readMacAcl("-rw-r--r--  1 alice  staff  0 Dec 11 10:00 /Users/alice/file\n").unread.length, 1, "a file, not a folder");
});
