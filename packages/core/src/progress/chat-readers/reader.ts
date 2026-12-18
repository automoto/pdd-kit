import { lstat } from "node:fs/promises";
import { dirname, join } from "node:path";

import { containedFolder, NativeModuleMissing, type ContainedWrites } from "../../backends/contained-writes.ts";
import { printedPath } from "../../workflows/lib/printed-path.ts";

import { chatLink, chatLinkSpans, isMarker, parseChatReference, type Agent, type ChatPlace, type SessionClaim } from "../chat-place.ts";

/**
 * One message of a chat as the preview shows it: who said it, when, and its words. A tool's run counts as a message,
 * and a tool's output names its tool call when the agent records one.
 */
export interface ChatMessage { who: "you" | "agent" | "tool"; text: string; at?: string; call?: string }

/** The preview text can include a command. Only its separately decoded output can locate a place. */
export interface ReaderMessage extends ChatMessage { output?: string }

export function toolResult(text: string, call?: unknown): ReaderMessage {
  return { who: "tool", text, output: text, ...typeof call === "string" ? { call } : {} };
}

/** A complete record or link line in the output, from the named call when the place specifies one. */
export function printsMarker(message: ReaderMessage, marker: string, call?: string): boolean {
  if (message.who !== "tool" || message.output === undefined || (call !== undefined && message.call !== call)) return false;
  if (!isMarker(marker)) return false;
  return message.output.split(/\r?\n/).some(line => {
    if (line === `Chat mark: ${marker}`) return true;
    if (!line.startsWith("[chat, ")) return false;
    const [link] = chatLinkSpans(line);
    const place = link && parseChatReference(link.reference);
    return place?.marker === marker && line === chatLink(place);
  });
}

/** The messages around a marker, and which of them printed it; or why there are none: the marker is only quoted, or in no message pdd-kit reads. */
export type Excerpted = { messages: ChatMessage[]; marked: number } | "quoted" | "unread";

/** The messages around a place's marker in one agent's chat, and which of them holds the marker. */
export interface ChatExcerpt { agent: Agent; session?: string; messages: ChatMessage[]; marked: number }

/** Why a place's chat can't be shown. Each says what was tried, so the preview can say why and what to run instead. */
export type ChatUnreachable =
  | { kind: "no-place" }
  | { kind: "no-agent" }
  | { kind: "online"; agent: Agent; session?: string }
  | { kind: "history-not-found"; agent: Agent; session?: string }
  | { kind: "marker-not-found"; agent: Agent; session?: string }
  | { kind: "read-refused"; agent: Agent; session?: string; reason: string };

export type ChatFound = { excerpt: ChatExcerpt } | { unreachable: ChatUnreachable };

/** How much a search may read before it gives up: files opened, and bytes read in all. */
export interface ReadBudget { files: number; bytes: number }
export const defaultBudget: ReadBudget = { files: 8, bytes: 64 * 1024 * 1024 };

/** What a reader may use: the home folder agents keep their chats under, the project, the environment, and how much to read. */
export interface ReaderContext {
  home: string;
  /** The root of the project whose progress named the place: where an agent that keys chats by folder looks. */
  project?: string;
  env: Readonly<Record<string, string | undefined>>;
  budget: ReadBudget;
  signal?: AbortSignal;
}

/**
 * One agent's chat reader. It uses that agent's most stable public way to read its chats, an export command or a
 * published file format, and names the release it was checked against: a record it doesn't recognise is refused, never
 * guessed at. It only searches one session's chat for one marker and returns the messages around it.
 */
export interface ChatReader {
  agent: Agent;
  checkedAt: string;
  /** The command that reopens `session` in the agent, for the person to run. */
  resume(session: string | undefined): string | undefined;
  find(claim: SessionClaim, place: ChatPlace, context: ReaderContext): Promise<ChatFound>;
}

/** A reader for each agent. */
export type ChatReaders = Readonly<Record<Agent, ChatReader>>;

/** How many messages the preview shows before and after the marked one. */
export const messagesBefore = 6;
export const messagesAfter = 4;

const longest = 600;
/** A message's words as the preview keeps them: trimmed, and cut at `longest` characters with an ellipsis. */
export const messageText = (text: string): string => {
  const trimmed = text.trim();
  if (trimmed.length <= longest) return trimmed;
  // Each code point takes at most two UTF-16 units. Read one extra to detect overflow even if every character is a pair.
  const prefix = [...trimmed.slice(0, longest * 2 + 1)];
  return prefix.length <= longest ? trimmed : `${prefix.slice(0, longest - 1).join("")}…`;
};

