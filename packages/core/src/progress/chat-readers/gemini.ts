import { lstat } from "node:fs/promises";
import { join, relative, resolve } from "node:path";

import { leavesFolder } from "../../leaves-folder.ts";
import { isChatId, type ChatPlace, type SessionClaim } from "../chat-place.ts";
import { questionWords } from "./session-format.ts";
import { excerptOf, filesIn, foldersIn, jsonLines, notFound, readChatFile, searchFiles, toolResult, type ChatFound, type ChatReader, type ReaderContext, type ReaderMessage } from "./reader.ts";

type ChatRecord = Record<string, unknown>;

const field = (value: unknown, key: string): unknown => typeof value === "object" && value !== null ? (value as ChatRecord)[key] : undefined;
const isRecord = (value: unknown): value is ChatRecord => typeof value === "object" && value !== null && !Array.isArray(value);
/** `text` as JSON, or undefined when it isn't text or isn't JSON. */
function parsed(text: unknown): unknown {
  if (typeof text !== "string") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const words = (value: unknown): string | undefined => typeof value === "string" && value.trim() !== "" ? value : undefined;

/** The text a Gemini message's content holds: a string, or the `text` of each part that isn't a thought. */
function partsText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.flatMap(part => typeof field(part, "text") === "string" && field(part, "thought") !== true ? [field(part, "text") as string] : []).join("\n");
}

function patchMessage(messages: Map<string, ChatRecord>, patch: ChatRecord): void {
  const message = messages.get(patch.id as string);
  if (message === undefined) return;
  if (patch.content !== undefined) message.content = patch.content;
  if (!Array.isArray(patch.toolCalls) || message.type !== "gemini" || !Array.isArray(message.toolCalls)) return;
  for (const callPatch of patch.toolCalls) {
    const call: unknown = message.toolCalls.find(each => field(each, "id") === field(callPatch, "id"));
    if (isRecord(call) && isRecord(callPatch) && "result" in callPatch) call.result = callPatch.result;
  }
}

function applyPatch(messages: Map<string, ChatRecord>, patch: ChatRecord): void {
  if (typeof patch.id === "string") patchMessage(messages, patch);
  if (Array.isArray(patch.updates)) for (const update of patch.updates) if (isRecord(update) && typeof update.id === "string") patchMessage(messages, update);
  if (Array.isArray(patch.removeIds)) for (const id of patch.removeIds) if (typeof id === "string") messages.delete(id);
  if (Array.isArray(patch.orderIds)) {
    const ordered = patch.orderIds.flatMap(id => typeof id === "string" && messages.has(id) ? [[id, messages.get(id)!] as const] : []);
    for (const [id] of ordered) messages.delete(id);
    for (const [id, message] of ordered) messages.set(id, message);
  }
}

function rewind(messages: Map<string, ChatRecord>, to: string): void {
  const ids = [...messages.keys()];
  const from = ids.indexOf(to);
  if (from < 0) messages.clear();
  else for (const id of ids.slice(from)) messages.delete(id);
}

/**
 * The messages of a Gemini CLI chat file as Gemini itself reads it: a message is appended again each time it changes
 * and its last copy wins, in the place of its first; `$patch` records change, remove or reorder messages; and
 * `$rewindTo` drops a message and every one after it.
 */
function geminiConversation(lines: readonly string[]): ChatRecord[] {
  const messages = new Map<string, ChatRecord>();
  for (const { value } of jsonLines(lines, 0, lines.length)) {
    if (typeof value.$rewindTo === "string") rewind(messages, value.$rewindTo);
    else if (isRecord(value.$patch)) applyPatch(messages, value.$patch);
    else if (typeof value.id === "string") messages.set(value.id, value);
  }
  return [...messages.values()];
}

/** The answers an `ask_user` call returned to the model, `{"answers":{"0":"beta"}}`, in the order of its questions. */
function askAnswer(output: unknown): string | undefined {
  const answers = field(parsed(output), "answers");
  const given = isRecord(answers) ? Object.entries(answers).sort(([a], [b]) => Number(a) - Number(b)).flatMap(([, answer]) => typeof answer === "string" ? [answer] : []) : [];
  return given.length === 0 ? undefined : `Answered: ${given.join("; ")}`;
}

/** Gemini can report a successful tool call even when the shell includes a failing exit code in its result. */
function shellOutput(text: string): string | undefined {
  if (/^(?:Exit Code: -?[1-9]\d*|Signal: .+|Error: .+)$/m.test(text)) return undefined;
  return text.replace(/^(?:<untrusted_context(?: source="shell_remote")?>\r?\n)?Output: /, "");
}

/** A tool call's run and its result, or an `ask_user` call's question and the person's answer. */
function toolCallMessages(call: unknown, at: { at?: string }): ReaderMessage[] {
  const name = field(call, "name");
  if (typeof name !== "string") return [];
  const args = field(call, "args");
  const results = field(call, "result");
  const reply = field(Array.isArray(results) ? results[0] : undefined, "functionResponse");
  const response = field(reply, "response");
  const done = typeof field(call, "timestamp") === "string" ? { at: field(call, "timestamp") as string } : at;
  if (name === "ask_user") {
    const asked = questionWords(args);
    const answer = askAnswer(field(response, "output"));
    return [...asked === undefined ? [] : [{ who: "agent" as const, text: asked, ...at }], ...answer === undefined ? [] : [{ who: "you" as const, text: answer, ...done }]];
  }
  const command = words(field(args, "command"));
  const run: ReaderMessage = { who: "tool", text: command === undefined ? name : `${name}: ${command}`, ...at };
  const output = words(field(response, "output"));
  const status = field(call, "status");
  const id = field(reply, "id");
  const matches = id === undefined || field(call, "id") === undefined || id === field(call, "id");
  if (output !== undefined && matches && (status === undefined || status === "success") && field(response, "error") === undefined) {
    const evidence = name === "run_shell_command" ? shellOutput(output) : output;
    if (evidence !== undefined) return [run, { ...toolResult(evidence, id), text: output, ...done }];
  }
  const text = output ?? words(field(response, "error")) ?? words(field(call, "resultDisplay"));
  return text === undefined ? [run] : [run, { who: "tool", text, ...done }];
}

