export function recordingEnv(env: Record<string, string | undefined>, folder: string): Record<string, string | undefined>;

export function lineCoverage(
  reports: Array<{ result: Array<{ url: string; functions: Array<{ ranges: Array<{ startOffset: number; endOffset: number; count: number }> }> }> }>,
  file: string,
): { start: number; end: number; lines: number; missed: number[]; percent: number };
