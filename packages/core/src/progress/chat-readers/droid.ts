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

const questionnaireQuestion = /^(?:(?:\d+[.)]|[-*\u2022])\s*)?\[question\]\s*(.+?)\s*(\(multi\))?\s*$/i;
const questionnaireOption = /^(?:(?:\d+[.)]|[-*\u2022])\s*)?\[option\]\s*(.+?)\s*$/i;

/**
 * The questions an AskUser call put: its `questions` list, or the `[question]` and `[option]` lines of its
 * `questionnaire` text, which is shown whole when it has no such line.
 */
function askedWords(input: unknown): string | undefined {
  const questionnaire = field(input, "questionnaire");
  if (typeof questionnaire !== "string") return questionWords(input);
  const questions: { question: string; options: string[] }[] = [];
  for (const line of questionnaire.split(/\r?\n/).map(line => line.trim())) {
    const question = questionnaireQuestion.exec(line);
    if (question) questions.push({ question: question[1]!, options: [] });
    const option = questionnaireOption.exec(line);
    if (option) questions.at(-1)?.options.push(option[1]!);
  }
  return questions.length === 0 ? `Asked: ${questionnaire.trim()}` : questionWords({ questions });
}

const resultQuestion = /^(?:\d+\.\s*)?\[question\][ \t]*(.*)$/i;
const resultAnswer = /^\[answer\][ \t]*(.*)$/i;
const pendingHeading = "Pending queued questions:";
const isResultMarker = (line: string): boolean => {
  const bare = line.replace(/^\\+/, "");
  return resultQuestion.test(bare) || resultAnswer.test(bare) || bare === pendingHeading;
};

/**
 * The question and answer pairs of an AskUser result, read as Droid reads them back: `1. [question] …` then
 * `[answer] …` for each, a line that would read as a marker escaped with a backslash, and a list of questions still
 * queued after the last answer left out.
 */
function resultPairs(text: string): { question: string; answer: string }[] {
  const all = text.split(/\r?\n/);
  const lastAnswer = all.findLastIndex(line => resultAnswer.test(line));
  const pending = all.findIndex((line, index) => lastAnswer >= 0 && index > lastAnswer + 1 && line === pendingHeading && all[index - 1]?.trim() === "");
  const pairs: { question: string[]; answer?: string[] }[] = [];
  let current: string[] | undefined;
  for (const line of pending < 0 ? all : all.slice(0, pending)) {
    const question = resultQuestion.exec(line);
    if (question) {
      current = [question[1] ?? ""];
      pairs.push({ question: current });
      continue;
    }
    const answer = resultAnswer.exec(line);
    if (answer) {
      current = [answer[1] ?? ""];
      const last = pairs.at(-1);
      if (last !== undefined && last.answer === undefined) last.answer = current;
      else pairs.push({ question: [], answer: current });
      continue;
    }
    current?.push(/^\\+/.test(line) && isResultMarker(line) ? line.slice(1) : line);
  }
  return pairs.flatMap(pair => pair.answer === undefined ? [] : [{ question: pair.question.join("\n").trim(), answer: pair.answer.join("\n").trim() }]);
}

/** The person's answers in an AskUser result, or undefined when it holds none, as when the questions were cancelled. */
function answerWords(text: string): string | undefined {
  const pairs = resultPairs(text);
  if (pairs.length === 0) return undefined;
  return `Answered: ${pairs.length === 1 ? pairs[0]!.answer : pairs.map(({ question, answer }) => `${question} ${answer}`).join("; ")}`;
}

/**
 * Whether Droid shows a message row to the person, by its own rule: not a system notice, not hidden from the person's
 * views, not for the model alone, and not a hook's.
 */
function shown(message: unknown): boolean {
  return field(message, "systemNotice") !== true && field(message, "hiddenFromUserViews") !== true && field(message, "isUserVisible") !== false
    && field(message, "visibility") !== "llm_only" && field(message, "hookEventName") === undefined;
}

/**
 * A reader of one Droid transcript's rows, in file order. A `message` row is the person's or the agent's words, a tool
 * call or a tool's result. The result of an AskUser call this reader has seen is the person's answer, since a result
 * names only its call's id.
 */
function droidRowReader(): (row: Record<string, unknown>) => ReaderMessage[] {
  const askCalls = new Set<string>();
  return row => {
    const message = row.message;
    if (row.type !== "message" || !shown(message)) return [];
    const role = field(message, "role");
    const time = typeof row.timestamp === "string" ? { at: row.timestamp } : {};
    const content = field(message, "content");
    const who = role === "user" ? "you" : role === "assistant" ? "agent" : undefined;
    if (who === undefined) return [];
    if (typeof content === "string") return content === "" ? [] : [{ who, text: content, ...time }];
    if (!Array.isArray(content)) return [];
    return content.flatMap((part): ReaderMessage[] => {
      const type = field(part, "type");
      if (type === "text" && typeof field(part, "text") === "string") return [{ who, text: field(part, "text") as string, ...time }];
      if (type === "tool_use" && role === "assistant") {
        const asked = field(part, "name") === "AskUser" ? askedWords(field(part, "input")) : undefined;
        if (asked !== undefined && typeof field(part, "id") === "string") askCalls.add(field(part, "id") as string);
        return [asked === undefined ? { who: "tool", text: callWords(field(part, "name"), field(part, "input")), ...time } : { who: "agent", text: asked, ...time }];
      }
      if (type !== "tool_result" || role !== "user") return [];
      const text = textOf(field(part, "content"));
      if (text === "") return [];
      if (field(part, "is_error") === true) return [{ who: "tool", text, ...time }];
      const call = field(part, "tool_use_id");
      const answered = askCalls.has(String(call)) ? answerWords(text) : undefined;
      if (answered !== undefined) return [{ who: "you", text: answered, ...time }];
      return [{ ...toolResult(text, call), ...time }];
    });
  };
}

const droidCheckedAt = "Droid chats as of Droid 1.32.4";

/**
 * Droid keeps each session as `<session>.jsonl` in a folder per working folder under `.factory/sessions`, in the
 * folder FACTORY_SESSIONS_HOME names, else FACTORY_HOME_OVERRIDE, else the home folder. The reader looks for the
 * session's file in every working folder's folder rather than rebuild Droid's name for it.
 */
export const droidReader: ChatReader = {
  agent: "droid",
  checkedAt: droidCheckedAt,
  resume: session => session === undefined ? undefined : `droid --resume ${session}`,
  async find(claim: SessionClaim, place: ChatPlace, context: ReaderContext): Promise<ChatFound> {
    const session = claim.session;
    if (session === undefined) return { unreachable: { kind: "history-not-found", agent: "droid" } };
    const root = join(context.env.FACTORY_SESSIONS_HOME || context.env.FACTORY_HOME_OVERRIDE || context.home, ".factory", "sessions");
    const files = (await Promise.all((await foldersIn(root)).map(folder => filesIn(folder, name => name === `${session}.jsonl`)))).flat();
    return await findInFiles("droid", claim, root, files, place, context, droidRowReader(), droidCheckedAt);
  },
};
