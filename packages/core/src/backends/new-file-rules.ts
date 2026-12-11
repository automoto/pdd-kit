/**
 * How the error of the hard link that gives a new file its name reads (new-file.ts's writeNewFile): the name already
 * taken, a volume that can't make hard links, or anything else, which the caller rethrows as it was. Each answer makes
 * the call fail; none of them writes the file in place instead. `code` is Node's `error.code`, "" when it has none.
 * scripts/image-unpack.mjs reads an unpacked file's link failure by the same six codes.
 */

/**
 * What a failed hard link's error code says: "taken", "unsupported" or "other". EEXIST is a taken name. Six codes are a
 * volume without hard links ("unsupported"): EPERM (Linux's FAT, vfat and exFAT), ENOTSUP and EOPNOTSUPP (macOS's FAT
 * and exFAT, and a Linux filesystem without links), ENOSYS (no link call at all), EXDEV (`path` on another volume than
 * the folder written in first), and EISDIR, which Node reports for Windows' ERROR_INVALID_FUNCTION on FAT and exFAT.
 * Every other code is "other": a permission error (EACCES), a full volume (ENOSPC), a read-only one (EROFS), a code no
 * one knows yet, or none. The caller rethrows those as they were.
 */
export function linkFailure(code: string): string {
  // The link rule reads EEXIST as a taken name, six codes as a volume without hard links, and any other code, unknown ones and none included, as an error to rethrow
  //@ ensures \result === "taken" <==> code === "EEXIST"
  //@ ensures \result === "unsupported" <==> (code === "EPERM" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS" || code === "EXDEV" || code === "EISDIR")
  //@ ensures \result === "taken" || \result === "unsupported" || \result === "other"
  if (code === "EEXIST") return "taken";
  if (code === "EPERM" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS" || code === "EXDEV" || code === "EISDIR") return "unsupported";
  return "other";
}
