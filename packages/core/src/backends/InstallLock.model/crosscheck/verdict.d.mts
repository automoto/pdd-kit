export function traceVerdict(run: { code: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string }): string;

export function installOutcome(ended: { sentKill: boolean; timed: boolean; code: number | null; signal: NodeJS.Signals | null; out: string }): "killed" | "returned" | "stopped" | undefined;