/** The text parts of a message's content, as most agents store it: a string, or a list of `{ type: "text", text }` parts. */
export function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.flatMap(part => typeof part === "object" && part !== null && (part as { type?: unknown }).type === "text" && typeof (part as { text?: unknown }).text === "string" ? [(part as { text: string }).text] : []).join("\n");
}

/** A folder of an agent's chats, bound once: every read and list below it refuses a link, so no link can hand it a file from elsewhere. */
async function boundFolder(folder: string): Promise<ContainedWrites | undefined> {
  return await containedFolder(folder).catch((error: unknown) => {
    if (error instanceof NativeModuleMissing) throw error;
    return undefined;
  });
}

/** A file that holds a marker: its lines, and the index of each line that holds it. */
export interface MarkerHit { file: string; lines: string[]; indices: number[] }

/** What a search found: what `accept` made of a file, or why nothing was found. */
export type Searched<T> = { found: T } | { refused: string } | "quoted" | "unread" | undefined;

/**
 * The first of `files`, all below `root`, that holds `marker` where `accept` finds pdd-kit printed it, within `budget`,
 * which it spends as it reads. A file where `accept` finds the marker only quoted, or in nothing it reads, doesn't end
 * the search. A file read through a link, or one that would take the budget past its end, does, with the reason.
 */
export async function searchFiles<T>(root: string, files: readonly string[], marker: string, budget: ReadBudget, accept: (hit: MarkerHit) => T | "quoted" | "unread", signal?: AbortSignal): Promise<Searched<T>> {
  const folder = await boundFolder(root);
  if (folder === undefined) return undefined;
  let missed: "quoted" | "unread" | undefined;
  try {
    for (const file of files) {
      signal?.throwIfAborted();
      if (budget.files <= 0) return { refused: "the search read as many files as it may" };
      const size = (await lstat(file).catch(() => undefined))?.size;
      if (size === undefined) continue;
      if (size > budget.bytes) return { refused: `${printedPath(file)} is larger than the search may read` };
      budget.files -= 1;
      budget.bytes -= size;
      let read: { text: string } | undefined;
      try {
        read = await folder.read(file);
      } catch {
        return { refused: `${printedPath(file)} is a link, or leads through one, so it isn't read` };
      }
      if (read === undefined || !read.text.includes(marker)) continue;
      const lines = read.text.split("\n");
      const found = accept({ file, lines, indices: lines.flatMap((line, index) => line.includes(marker) ? [index] : []) });
      if (found === "quoted") missed = "quoted";
      else if (found === "unread") missed ??= "unread";
      else return { found: found as T };
    }
    return missed;
  } finally {
    folder.close();
  }
}

/** Each line of `lines` from `from` to `to` that is a JSON object, with its line's index. */
export function jsonLines(lines: readonly string[], from: number, to: number): { index: number; value: Record<string, unknown> }[] {
  const out: { index: number; value: Record<string, unknown> }[] = [];
  for (let index = Math.max(0, from); index < Math.min(lines.length, to); index++) {
    const line = lines[index]!.trim();
    if (!line.startsWith("{")) continue;
    try {
      const value: unknown = JSON.parse(line);
      if (typeof value === "object" && value !== null && !Array.isArray(value)) out.push({ index, value: value as Record<string, unknown> });
    } catch {
      continue;
    }
  }
  return out;
}

/**
 * The messages around the line `index` of a hit: the JSON lines near it, each made into messages by `messages`, cut to
 * {@link messagesBefore} before the message that printed the marker and {@link messagesAfter} after it.
 */
export function excerptAround(hit: MarkerHit, index: number, messages: (record: Record<string, unknown>) => ReaderMessage[], marker: string, call?: string, span = 200): Excerpted {
  return excerptOf(jsonLines(hit.lines, index - span, index + span).map(({ value }) => value), messages, marker, call);
}

/**
 * The messages around the message in `records`, a chat's records in order, that printed `marker` (see
 * {@link printsMarker}), cut to {@link messagesBefore} before it and {@link messagesAfter} after it: "quoted" when
 * messages only quote it, "unread" when no message pdd-kit reads holds it.
 */
export function excerptOf(records: readonly Record<string, unknown>[], messages: (record: Record<string, unknown>) => ReaderMessage[], marker: string, call?: string): Excerpted {
  return excerptMessages(records.flatMap(value => messages(value)), marker, call);
}