const preambles = ["<session_context>", "<hook_context>"];

/**
 * One Gemini message as the preview shows it: the person's words, or the agent's words and then each of its tool
 * calls with the result. The `user` record that hands a tool's result back to the model repeats the call's result, so
 * it shows nothing, and neither does the context Gemini sends ahead of the first prompt.
 */
function geminiMessages(record: ChatRecord): ReaderMessage[] {
  const at = typeof record.timestamp === "string" ? { at: record.timestamp } : {};
  const text = partsText(record.content).trim();
  if (record.type === "user") return text === "" || preambles.some(preamble => text.startsWith(preamble)) ? [] : [{ who: "you", text, ...at }];
  if (record.type !== "gemini") return [];
  const calls = Array.isArray(record.toolCalls) ? record.toolCalls : [];
  return [...text === "" ? [] : [{ who: "agent" as const, text, ...at }], ...calls.flatMap(call => toolCallMessages(call, at))];
}

/** Whether `folder` is `project` or holds it. */
const holds = (folder: string, project: string): boolean => !leavesFolder(relative(resolve(folder), resolve(project)));

/** The folders under `tmp` where Gemini keeps the chats of each folder it ran in that holds `project`, from `projects.json`. */
async function projectFolders(gemini: string, project: string): Promise<string[]> {
  const registry = field(parsed(await readChatFile(gemini, join(gemini, "projects.json"))), "projects");
  if (!isRecord(registry)) return [];
  return Object.entries(registry).flatMap(([folder, slug]) => typeof slug === "string" && isChatId(slug) && holds(folder, project) ? [join(gemini, "tmp", slug)] : []);
}

const sessionName = /^session-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-.+\.jsonl$/;

/** Whether a chat file's name says its session started by `at`. Gemini names the file with the minute it started, in UTC. */
function startedBy(name: string, at: number): boolean {
  const parts = sessionName.exec(name);
  return parts !== null && Date.parse(`${parts[1]}T${parts[2]}:${parts[3]}:00Z`) <= at;
}

/** Each session's chat file in `folders` that started by `at`, the last changed first. */
async function chatsAround(folders: readonly string[], at: string): Promise<string[]> {
  const time = Date.parse(at);
  const files = (await Promise.all(folders.map(folder => filesIn(join(folder, "chats"), name => startedBy(name, time))))).flat();
  const dated = await Promise.all(files.map(async file => ({ file, changed: (await lstat(file).catch(() => undefined))?.mtimeMs ?? 0 })));
  return dated.sort((a, b) => b.changed - a.changed).map(entry => entry.file);
}

/** The session a chat file belongs to, from its first line. */
function sessionOf(lines: readonly string[]): { session?: string } {
  const session = jsonLines(lines, 0, 1)[0]?.value.sessionId;
  return typeof session === "string" && isChatId(session) ? { session } : {};
}

const checkedAt = "Gemini CLI chats as of Gemini CLI 0.73.0";

/**
 * Gemini CLI gives its shell no session, so this reader searches the chats of the folders Gemini ran in that hold the
 * project, under `~/.gemini`, or under GEMINI_CLI_HOME. With no project it searches every folder's chats. It reads only
 * the sessions that started by the place's time, the last changed first, and names the session the marker is in.
 */
export const geminiReader: ChatReader = {
  agent: "gemini",
  checkedAt,
  resume: session => session === undefined ? undefined : `gemini --resume ${session}`,
  async find(claim: SessionClaim, place: ChatPlace, context: ReaderContext): Promise<ChatFound> {
    const gemini = join(context.env.GEMINI_CLI_HOME || context.home, ".gemini");
    const root = join(gemini, "tmp");
    const folders = context.project === undefined ? await foldersIn(root) : await projectFolders(gemini, context.project);
    const files = await chatsAround(folders, place.at);
    if (files.length === 0) return { unreachable: { kind: "history-not-found", agent: "gemini" } };
    let last: { session?: string } = {};
    const searched = await searchFiles(root, files, place.marker, context.budget, hit => {
      const records = geminiConversation(hit.lines);
      last = sessionOf(hit.lines);
      if (!records.some(record => JSON.stringify(record).includes(place.marker))) return "quoted";
      const excerpt = excerptOf(records, geminiMessages, place.marker, claim.call);
      return typeof excerpt === "object" ? { ...excerpt, ...last } : excerpt;
    }, context.signal);
    if (typeof searched === "object" && "refused" in searched) return { unreachable: { kind: "read-refused", agent: "gemini", reason: searched.refused } };
    if (typeof searched === "object") return { excerpt: { agent: "gemini", ...searched.found } };
    return notFound("gemini", { agent: "gemini", ...last }, searched, checkedAt);
  },
};
