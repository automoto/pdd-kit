/**
 * The sh lines that find what unpacks a zip on this machine, for `unzipLine`: the system's own unzip where there is
 * one; else, under Git for Windows or MSYS2 (`MINGW*`, `MSYS*`), Windows' own tar.exe, a bsdtar that reads zips from
 * Windows 10 1803 on, named by its full path in System32 (`cygpath -u -S`) as curl.exe is. Git for Windows ships no
 * unzip since 2.56.1(2). They read `$system`, `uname -s` and `uname -m` joined by a dash, and set `unzip_program`, the
 * system's unzip by its absolute path (system.ts's `system_program`) or nothing, and `unzip_tar`. lean-kit's elan and
 * Lean installs unpack their zips this way, and the Verus install with verus/unzip.ts, this module's copy (see there).
 */
export const findUnzipLines: readonly string[] = [
  'unzip_program="$(system_program unzip)" || unzip_program=',
  'unzip_tar=; if [ -z "$unzip_program" ]; then case "$system" in MINGW* | MSYS*) unzip_tar="$(system_run cygpath -u -S)/tar.exe"; [ -x "$unzip_tar" ] || unzip_tar= ;; esac; fi',
];

/**
 * The one sh command, after `findUnzipLines`, that unpacks the zip `zip` into the folder `into`, which it makes; each
 * is a shell word, such as `"$work/verus.zip"`. It runs the system's unzip by the path `findUnzipLines` found, or
 * Windows' tar.exe by its full path. With neither it stops before unpacking anything: under Git for Windows saying
 * where each comes from, elsewhere to install unzip. No entry lands outside `into`: unzip drops a path's `..` and
 * bsdtar refuses an entry with one, and both take an absolute path as one inside `into`.
 */
export const unzipLine = (zip: string, into: string) =>
  `if [ -n "$unzip_program" ]; then "$unzip_program" -oq ${zip} -d ${into}; elif [ -n "$unzip_tar" ]; then system_run mkdir -p ${into}; "$unzip_tar" -xf "$(system_run cygpath -w ${zip})" -C "$(system_run cygpath -w ${into})"; else case "$system" in MINGW* | MSYS*) echo "there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip" ;; *) echo "there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager" ;; esac >&2; exit 1; fi`;
