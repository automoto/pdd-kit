import { lstat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import type { ChatPlace, SessionClaim } from "../chat-place.ts";
import { excerptMessages, notFound, printsMarker, toolResult, type ChatFound, type ChatReader, type ReaderContext, type ReaderMessage } from "./reader.ts";
import { questionWords } from "./session-format.ts";

const checkedAt = "OpenCode chats as of OpenCode 1.19.6";

/** How many of the session's messages, each side of the marker's, are read to fill the excerpt. */
const messageSpan = 20;

const field = (value: unknown, key: string): unknown => typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;
const at = (...times: unknown[]) => {
  const time = times.find(value => typeof value === "number");
  return time === undefined ? {} : { at: new Date(time as number).toISOString() };
};

/**
 * Where OpenCode keeps its chats: `opencode.db` in its data folder, `opencode` under XDG_DATA_HOME or
 * `~/.local/share`, or the file OPENCODE_DB names, from that folder when it isn't a full path. Undefined when
 * OPENCODE_DB keeps them in memory only.
 */
export function opencodeDatabase(context: Pick<ReaderContext, "home" | "env">): string | undefined {
  const data = join(context.env.XDG_DATA_HOME || join(context.home, ".local", "share"), "opencode");
  const named = context.env.OPENCODE_DB;
  if (!named) return join(data, "opencode.db");
  if (named === ":memory:") return undefined;
  return isAbsolute(named) ? named : join(data, named);
}

/** A tool part's call in a few words: a shell command's text, or the tool's name. */
function callWords(tool: string, input: unknown): string {
  const command = field(input, "command");
  return typeof command === "string" ? `${tool}: ${command}` : tool;
}

/** The answers a `question` tool part holds, one per question, each the labels the person chose. */
function answerWords(state: unknown): string | undefined {
  const answers = field(field(state, "metadata"), "answers");
  if (!Array.isArray(answers)) return undefined;
  return answers.map(answer => Array.isArray(answer) && answer.length > 0 ? answer.join(", ") : "Unanswered").join("; ");
}

/** The messages one tool part holds: its call, then its result or error once it has one. */
function toolMessages(part: Record<string, unknown>, created: unknown): ReaderMessage[] {
  const tool = String(part.tool ?? "tool");
  const state = part.state;
  const status = field(state, "status");
  const time = field(state, "time");
  const asked = tool === "question" ? questionWords(field(state, "input")) : undefined;
  const call: ReaderMessage = { who: asked === undefined ? "tool" : "agent", text: asked ?? callWords(tool, field(state, "input")), ...at(field(time, "start"), created) };
  const ended = at(field(time, "end"), field(time, "start"), created);
  if (status === "completed") {
    const answered = tool === "question" ? answerWords(state) : undefined;
    if (answered !== undefined) return [call, { who: "you", text: `Answered: ${answered}`, ...ended }];
    const output = field(state, "output");
    return typeof output === "string" && output !== "" ? [call, { ...toolResult(output, part.callID), ...ended }] : [call];
  }
  if (status === "error") {
    const error = field(state, "error");
    return typeof error === "string" ? [call, { who: "tool", text: error, ...ended }] : [call];
  }
  return status === "pending" || status === "running" ? [call] : [];
}

/**
 * The messages one part of an OpenCode 1.19.6 message holds, given the message's role and when it was created: the
 * person's words, the agent's words, and each tool's call and result, the `question` tool's being the agent's question
 * and the person's answer. Reasoning, steps, snapshots, files and the text OpenCode adds itself make none.
 */
export function opencodePartMessages(role: unknown, created: unknown, part: Record<string, unknown>): ReaderMessage[] {
  if (part.type === "text" && typeof part.text === "string" && part.synthetic !== true && part.ignored !== true) {
    if (role === "user") return [{ who: "you", text: part.text, ...at(created) }];
    if (role === "assistant") return [{ who: "agent", text: part.text, ...at(field(part.time, "start"), created) }];
    return [];
  }
  if (part.type === "tool" && role === "assistant") return toolMessages(part, created);
  return [];
}

const parsed = (text: unknown): Record<string, unknown> | undefined => {
  if (typeof text !== "string") return undefined;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
  } catch {
    return undefined;
  }
};

interface MessageRow { id: string; time_created: number; data: string }

