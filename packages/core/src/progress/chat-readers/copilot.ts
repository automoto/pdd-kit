import { join } from "node:path";

import type { ChatPlace, SessionClaim } from "../chat-place.ts";
import { filesIn, findInFiles, toolResult, type ChatFound, type ChatMessage, type ChatReader, type ReaderContext, type ReaderMessage } from "./reader.ts";

const field = (value: unknown, key: string): unknown => typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;
const words = (value: unknown): string | undefined => typeof value === "string" && value.trim() !== "" ? value : undefined;
const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** An `ask_user` question with the choices its form offered: each field's `enum`. */
function askedWords(question: unknown, choices: string[]): string | undefined {
  const text = words(question);
  if (text === undefined) return undefined;
  return choices.length === 0 ? `Asked: ${text}` : `Asked: ${text} (${choices.join(" / ")})`;
}

const formChoices = (schema: unknown): string[] => Object.values(field(schema, "properties") ?? {}).flatMap(property => strings(field(property, "enum")));

const valueWords = (value: unknown): string => typeof value === "string" ? value : Array.isArray(value) ? value.map(valueWords).join(", ") : JSON.stringify(value);

/** What the person answered in an `ask_user` form: the one field's value, or each field by name. */
function formAnswer(content: unknown): string | undefined {
  const fields = Object.entries(typeof content === "object" && content !== null ? content : {});
  if (fields.length === 0) return undefined;
  return fields.length === 1 ? valueWords(fields[0]![1]) : fields.map(([name, value]) => `${name}: ${valueWords(value)}`).join(", ");
}

const answered = (text: string | undefined): string | undefined => text === undefined ? undefined : `Answered: ${text}`;

/** The question and the person's answer that a `human_response.recorded` event holds, in its `ask_user` or `user_input` form. */
function humanResponse(data: unknown, asked: boolean, at: { at?: string }): ChatMessage[] {
  const response = field(data, "response");
  const kind = field(response, "responseKind");
  const question = kind === "ask_user" ? askedWords(field(response, "message"), formChoices(field(response, "requestedSchema")))
    : kind === "user_input" ? askedWords(field(response, "question"), strings(field(response, "choices"))) : undefined;
  if (question === undefined) return [];
  const action = field(response, "action");
  const answer = kind === "ask_user"
    ? action === "decline" ? "Declined to answer." : action === "cancel" ? "Dismissed the question." : answered(formAnswer(field(response, "content")))
    : field(response, "dismissed") === true ? "Dismissed the question." : answered(words(field(response, "answer")));
  return [
    ...asked ? [] : [{ who: "agent" as const, text: question, ...at }],
    ...answer === undefined ? [] : [{ who: "you" as const, text: answer, ...at }],
  ];
}

/**
 * The messages of a Copilot CLI session's `events.jsonl`, one event at a time in the file's order: the person's
 * messages, the agent's, each tool's run and result, and each `ask_user` question with the answer that
 * `human_response.recorded` keeps. The tool result of a question repeats that answer, so it is left out.
 */
function copilotEvents(): (event: Record<string, unknown>) => ReaderMessage[] {
  const questions = new Set<string>();
  return event => {
    const data = event.data;
    const at = typeof event.timestamp === "string" ? { at: event.timestamp } : {};
    const call = field(data, "toolCallId");
    switch (event.type) {
      case "user.message": {
        const text = words(field(data, "content"));
        return text === undefined ? [] : [{ who: "you", text, ...at }];
      }
      case "assistant.message": {
        const text = words(field(data, "content"));
        return text === undefined ? [] : [{ who: "agent", text, ...at }];
      }
      case "tool.execution_start": {
        const name = field(data, "toolName");
        if (typeof name !== "string") return [];
        const input = field(data, "arguments");
        if (name === "ask_user") {
          const question = askedWords(field(input, "message"), formChoices(field(input, "requestedSchema")));
          if (question === undefined) return [];
          if (typeof call === "string") questions.add(call);
          return [{ who: "agent", text: question, ...at }];
        }
        const command = words(field(input, "command"));
        return [{ who: "tool", text: command === undefined ? name : `${name}: ${command}`, ...at }];
      }
      case "human_response.recorded": {
        const asked = typeof call === "string" && questions.has(call);
        if (typeof call === "string") questions.add(call);
        return humanResponse(data, asked, at);
      }
      case "tool.execution_complete": {
        if (typeof call === "string" && questions.has(call)) return [];
        const result = field(data, "result");
        const output = words(field(result, "detailedContent")) ?? words(field(result, "content"));
        if (output !== undefined && field(data, "success") !== false) return [{ ...toolResult(output, call), ...at }];
        const text = output ?? words(field(field(data, "error"), "message"));
        return text === undefined ? [] : [{ who: "tool", text, ...at }];
      }
      default:
        return [];
    }
  };
}

const checkedAt = "Copilot CLI chats as of Copilot CLI 1.0.125";

/**
 * Copilot CLI keeps each session's events in `session-state/<session>/events.jsonl` under `~/.copilot`, or under
 * COPILOT_HOME when it is set and not empty. It writes them about a second late, so a place is read when it is opened.
 */
export const copilotReader: ChatReader = {
  agent: "copilot",
  checkedAt,
  resume: session => session === undefined ? undefined : `copilot --resume=${session}`,
  async find(claim: SessionClaim, place: ChatPlace, context: ReaderContext): Promise<ChatFound> {
    const session = claim.session;
    if (session === undefined) return { unreachable: { kind: "history-not-found", agent: "copilot" } };
    const root = join(context.env.COPILOT_HOME || join(context.home, ".copilot"), "session-state");
    const files = await filesIn(join(root, session), name => name === "events.jsonl");
    return await findInFiles("copilot", claim, root, files, place, context, copilotEvents(), checkedAt);
  },
};
