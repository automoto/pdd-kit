import { agentNames, placeTime, type ChatPlace } from "./chat-place.ts";
import type { ChatFound, ChatMessage, ChatReaders, ChatUnreachable } from "./chat-readers/reader.ts";
import type { Step } from "./progress-rules.ts";
import { stepPlace, type Openable, type RenderStyle, type Span, type StepEntry, type Tone } from "./render.ts";
import { printedText } from "../workflows/lib/printed-path.ts";

/** Why a chat can't be shown, in a sentence for the person. */
export function unreachableWords(why: ChatUnreachable): string {
  switch (why.kind) {
    case "no-place": return "This step was recorded before pdd-kit kept links to the chat.";
    case "no-agent": return "pdd-kit couldn't tell which agent's chat this was.";
    case "online": return `${agentNames[why.agent]} keeps its chats online, so pdd-kit can't read this one.`;
    case "history-not-found": return `${agentNames[why.agent]}'s chat isn't on this machine. It may have been deleted or moved.`;
    case "marker-not-found": return `${agentNames[why.agent]}'s chat doesn't hold this mark. It may have been rewound, or not written yet.`;
    case "read-refused": return `pdd-kit didn't read ${agentNames[why.agent]}'s chat: ${why.reason}.`;
  }
}

/** Each recorded step in a few plain words, as a step's preview lists them. */
const stepNames: Record<Step, string> = {
  "plan.intent": "Worked out what it should do", "plan.backend": "Chose how to check it", "plan.spec": "Wrote the contracts", "plan.check": "Checked the contracts",
  "plan.review": "Reviewers checked the contracts", "plan.write": "Wrote the plan", "plan.intent-review": "Asked you to check the plan", "plan.ready": "Asked you to approve the plan",
  approved: "You approved the plan", "prove.implement": "Wrote the code and its proof", "prove.attack": "Security testing", "prove.repair": "Fixed what testing found",
  proved: "Proven", blocked: "Blocked", failed: "Couldn't prove it", "ship.build": "Wired the proof into the build", "ship.ci": "Added the proof to CI", "ship.done": "CI checks the proof",
  "setup.install": "Installing", "setup.connect": "Connecting it to the project", "setup.ready": "Set up", "quick.checking": "Checking", "quick.done": "Finished checking",
};

/** One recorded step as a line of its preview's card: what happened, its try, when, and whether it links to the chat. */
export function entryWords(entry: StepEntry): string {
  const tried = entry.try === undefined ? "" : `, try ${entry.try}`;
  const note = entry.note === undefined ? "" : `: ${printedText(entry.note)}`;
  return `${stepNames[entry.step]}${tried}${note} · ${placeTime(entry.at)}`;
}

/** Where the chat stands in a preview: being read, read, or out of reach and what is known of it. */
export type PreviewChat =
  | { state: "none" }
  | { state: "loading" }
  | { state: "found"; agent: string; session?: string; messages: ChatMessage[]; marked: number }
  | { state: "unreachable"; why: string; known: string[] };

/** What a preview shows: its title, the card (the question and answer, or the steps), and the chat around the place. */
export interface Preview { title: string; card: string[]; place?: ChatPlace; chat: PreviewChat }

/** Markdown's bold marks taken out, as the card shows a decision's words plainly. */
const withoutEmphasis = (text: string) => text.replaceAll("**", "").replaceAll("__", "");

/** The preview of `open` before its chat is read: the card, and the chat loading when it has a place. */
export function previewOf(open: Openable): Preview {
  if (open.kind === "decision") {
    const { decision } = open;
    return { title: printedText(decision.title), card: [printedText(withoutEmphasis(decision.text))], ...decision.place === undefined ? {} : { place: decision.place }, chat: placeChat(decision.place) };
  }
  const place = stepPlace(open.entries);
  return { title: open.label, card: open.entries.map(entryWords), ...place === undefined ? {} : { place }, chat: placeChat(place) };
}

const placeChat = (place: ChatPlace | undefined): PreviewChat => place === undefined
  ? { state: "unreachable", why: "This step was recorded before pdd-kit kept links to the chat.", known: [] }
  : { state: "loading" };

