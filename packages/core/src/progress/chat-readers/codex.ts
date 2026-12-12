import { join } from "node:path";

import type { ChatPlace, SessionClaim } from "../chat-place.ts";
import { filesIn, findInFiles, foldersIn, toolResult, type ChatFound, type ChatReader, type ReaderContext, type ReaderMessage } from "./reader.ts";
import { questionWords } from "./session-format.ts";

const field = (value: unknown, key: string): unknown => typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;

const parsed = (text: unknown): unknown => {
  if (typeof text !== "string") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** The text of a message's content or a tool's output: a string, or a list of `input_text` and `output_text` parts. */
function partsText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.flatMap(part => (field(part, "type") === "input_text" || field(part, "type") === "output_text") && typeof field(part, "text") === "string" ? [field(part, "text") as string] : []).join("\n");
}

/** What a function call was asked to do: `exec_command`'s `cmd`, or the tool's name. */
function callWords(name: string, args: unknown): string {
  const command = field(args, "cmd");
  return typeof command === "string" ? `${name}: ${command}` : name;
}

/** The person's answers in a `request_user_input` output, `{"answers": {"<id>": {"answers": [...]}}}`, in the order the call asked them. */
function answerWords(output: unknown, ids: readonly string[]): string | undefined {
  const answers = field(parsed(output), "answers");
  if (typeof answers !== "object" || answers === null || Array.isArray(answers)) return undefined;
  const order = [...ids, ...Object.keys(answers).filter(id => !ids.includes(id))];
  const words = order.flatMap(id => {
    const list = field(field(answers, id), "answers");
    return Array.isArray(list) && list.length > 0 && list.every(answer => typeof answer === "string") ? [list.join(", ")] : [];
  });
  return words.length === 0 ? undefined : `Answered: ${words.join("; ")}`;
}

/** A shell command the person ran with `!`, which Codex keeps as a user message wrapped in `<user_shell_command>`. */
function userShellCommand(text: string): ReaderMessage | undefined {
  const prefix = "<user_shell_command>\n<command>\n";
  const suffix = "\n</result>\n</user_shell_command>";
  if (!text.startsWith(prefix) || !text.endsWith(suffix)) return undefined;
  const [command, result, extra] = text.slice(prefix.length, -suffix.length).split("\n</command>\n<result>\n", 3);
  if (result === undefined || extra !== undefined) return undefined;
  const header = /^Exit code: (-?\d+)\n(?:Duration: \d+(?:\.\d+)? seconds\n)?Output:\n/.exec(result);
  if (header === null) return undefined;
  const output = result.slice(header[0].length);
  return { who: "tool", text: `${command}\n${output}`, ...header[1] === "0" ? { output } : {} };
}

/** Codex serializes the shell exit status in the output header, not as part of the tool's output body. */
function functionOutput(text: string): string | undefined {
  if (!/^(?:Chunk ID: |Wall time: |Process exited with code |Exit code: )/.test(text)) return text;
  const label = /\r?\nOutput:\r?\n/.exec(text);
  if (label === null || /^(?:Exit code: |Process exited with code )-?[1-9]\d*$/m.test(text.slice(0, label.index))) return undefined;
  return text.slice(label.index + label[0].length);
}

/** Context Codex adds as user messages: AGENTS.md, and text wrapped whole in one tag, such as `<environment_context>`. */
const isCodexContext = (text: string): boolean => text.startsWith("# AGENTS.md instructions") || /^<([a-z_]+)[\s>][\s\S]*<\/\1>$/.test(text);

function messageWords(item: unknown, time: { at?: string }): ReaderMessage[] {
  const role = field(item, "role");
  const content = field(item, "content");
  if (role === "assistant") {
    const text = partsText(content);
    return text === "" ? [] : [{ who: "agent", text, ...time }];
  }
  if (role !== "user" || !Array.isArray(content)) return [];
  const kinds = field(field(item, "internal_chat_message_metadata_passthrough"), "content_item_kinds");
  return content.flatMap((part, index): ReaderMessage[] => {
    if (field(part, "type") !== "input_text" || typeof field(part, "text") !== "string") return [];
    const text = (field(part, "text") as string).trim();
    if (text.startsWith("<user_shell_command>")) {
      const shell = Array.isArray(kinds) && kinds[index] === "shell.user_command" ? userShellCommand(text.replaceAll("\r\n", "\n")) : undefined;
      return [shell === undefined ? { who: "you", text, ...time } : { ...shell, ...time }];
    }
    return text === "" || isCodexContext(text) ? [] : [{ who: "you", text, ...time }];
  });
}

/**
 * A reader of one rollout's lines, in order. A `response_item` line holds the model's history: messages, function and
 * custom tool calls, and their outputs. A `request_user_input` call is the agent's question, and its output, which only
 * the call's id ties to it, the person's answer. A command completion can flag a failed call but is not itself output.
 */
