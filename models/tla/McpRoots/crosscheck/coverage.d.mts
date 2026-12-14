/** A private run folder coverage.mjs made, with the real path, device and inode it was made with. */
export interface RunFolder {
  folder: string;
  real: string;
  dev: string;
  ino: string;
}

export function makeRunFolder(): RunFolder;

export function readReports(run: RunFolder, noFollow?: number): Array<{ result: Array<{ url: string; functions: Array<{ ranges: Array<{ startOffset: number; endOffset: number; count: number }> }> }> }>;

export function removeRunFolder(run: RunFolder): void;

export function lineCoverage(
  reports: ReturnType<typeof readReports>,
  file: string,
  first?: string,
): { start: number; end: number; lines: number; missed: number[]; percent: number };