/** The rows around the message that printed the marker, in the order OpenCode shows them. */
function rowsAround(db: DatabaseSync, session: string, hit: MessageRow): MessageRow[] {
  const before = db.prepare("SELECT id, time_created, data FROM message WHERE session_id = ? AND (time_created, id) < (?, ?) ORDER BY time_created DESC, id DESC LIMIT ?")
    .all(session, hit.time_created, hit.id, messageSpan) as unknown as MessageRow[];
  const from = db.prepare("SELECT id, time_created, data FROM message WHERE session_id = ? AND (time_created, id) >= (?, ?) ORDER BY time_created, id LIMIT ?")
    .all(session, hit.time_created, hit.id, messageSpan + 1) as unknown as MessageRow[];
  return [...before.reverse(), ...from];
}

function sessionMessages(db: DatabaseSync, session: string) {
  const parts = db.prepare("SELECT data FROM part WHERE message_id = ? AND session_id = ? ORDER BY id");
  return (row: MessageRow): ReaderMessage[] => {
    const message = parsed(row.data);
    const created = field(field(message, "time"), "created") ?? row.time_created;
    return parts.all(row.id, session).flatMap(({ data }) => {
      const part = parsed(data);
      return part === undefined ? [] : opencodePartMessages(field(message, "role"), created, part);
    });
  };
}

/**
 * OpenCode 1.19.6 keeps every chat in one SQLite database, opened here read-only: a `message` row per message and a
 * `part` row per piece of it, text, a tool call or a question, each with its session. OpenCode keeps the database in
 * WAL mode, so it can be read while OpenCode writes it.
 */
export const opencodeReader: ChatReader = {
  agent: "opencode",
  checkedAt,
  resume: session => session === undefined ? undefined : `opencode -s ${session}`,
  async find(claim: SessionClaim, place: ChatPlace, context: ReaderContext): Promise<ChatFound> {
    const session = claim.session;
    if (session === undefined) return { unreachable: { kind: "history-not-found", agent: "opencode" } };
    const missing: ChatFound = { unreachable: { kind: "history-not-found", agent: "opencode", session } };
    const refused = (reason: string) => ({ unreachable: { kind: "read-refused" as const, agent: "opencode" as const, session, reason } });
    const file = opencodeDatabase(context);
    const info = file === undefined ? undefined : await lstat(file).catch(() => undefined);
    if (file === undefined || info === undefined) return missing;
    if (!info.isFile()) return refused(`${file} isn't a file`);
    context.signal?.throwIfAborted();
    if (context.budget.files <= 0) return refused("the search read as many files as it may");
    let db: DatabaseSync | undefined;
    try {
      db = new DatabaseSync(file, { readOnly: true, timeout: 5000 });
      db.exec("BEGIN"); // Measure and search the same snapshot while OpenCode writes to the database.
      const row = db.prepare(`SELECT
        (SELECT coalesce(sum(octet_length(data)), 0) FROM message WHERE session_id = session.id) +
        (SELECT coalesce(sum(octet_length(data)), 0) FROM part WHERE session_id = session.id) AS bytes
        FROM session WHERE id = ?`).get(session);
      if (row === undefined) return missing;
      const size = Number(row.bytes);
      if (size > context.budget.bytes) return refused(`the session's chat in ${file} is larger than the search may read`);
      context.budget.files -= 1;
      context.budget.bytes -= size;
      const hits = db.prepare(`SELECT id, time_created, data FROM message WHERE session_id = ?
        AND id IN (SELECT message_id FROM part WHERE session_id = ? AND instr(data, ?) > 0)
        ORDER BY time_created, id`).iterate(session, session, place.marker) as unknown as Iterable<MessageRow>;
      const messagesOf = sessionMessages(db, session);
      let missed: "quoted" | "unread" | undefined;
      for (const hit of hits) {
        const messages = messagesOf(hit);
        if (!messages.some(message => printsMarker(message, place.marker, claim.call))) {
          if (messages.some(message => message.text.includes(place.marker))) missed = "quoted";
          else missed ??= "unread";
          continue;
        }
        const around = rowsAround(db, session, hit).flatMap(row => row.id === hit.id ? messages : messagesOf(row));
        const excerpt = excerptMessages(around, place.marker, claim.call);
        if (typeof excerpt === "object") return { excerpt: { agent: "opencode", session, ...excerpt } };
        return refused("the marked output couldn't be read with its surrounding messages");
      }
      return notFound("opencode", claim, missed, checkedAt);
    } catch (error) {
      return refused(`${file} can't be read as ${checkedAt}: ${(error as Error).message.split("\n")[0]}`);
    } finally {
      db?.close();
    }
  },
};
