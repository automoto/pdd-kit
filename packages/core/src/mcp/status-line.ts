import { isAbsolute } from "node:path";

import { progressFile, progressRoot } from "../progress/progress-record.ts";
import { linePrefix, type Tone } from "../progress/render.ts";
import { progressViewAt, type ProgressView } from "../progress/view.ts";

/** The resource Codex reads for the footer. */
export const statusLineUri = "ui://pdd-kit/statusline";

/** The key of the thread's state in a `resources/read` request's `_meta`. */
const codexState = "com.openai/codex-statusline-state";

/**
 * The tool that offers the status line to Codex's footer: Codex lists a tool whose `openai/ui` entrypoint names a `ui://`
 * resource as a status-line provider, titled by the tool's title, and once the person picks it in /statusline, reads that
 * resource about once a second, with the thread's state in the request's `_meta`. A call answers with the line itself.
 * Its `ui` visibility, app only, keeps it out of the tools Codex offers the model, and still in the /statusline picker.
 */
export const statusTool = {
  name: "pdd_status",
  title: "PDD Kit progress",
  description: "Shows where this project's PDD Kit verification stands, in one line: the plan, how far it is, what is happening now and what comes next. Codex can also draw it in its footer: pick PDD Kit progress in /statusline.",
  inputSchema: { type: "object", properties: {} },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  _meta: {
    "openai/ui": { entrypoints: [{ type: "statusline", resourceUri: statusLineUri }] },
    ui: { visibility: ["app"] },
  },
} as const;

export const statusResource = { name: "statusline", title: "PDD Kit progress", uri: statusLineUri, mimeType: "application/json" } as const;

const noProgress = `${linePrefix} · No verification in progress`;

/**
 * The longest line the footer gets, in code points. Each takes at most 4 bytes of UTF-8, and at most 6 escaped as JSON,
 * so the tree stays under Codex's 16 KiB of leaf text and 64 KiB of JSON; the footer is never that wide.
 */
const longestLine = 4000;

/** How the phrase that needs the person is drawn in the footer, as the terminal palette draws it. */
const toneProps: Partial<Record<Tone, { color: string; weight?: string }>> = { attention: { color: "yellow", weight: "bold" }, stopped: { color: "red" } };

/** The thread's project folder from a `resources/read` request's parameters, when Codex sent an absolute one. */
export function codexFolder(params: any): string | undefined {
  const folder = params?._meta?.[codexState]?.thread?.workspace?.cwd;
  return typeof folder === "string" && isAbsolute(folder) ? folder : undefined;
}

/**
 * Reads the progress of the project a folder is in, when `admit` lets it use the folder, and then the record's file at
 * the project root it finds. It finds each folder's project root once, so a read a second starts no program; a failure
 * is logged and reads as no progress, since Codex stops reading after an error.
 */
export function progressReader(log: (line: string) => void): (folder: string, admit: (path: string) => Promise<boolean>) => Promise<ProgressView | undefined> {
  const roots = new Map<string, Promise<string>>();
  return async (folder, admit) => {
    try {
      if (!await admit(folder)) return undefined;
      let root = roots.get(folder);
      if (root === undefined) roots.set(folder, root = progressRoot(folder));
      const found = await root;
      return await admit(progressFile(found)) ? await progressViewAt(found, longestLine) : undefined;
    } catch (error) {
      log(`the progress of ${folder} can't be read: ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  };
}

/** The status line as plain text. */
export const statusText = (view: ProgressView | undefined): string => view?.line ?? noProgress;

/**
 * The status line as a Codex UI tree: one text clamped to a line, which ends in an ellipsis when the footer is too
 * narrow, with the phrase that needs the person in its colour.
 */
export function statusTree(view: ProgressView | undefined): unknown {
  const line = statusText(view);
  const props = view?.nowTone === undefined ? undefined : toneProps[view.nowTone];
  const at = props === undefined || view?.now === undefined ? -1 : line.lastIndexOf(view.now);
  const children = at < 0 ? [line] : [line.slice(0, at), { type: "text", props, children: [view!.now!] }, line.slice(at + view!.now!.length)].filter(child => child !== "");
  return { type: "text", props: { maxLines: 1, color: "status-progress" }, children };
}
