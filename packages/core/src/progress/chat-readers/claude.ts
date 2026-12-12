import { join } from "node:path";

import type { ChatPlace, SessionClaim } from "../chat-place.ts";
import { filesIn, findInFiles, foldersIn, textOf, toolResult, type ChatFound, type ChatReader, type ReaderContext, type ReaderMessage } from "./reader.ts";
import { questionWords } from "./session-format.ts";

const field = (value: unknown, key: string): unknown => typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;

/** What a tool call was asked to do, in a few words: a shell command's text, or the tool's name. */
function callWords(name: unknown, input: unknown): string {
  const command = field(input, "command");
  return typeof command === "string" ? `${String(name)}: ${command}` : String(name);
}

/** The person's answers that an AskUserQuestion result row keeps in `toolUseResult.answers`, keyed by question. */
function answerWords(result: unknown): string | undefined {
  const answers = field(result, "answers");
  if (typeof answers !== "object" || answers === null || Array.isArray(answers)) return undefined;
  const pairs = Object.entries(answers).filter((pair): pair is [string, string] => typeof pair[1] === "string");
  if (pairs.length === 0) return undefined;
  return `Answered: ${pairs.length === 1 ? pairs[0]![1] : pairs.map(([question, answer]) => `${question} ${answer}`).join("; ")}`;
}

/**
 * The messages one row of a Claude Code transcript holds. A `user` row is the person's words, or the results of the
 * tools the agent called, an AskUserQuestion result being the person's answer; an `assistant` row is the agent's words
 * or a tool call. Rows Claude Code marks `isMeta`, and every other row type, are its own bookkeeping.
 */
function claudeRowMessages(row: Record<string, unknown>): ReaderMessage[] {
  if (row.isMeta === true) return [];
  const time = typeof row.timestamp === "string" ? { at: row.timestamp } : {};
  const content = field(row.message, "content");
  if (row.type === "user" && field(row.message, "role") === "user") {
    if (typeof content === "string") return content === "" ? [] : [{ who: "you", text: content, ...time }];
    if (!Array.isArray(content)) return [];
    return content.flatMap((part): ReaderMessage[] => {
      const type = field(part, "type");
      if (type === "text" && typeof field(part, "text") === "string") return [{ who: "you", text: field(part, "text") as string, ...time }];
      if (type !== "tool_result") return [];
      const answered = answerWords(row.toolUseResult);
      if (answered !== undefined) return [{ who: "you", text: answered, ...time }];
      const text = textOf(field(part, "content"));
      if (text === "") return [];
      const stdout = field(row.toolUseResult, "stdout");
      if (field(part, "is_error") === true || field(row.toolUseResult, "interrupted") === true
        || (typeof stdout === "string" && stdout !== text)) return [{ who: "tool", text, ...time }];
      return [{ ...toolResult(text, field(part, "tool_use_id")), ...time }];
    });
  }
  if (row.type === "assistant" && field(row.message, "role") === "assistant" && Array.isArray(content)) {
    return content.flatMap((part): ReaderMessage[] => {
      const type = field(part, "type");
      if (type === "text" && typeof field(part, "text") === "string") return [{ who: "agent", text: field(part, "text") as string, ...time }];
      if (type !== "tool_use") return [];
      const asked = field(part, "name") === "AskUserQuestion" ? questionWords(field(part, "input")) : undefined;
      return [asked === undefined ? { who: "tool", text: callWords(field(part, "name"), field(part, "input")), ...time } : { who: "agent", text: asked, ...time }];
    });
  }
  return [];
}

const claudeCheckedAt = "Claude Code chats as of Claude Code 2.1.341";

/**
 * Claude Code keeps each session as `<session>.jsonl` in a folder per project under `projects` in its config folder,
 * `~/.claude` or CLAUDE_CONFIG_DIR. The project folder's name comes from the working folder by a rule not fully known,
 * so the reader looks for the session's file in every project folder.
 */
export const claudeReader: ChatReader = {
  agent: "claude",
  checkedAt: claudeCheckedAt,
  resume: session => session === undefined ? undefined : `claude --resume ${session}`,
  async find(claim: SessionClaim, place: ChatPlace, context: ReaderContext): Promise<ChatFound> {
    const session = claim.session;
    if (session === undefined) return { unreachable: { kind: "history-not-found", agent: "claude" } };
    const root = join(context.env.CLAUDE_CONFIG_DIR || join(context.home, ".claude"), "projects");
    const files = (await Promise.all((await foldersIn(root)).map(folder => filesIn(folder, name => name === `${session}.jsonl`)))).flat();
    return await findInFiles("claude", claim, root, files, place, context, claudeRowMessages, claudeCheckedAt);
  },
};
