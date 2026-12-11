/**
 * The verdict account.ts's folderProblem gives a folder on the way to the Verus account's builds, from what lstat and
 * process.getuid say of it, kept apart from them so that it is proved: the folder must be a folder itself, not a link;
 * and, where the system has owners and modes, one the account builds in must be this user's and private to them, and
 * one on the way this user's or root's and writable by no one else unless it is sticky. account.ts reads the folder,
 * words each refusal, and on macOS reads its access list after a folder passes here (macAccessListProblem).
 *
 * Value domain: whole numbers from 0. A mode is the folder's permission bits, 0 to 0o7777 (account.ts passes the
 * stat's mode & 0o7777), and the rules read its bits with %, which JavaScript and Lean compute alike on whole
 * numbers from 0; test/account-folder-rules-domain.test.ts checks every mode against the bit masks account.ts
 * tested, and the verdict against the code it replaces.
 */

/**
 * Why the folder can't be on the way to the account's builds, by the first fact that fails, or 0 when it can: 1 it
 * isn't a folder of its own (it isn't there, is a link, or isn't a folder); for one the account builds in (`own`), 2 it
 * belongs to another user, 3 its mode & 0o777 isn't 0o700; for one on the way, 4 it belongs to a user other than this
 * one and root, 5 its group or anyone may write in it (mode & 0o022) and it isn't sticky (mode & 0o1000). `there` is
 * whether lstat found it, `hasUid` the system has owners (process.getuid), `uid` this user's, `folderUid` and `mode` the folder's.
 */
export function folderVerdict(there: boolean, isLink: boolean, isDirectory: boolean, folderUid: number, hasUid: boolean, uid: number, mode: number, own: boolean): number {
  //@ requires mode >= 0
  // A folder that isn't there, is a link or isn't a folder is never on the way to the account's builds
  //@ ensures !(there && !isLink && isDirectory) ==> \result === 1
  // Where the system has no owners and modes, a folder of its own passes on them
  //@ ensures there && !isLink && isDirectory && !hasUid ==> \result === 0
  // A folder the account builds in passes only when it is this user's and its mode & 0o777 is exactly 0o700
  //@ ensures there && !isLink && isDirectory && hasUid && own ==> (\result === 0 <==> (folderUid === uid && mode % 512 === 448))
  //@ ensures there && !isLink && isDirectory && hasUid && own && folderUid !== uid ==> \result === 2
  //@ ensures there && !isLink && isDirectory && hasUid && own && folderUid === uid && mode % 512 !== 448 ==> \result === 3
  // A folder on the way passes only when it is this user's or root's, and its group or anyone may write in it only when it is sticky
  //@ ensures there && !isLink && isDirectory && hasUid && !own ==> (\result === 0 <==> ((folderUid === uid || folderUid === 0) && !((mode % 32 >= 16 || mode % 4 >= 2) && mode % 1024 < 512)))
  //@ ensures there && !isLink && isDirectory && hasUid && !own && folderUid !== uid && folderUid !== 0 ==> \result === 4
  //@ ensures there && !isLink && isDirectory && hasUid && !own && (folderUid === uid || folderUid === 0) && (mode % 32 >= 16 || mode % 4 >= 2) && mode % 1024 < 512 ==> \result === 5
  if (!there || isLink || !isDirectory) return 1;
  if (!hasUid) return 0;
  if (own) {
    if (folderUid !== uid) return 2;
    if (mode % 512 !== 448) return 3;
    return 0;
  }
  if (folderUid !== uid && folderUid !== 0) return 4;
  const othersWrite = mode % 32 >= 16 || mode % 4 >= 2;
  const sticky = mode % 1024 >= 512;
  if (othersWrite && !sticky) return 5;
  return 0;
}
