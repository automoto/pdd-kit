/** Whether a package's licenses, SPDX expressions as conda-forge and MSYS2 record them, ask the release to carry its source. */
export declare function needsSource(licenses: readonly string[]): boolean;
/** licenses/<package>/SOURCE.txt for a bundled LGPL library: its source, which the release carries, and that the person may relink. */
export declare function sourceNote(note: {
  name: string;
  version: string;
  license: string;
  origin: string;
  files: readonly string[];
  sources: readonly { file: string; url: string; sha256: string }[];
}): string;