function rolloutMessages(): (line: Record<string, unknown>) => ReaderMessage[] {
  const asked = new Map<string, string[]>();
  const failed = new Set<string>();
  return line => {
    const item = line.payload;
    if (line.type === "event_msg" && field(item, "type") === "item_completed") {
      const command = field(item, "item");
      const id = field(command, "id");
      const status = field(command, "status");
      const exit = field(command, "exit_code");
      if (field(command, "type") === "CommandExecution" && typeof id === "string"
        && (status === "failed" || status === "declined" || (typeof exit === "number" && exit !== 0))) failed.add(id);
    }
    if (line.type !== "response_item") return [];
    const time = typeof line.timestamp === "string" ? { at: line.timestamp } : {};
    const type = field(item, "type");
    if (type === "message") return messageWords(item, time);
    if (type === "function_call" || type === "custom_tool_call") {
      const name = String(field(item, "name") ?? "tool");
      if (type === "function_call" && name === "request_user_input") {
        const args = parsed(field(item, "arguments"));
        const question = questionWords(args);
        if (question !== undefined) {
          const questions = field(args, "questions");
          asked.set(String(field(item, "call_id")), Array.isArray(questions) ? questions.flatMap(entry => typeof field(entry, "id") === "string" ? [field(entry, "id") as string] : []) : []);
          return [{ who: "agent", text: question, ...time }];
        }
      }
      return [{ who: "tool", text: type === "function_call" ? callWords(name, parsed(field(item, "arguments"))) : name, ...time }];
    }
    if (type === "function_call_output" || type === "custom_tool_call_output") {
      const id = field(item, "call_id");
      const ids = typeof id === "string" ? asked.get(id) : undefined;
      const answer = ids === undefined ? undefined : answerWords(field(item, "output"), ids);
      if (answer !== undefined) return [{ who: "you", text: answer, ...time }];
      const text = partsText(field(item, "output"));
      if (text === "") return [];
      const output = typeof id === "string" && failed.has(id) ? undefined : functionOutput(text);
      if (output === undefined) return [{ who: "tool", text, ...time }];
      return [{ ...toolResult(output, id), text, ...time }];
    }
    return [];
  };
}

const two = (value: number) => String(value).padStart(2, "0");
const day = 24 * 60 * 60 * 1000;

/** The `YYYY/MM/DD` folders Codex files a rollout under, in the local time it was created. */
async function dayFolders(sessions: string): Promise<string[]> {
  const years = await foldersIn(sessions);
  const months = (await Promise.all(years.map(foldersIn))).flat();
  return (await Promise.all(months.map(foldersIn))).flat().sort().reverse();
}

/**
 * The rollout files of `thread`: first in the day folders around `at`, since a rollout lives in the folder of the day
 * it was created, then in every other day folder, newest first, for a thread resumed later, then among archived ones.
 */
async function rolloutFiles(home: string, thread: string, at: string): Promise<string[]> {
  const sessions = join(home, "sessions");
  const named = (name: string) => name.startsWith("rollout-") && name.endsWith(".jsonl") && (name.endsWith(`-${thread}.jsonl`) || name.includes(`-${thread}_`));
  const time = Date.parse(at);
  const near = [...new Set([time, time - day, time + day].map(moment => {
    const date = new Date(moment);
    return join(sessions, String(date.getFullYear()), two(date.getMonth() + 1), two(date.getDate()));
  }))];
  const folders = [...near, ...(await dayFolders(sessions)).filter(folder => !near.includes(folder)), join(home, "archived_sessions")];
  return (await Promise.all(folders.map(folder => filesIn(folder, named)))).flat();
}

const codexCheckedAt = "Codex chats as of Codex 0.177.1";

/**
 * Codex keeps each thread as a rollout, `rollout-<time>-<thread>.jsonl`, in a folder per day under `sessions` in its
 * home, `~/.codex` or CODEX_HOME, and moves it to `archived_sessions` when the thread is archived. The session claim is
 * the thread, `CODEX_THREAD_ID`.
 */
export const codexReader: ChatReader = {
  agent: "codex",
  checkedAt: codexCheckedAt,
  resume: session => session === undefined ? undefined : `codex resume ${session}`,
  async find(claim: SessionClaim, place: ChatPlace, context: ReaderContext): Promise<ChatFound> {
    const thread = claim.session;
    if (thread === undefined) return { unreachable: { kind: "history-not-found", agent: "codex" } };
    const home = context.env.CODEX_HOME || join(context.home, ".codex");
    return await findInFiles("codex", claim, home, await rolloutFiles(home, thread, place.at), place, context, rolloutMessages(), codexCheckedAt);
  },
};
