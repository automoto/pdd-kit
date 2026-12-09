/**
 * The sh lines that find what unpacks a zip on this machine, for `unzipLine`: the system's own unzip where there is
 * one; else, under Git for Windows or MSYS2 (`MINGW*`, `MSYS*`), Windows' own tar.exe, a bsdtar that reads zips from
 * Windows 10 1803 on, named by its full path in System32 (`cygpath -u -S`) as curl.exe is. Git for Windows ships no
 * unzip since 2.56.1(2). They read `$system`, `uname -s` and `uname -m` joined by a dash, and set `unzip_program`, the
 * system's unzip by its absolute path or nothing (never a function or alias of that name, which `command -v` names
 * first), and `unzip_tar`. The Verus install unpacks its zip this way. This module is ../unzip.ts as it is, kept here
 * because trust-gate.mjs's Verus body is built from this folder's modules alone; verus-environment.test.ts holds the
 * two the same.
 */
export const findUnzipLines: readonly string[] = [
  'unzip_program="$(unset -f unzip 2>/dev/null || :; unalias unzip 2>/dev/null || :; command -p -v unzip)" || unzip_program=',
  'case "$unzip_program" in /*) ;; *) unzip_program= ;; esac',
  'unzip_tar=; if [ -z "$unzip_program" ]; then case "$system" in MINGW* | MSYS*) unzip_tar="$(command -p cygpath -u -S)/tar.exe"; [ -x "$unzip_tar" ] || unzip_tar= ;; esac; fi',
];

/**
 * The one sh command, after `findUnzipLines`, that unpacks the zip `zip` into the folder `into`, which it makes; each
 * is a shell word, such as `"$work/verus.zip"`. It runs `command -p unzip`, which no function of that name replaces, or
 * Windows' tar.exe by its full path. With neither it stops before unpacking anything: under Git for Windows saying
 * where each comes from, elsewhere to install unzip. No entry lands outside `into`: unzip drops a path's `..` and
 * bsdtar refuses an entry with one, and both take an absolute path as one inside `into`.
 */
export const unzipLine = (zip: string, into: string) =>
  `if [ -n "$unzip_program" ]; then command -p unzip -oq ${zip} -d ${into}; elif [ -n "$unzip_tar" ]; then command -p mkdir -p ${into}; "$unzip_tar" -xf "$(command -p cygpath -w ${zip})" -C "$(command -p cygpath -w ${into})"; else case "$system" in MINGW* | MSYS*) echo "there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip" ;; *) echo "there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager" ;; esac >&2; exit 1; fi`;