/** What is known of a place whose chat can't be shown: its time, and each agent and session it claims with the command that reopens it. */
export function knownOf(place: ChatPlace, readers: ChatReaders): string[] {
  return [
    `Time: ${placeTime(place.at)}`,
    ...place.sessions.flatMap(claim => {
      const resume = readers[claim.agent].resume(claim.session);
      return [`${agentNames[claim.agent]}${claim.session === undefined ? "" : `, session ${claim.session}`}${resume === undefined ? "" : `. To reopen it: ${resume}`}`];
    }),
  ];
}

/** The preview once its chat was searched. */
export function previewFound(preview: Preview, found: ChatFound, readers: ChatReaders): Preview {
  if ("excerpt" in found) {
    const { agent, session, messages, marked } = found.excerpt;
    return { ...preview, chat: { state: "found", agent: agentNames[agent], ...session === undefined ? {} : { session }, messages, marked } };
  }
  return { ...preview, chat: { state: "unreachable", why: unreachableWords(found.unreachable), known: preview.place === undefined ? [] : knownOf(preview.place, readers) } };
}

const whoWords: Record<ChatMessage["who"], string> = { you: "You", agent: "Agent", tool: "Tool" };

/** `text` broken at spaces and line breaks into lines of at most `room` characters; a word longer than that is broken too. */
export function wrapText(text: string, room: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      let rest = word;
      while ([...rest].length > room) {
        if (line !== "") lines.push(line);
        lines.push([...rest].slice(0, room).join(""));
        rest = [...rest].slice(room).join("");
        line = "";
      }
      const joined = line === "" ? rest : `${line} ${rest}`;
      if ([...joined].length <= room) line = joined;
      else {
        lines.push(line);
        line = rest;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** A line of a preview: its spans, painted by the panel. */
export type PreviewLine = Span[];

const hhmm = (at: string | undefined) => at === undefined || Number.isNaN(Date.parse(at)) ? "" : ` · ${placeTime(at).split(" ").at(-2)}`;

/**
 * A preview as lines `columns` wide: the title, the card, then the chat. Each message is labelled with who said it and
 * when, its words indented below; the marked message also says "this step" in words, so it never rests on colour alone.
 */
export function previewSpans(preview: Preview, columns: number, style: RenderStyle = {}): PreviewLine[] {
  const room = Math.max(8, columns);
  const indent = "  ";
  const lines: PreviewLine[] = [[{ text: preview.title, tone: "strong" }]];
  for (const paragraph of preview.card) for (const line of wrapText(paragraph, room)) lines.push([{ text: line }]);
  lines.push([]);
  const chat = preview.chat;
  if (chat.state === "loading") lines.push([{ text: "Reading the chat…", tone: "muted" }]);
  else if (chat.state === "unreachable") {
    for (const line of wrapText(chat.why, room)) lines.push([{ text: line, tone: "attention" }]);
    for (const known of chat.known) for (const line of wrapText(known, room)) lines.push([{ text: line, tone: "muted" }]);
  } else if (chat.state === "found") {
    lines.push([{ text: `In ${chat.agent}${chat.session === undefined ? "" : `, session ${chat.session}`}`, tone: "muted" }]);
    chat.messages.forEach((message, index) => {
      const here = index === chat.marked;
      const tone: Tone | undefined = here ? "now" : message.who === "tool" ? "muted" : undefined;
      lines.push([{ text: `${whoWords[message.who]}${hhmm(message.at)}`, tone: "strong" }, ...here ? [{ text: style.ascii ? " - this step" : " · this step", tone: "now" as const }] : []]);
      for (const line of wrapText(printedTextKeepingLines(message.text), room - indent.length)) lines.push([{ text: `${indent}${line}`, ...tone === undefined ? {} : { tone } }]);
    });
  }
  return lines;
}

/** `text` with each control character but the line break shown as `\u{…}`, so a chat can't drive the terminal. */
const printedTextKeepingLines = (text: string) => text.split("\n").map(printedText).join("\n");
