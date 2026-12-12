import { join } from "node:path";

import type { ChatPlace, SessionClaim } from "../chat-place.ts";
import { excerptOf, filesIn, findInFiles, foldersIn, notFound, textOf, toolResult, type ChatFound, type ChatReader, type ReaderContext, type ReaderMessage } from "./reader.ts";

const field = (value: unknown, key: string): unknown => typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;
const when = (value: unknown): string | undefined => typeof value === "number" ? new Date(value).toISOString() : typeof value === "string" ? value : undefined;
const at = (value: unknown) => {
  const time = when(value);
  return time === undefined ? {} : { at: time };
};

/** What a tool call was asked to do, in a few words: a shell command's text, or the tool's name. */
function callWords(call: unknown): string {
  const name = String(field(call, "name") ?? "tool");
  const input = field(call, "arguments") ?? field(call, "input");
  const command = field(input, "command");
  return typeof command === "string" ? `${name}: ${command}` : name;
}

/** A question an ask-the-person tool put, with its options, from the tool's input. */
export function questionWords(input: unknown): string | undefined {
  const questions = field(input, "questions");
  const list = Array.isArray(questions) ? questions : [input];
  const asked = list.flatMap(question => {
    const text = field(question, "question");
    if (typeof text !== "string") return [];
    const options = field(question, "options");
    const labels = Array.isArray(options) ? options.flatMap(option => typeof option === "string" ? [option] : typeof field(option, "label") === "string" ? [field(option, "label") as string] : []) : [];
    return [labels.length === 0 ? text : `${text} (${labels.join(" / ")})`];
  });
  return asked.length === 0 ? undefined : `Asked: ${asked.join(" ")}`;
}

const askTools = new Set(["ask_user_question", "ask_user", "AskUserQuestion", "question"]);

/**
 * The messages one entry of an Atomic or Pi session holds, in the session format both write (format 4): the person's
 * words, the agent's words and tool calls, and each tool's result, an answer to a question being the person's.
 */
export function sessionEntryMessages(entry: Record<string, unknown>): ReaderMessage[] {
  if (entry.type !== "message") return [];
  const message = entry.message;
  const role = field(message, "role");
  const time = at(field(message, "timestamp") ?? entry.timestamp);
  const content = field(message, "content");
  if (role === "user") {
    const text = textOf(content);
    return text === "" ? [] : [{ who: "you", text, ...time }];
  }
  if (role === "assistant" && Array.isArray(content)) {
    return content.flatMap((part): ReaderMessage[] => {
      const type = field(part, "type");
      if (type === "text" && typeof field(part, "text") === "string") return [{ who: "agent", text: field(part, "text") as string, ...time }];
      if (type === "toolCall") {
        const asked = askTools.has(String(field(part, "name"))) ? questionWords(field(part, "arguments")) : undefined;
        return [{ who: asked === undefined ? "tool" : "agent", text: asked ?? callWords(part), ...time }];
      }
      return [];
    });
  }
  if (role === "toolResult") {
    const text = textOf(content);
    if (text === "") return [];
    if (askTools.has(String(field(message, "toolName")))) return [{ who: "you", text: `Answered: ${text}`, ...time }];
    if (field(message, "isError") === true) return [{ who: "tool", text, ...time }];
    return [{ ...toolResult(text, field(message, "toolCallId")), ...time }];
  }
  if (role === "bashExecution") {
    const output = field(message, "output");
    const text = `${String(field(message, "command") ?? "")}\n${String(output ?? "")}`;
    return [{ who: "tool", text, ...time, ...typeof output === "string" ? { output } : {} }];
  }
  return [];
}

const piCheckedAt = "Pi chats as of Pi 1.9.1";

/**
 * Pi keeps each session as one JSONL file, `<time>_<session>.jsonl`, in a folder per working folder under
 * `~/.pi/agent/sessions`, or under PI_CODING_AGENT_SESSION_DIR.
 */
export const piReader: ChatReader = {
  agent: "pi",
  checkedAt: piCheckedAt,
  resume: session => session === undefined ? undefined : `pi --session ${session}`,
  async find(claim: SessionClaim, place: ChatPlace, context: ReaderContext): Promise<ChatFound> {
    const root = context.env.PI_CODING_AGENT_SESSION_DIR || join(context.home, ".pi", "agent", "sessions");
    const session = claim.session;
    if (session === undefined) return { unreachable: { kind: "history-not-found", agent: "pi" } };
    const named = (name: string) => name.endsWith(`_${session}.jsonl`);
    const files = [...await filesIn(root, named), ...(await Promise.all((await foldersIn(root)).map(folder => filesIn(folder, named)))).flat()];
    return await findInFiles("pi", claim, root, files, place, context, sessionEntryMessages, piCheckedAt);
  },
};

const atomicCheckedAt = "Atomic chats as of Atomic 0.12.2";

/**
 * Atomic keeps its chats in a store it chooses, SQLite or PostgreSQL among them, and offers no command that reads one
 * session alone: `atomic storage export` writes every session changed since a time, from every project. So outside
 * Atomic this reader reads nothing and the preview gives the time and `atomic --session <id>`; inside Atomic, the
 * extension reads the session through Atomic's own API (see {@link storedSessionReader}).
 */
export const atomicReader: ChatReader = {
  agent: "atomic",
  checkedAt: atomicCheckedAt,
  resume: session => session === undefined ? undefined : `atomic --session ${session}`,
  async find(claim: SessionClaim): Promise<ChatFound> {
    return { unreachable: { kind: "read-refused", agent: "atomic", ...claim.session === undefined ? {} : { session: claim.session }, reason: "it reads Atomic's chats only inside Atomic, in /pdd-status" } };
  },
};

/**
 * A reader for an agent whose plugin API loads a session's entries in the session format, as Atomic's session store
 * does inside Atomic: whatever store the person chose, it reads through the agent's own API. `load` gives the session's
 * entries, or undefined when the session isn't there.
 */
export function storedSessionReader(base: ChatReader, load: (session: string) => Promise<readonly unknown[] | undefined>): ChatReader {
  return {
    agent: base.agent,
    checkedAt: base.checkedAt,
    resume: base.resume,
    async find(claim: SessionClaim, place: ChatPlace): Promise<ChatFound> {
      const { agent } = base;
      const session = claim.session;
      if (session === undefined) return { unreachable: { kind: "history-not-found", agent } };
      const entries = await load(session).catch(() => undefined);
      if (entries === undefined) return { unreachable: { kind: "history-not-found", agent, session } };
      const records = entries.filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null && !Array.isArray(entry));
      if (!records.some(record => JSON.stringify(record).includes(place.marker))) return { unreachable: { kind: "marker-not-found", agent, session } };
      const excerpt = excerptOf(records, sessionEntryMessages, place.marker, claim.call);
      return typeof excerpt === "object" ? { excerpt: { agent, session, ...excerpt } } : notFound(agent, claim, excerpt, base.checkedAt);
    },
  };
}
