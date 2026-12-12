import { join } from "node:path";

import type { ChatPlace, SessionClaim } from "../chat-place.ts";
import { filesIn, findInFiles, foldersIn, toolResult, type ChatFound, type ChatReader, type ReaderContext, type ReaderMessage } from "./reader.ts";
import { questionWords } from "./session-format.ts";

const field = (value: unknown, key: string): unknown => typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;

/** A `user` row Kiro wrote itself rather than the person: a hook's, a notification, or a prompt it made up to wake the agent. */
function isKiroOwn(payload: unknown): boolean {
  const kiro = field(field(payload, "_meta"), "kiro");
  return field(payload, "source") === "hook" || field(payload, "kind") !== undefined || field(kiro, "notification") !== undefined || field(kiro, "syntheticUserMessageReason") !== undefined;
}

/** What a tool call was asked to do: a shell command's text, or the tool's name. */
function callWords(name: unknown, args: unknown): string {
  const command = field(args, "command");
  return typeof command === "string" ? `${String(name)}: ${command}` : String(name);
}

/**
 * A reader of one session's rows, in order. Each row is `{id, timestamp, payload}`. The person's words are `user`
 * rows, the agent's are `assistant` rows that say something, and tools are `tool_call` and `tool_result` rows. The
 * `user_input` tool's question is its `pending_interaction` row and the answer its `interaction_resolved` row, which
 * only the tool call's id ties together, so that tool's own call and result rows are left out. Reasoning, summaries,
 * permission prompts and every other row type are Kiro's own bookkeeping.
 */
function sessionRowMessages(): (row: Record<string, unknown>) => ReaderMessage[] {
  const userInputs = new Set<string>();
  return row => {
    const payload = row.payload;
    const time = typeof row.timestamp === "string" ? { at: row.timestamp } : {};
    const content = field(payload, "content");
    const call = field(payload, "toolCallId");
    const callId = String(call);
    switch (field(payload, "type")) {
      case "user":
        return typeof content === "string" && content !== "" && !isKiroOwn(payload) ? [{ who: "you", text: content, ...time }] : [];
      case "assistant": {
        const operation = field(payload, "operationType");
        return typeof content === "string" && content !== "" && (operation === undefined || operation === "Say") ? [{ who: "agent", text: content, ...time }] : [];
      }
      case "tool_call":
        if (field(payload, "toolName") === "user_input") {
          userInputs.add(callId);
          return [];
        }
        return [{ who: "tool", text: callWords(field(payload, "toolName"), field(payload, "args")), ...time }];
      case "tool_result":
        if (typeof content !== "string" || content === "" || userInputs.has(callId)) return [];
        if (field(payload, "success") === false) return [{ who: "tool", text: content, ...time }];
        return [{ ...toolResult(content, call), ...time }];
      case "pending_interaction": {
        if (field(payload, "interactionType") !== "user_input") return [];
        const options = field(payload, "options");
        const asked = questionWords({ question: field(payload, "question"), options: Array.isArray(options) ? options.flatMap(option => typeof field(option, "title") === "string" ? [field(option, "title")] : []) : [] });
        if (asked === undefined) return [];
        userInputs.add(callId);
        return [{ who: "agent", text: asked, ...time }];
      }
      case "interaction_resolved": {
        const answer = field(payload, "selectedOption");
        return userInputs.has(callId) && typeof answer === "string" ? [{ who: "you", text: `Answered: ${answer}`, ...time }] : [];
      }
      default:
        return [];
    }
  };
}

const kiroCheckedAt = "Kiro CLI chats as of Kiro CLI 3.10.2";

/**
 * Kiro CLI's interactive engine keeps each session as `<session>/messages.jsonl`, with its sub-agents' rows in
 * `<session>/sub-executions/`, in a folder per workspace under `sessions` in its home, `~/.kiro` or KIRO_HOME. Sessions
 * of its older engine, which `--no-interactive` and piped input still use, live in a SQLite store this reader doesn't
 * read, so for them it finds no history.
 */
export const kiroReader: ChatReader = {
  agent: "kiro",
  checkedAt: kiroCheckedAt,
  resume: session => session === undefined ? undefined : `kiro-cli chat --resume-id ${session}`,
  async find(claim: SessionClaim, place: ChatPlace, context: ReaderContext): Promise<ChatFound> {
    const session = claim.session;
    if (session === undefined) return { unreachable: { kind: "history-not-found", agent: "kiro" } };
    const root = join(context.env.KIRO_HOME || join(context.home, ".kiro"), "sessions");
    const files = (await Promise.all((await foldersIn(root)).map(async workspace => [
      ...await filesIn(join(workspace, session), name => name === "messages.jsonl"),
      ...await filesIn(join(workspace, session, "sub-executions"), name => name.endsWith(".jsonl")),
    ]))).flat();
    return await findInFiles("kiro", claim, root, files, place, context, sessionRowMessages(), kiroCheckedAt);
  },
};