export function excerptMessages(all: readonly ReaderMessage[], marker: string, call?: string): Excerpted {
  const at = all.findIndex(message => printsMarker(message, marker, call));
  if (at < 0) return all.some(message => message.text.includes(marker)) ? "quoted" : "unread";
  const from = Math.max(0, at - messagesBefore);
  const shown = all.slice(from, at + messagesAfter + 1).map(({ output, ...message }) => ({ ...message, text: messageText(message.text) }));
  return { messages: shown, marked: at - from };
}

/** The first of each hit's lines around which `excerptAround` finds where the marker was printed; else whether it was quoted. */
export function excerptInHit(hit: MarkerHit, messages: (record: Record<string, unknown>) => ReaderMessage[], marker: string, call?: string): Excerpted {
  let missed: "quoted" | "unread" = "unread";
  for (const index of hit.indices) {
    const excerpt = excerptAround(hit, index, messages, marker, call);
    if (typeof excerpt === "object") return excerpt;
    if (excerpt === "quoted") missed = "quoted";
  }
  return missed;
}

/** The text of `file`, below `folder`, read through the folder's handle: undefined when it isn't there or is reached through a link. */
export async function readChatFile(folder: string, file: string): Promise<string | undefined> {
  const bound = await boundFolder(folder);
  if (bound === undefined) return undefined;
  try {
    return (await bound.read(file).catch(() => undefined))?.text;
  } finally {
    bound.close();
  }
}

/**
 * What is right inside `folder`, each name with its kind, links as themselves; none when it isn't a folder or can't be
 * read. The handle is bound at the folder above, since a bound folder lists what is below it, and a link at `folder` is refused.
 */
async function entriesOf(folder: string): Promise<{ name: string; kind: string }[]> {
  const bound = await boundFolder(dirname(folder));
  if (bound === undefined) return [];
  try {
    return await bound.list(folder).catch(() => undefined) ?? [];
  } finally {
    bound.close();
  }
}

/** The files right inside `folder` whose names `keep` accepts, newest first; none when it can't be read. A link is left out. */
export async function filesIn(folder: string, keep: (name: string) => boolean): Promise<string[]> {
  const names = (await entriesOf(folder)).filter(entry => entry.kind === "file" && keep(entry.name)).map(entry => entry.name);
  const dated = await Promise.all(names.map(async name => ({ file: join(folder, name), at: (await lstat(join(folder, name)).catch(() => undefined))?.mtimeMs ?? 0 })));
  return dated.sort((a, b) => b.at - a.at).map(entry => entry.file);
}

/** The folders right inside `folder`. A link is left out. */
export async function foldersIn(folder: string): Promise<string[]> {
  return (await entriesOf(folder)).filter(entry => entry.kind === "folder").map(entry => join(folder, entry.name));
}

/** What a search that found nothing means: the marker isn't there or is only quoted, or it is in nothing the reader knows. */
export function notFound(agent: Agent, claim: SessionClaim, missed: "quoted" | "unread" | undefined, checkedAt: string): ChatFound {
  const session = claim.session === undefined ? {} : { session: claim.session };
  return missed === "unread"
    ? { unreachable: { kind: "read-refused", agent, ...session, reason: `its chat isn't in a form pdd-kit reads: pdd-kit reads ${checkedAt}` } }
    : { unreachable: { kind: "marker-not-found", agent, ...session } };
}

/**
 * A reader's search for `marker` in `files` under `root`, made into what `find` returns: the excerpt around the output
 * that printed it, or why there is none. `messages` turns one of the agent's records into messages.
 */
export async function findInFiles(agent: Agent, claim: SessionClaim, root: string, files: readonly string[], place: ChatPlace, context: ReaderContext, messages: (record: Record<string, unknown>) => ReaderMessage[], checkedAt: string): Promise<ChatFound> {
  const session = claim.session === undefined ? {} : { session: claim.session };
  if (files.length === 0) return { unreachable: { kind: "history-not-found", agent, ...session } };
  const searched = await searchFiles(root, files, place.marker, context.budget, hit => excerptInHit(hit, messages, place.marker, claim.call), context.signal);
  if (typeof searched === "object" && "refused" in searched) return { unreachable: { kind: "read-refused", agent, ...session, reason: searched.refused } };
  if (typeof searched === "object") return { excerpt: { agent, ...session, ...searched.found } };
  return notFound(agent, claim, searched, checkedAt);
}
