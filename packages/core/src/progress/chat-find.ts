import { homedir } from "node:os";

import type { Agent, ChatPlace, SessionClaim } from "./chat-place.ts";
import { claudeReader } from "./chat-readers/claude.ts";
import { codexReader } from "./chat-readers/codex.ts";
import { copilotReader } from "./chat-readers/copilot.ts";
import { droidReader } from "./chat-readers/droid.ts";
import { geminiReader } from "./chat-readers/gemini.ts";
import { kiroReader } from "./chat-readers/kiro.ts";
import { opencodeReader } from "./chat-readers/opencode.ts";
import { defaultBudget, type ChatFound, type ChatReader, type ChatReaders, type ChatUnreachable, type ReaderContext } from "./chat-readers/reader.ts";
import { atomicReader, piReader } from "./chat-readers/session-format.ts";

/** Amp keeps its chats online, so no reader on this machine can show them: the preview names the command that can. */
export const ampReader: ChatReader = {
  agent: "amp",
  checkedAt: "Amp chats as of Amp 0.0.1797019240",
  resume: session => session === undefined ? undefined : `amp threads continue ${session}`,
  async find(claim: SessionClaim): Promise<ChatFound> {
    return { unreachable: { kind: "online", agent: "amp", ...claim.session === undefined ? {} : { session: claim.session } } };
  },
};

export type { ChatReaders } from "./chat-readers/reader.ts";

/** pdd-kit's own reader for every agent, each through the agent's public way to read its chats. */
export const coreReaders: ChatReaders = {
  atomic: atomicReader, pi: piReader, opencode: opencodeReader, claude: claudeReader, copilot: copilotReader,
  codex: codexReader, droid: droidReader, kiro: kiroReader, gemini: geminiReader, amp: ampReader,
};

/** The readers `find_chat_place` uses: an integration's own readers, which read through the agent's plugin API, before pdd-kit's. */
export const withHostReaders = (host: Partial<Record<Agent, ChatReader>>, readers: ChatReaders = coreReaders): ChatReaders => ({ ...readers, ...host });

/** What a search may use by default: this user's home, the project, the process's environment, and the default budget. */
export const readerContext = (project: string | undefined, signal?: AbortSignal): ReaderContext => ({
  home: homedir(), ...project === undefined ? {} : { project }, env: process.env, budget: { ...defaultBudget }, ...signal === undefined ? {} : { signal },
});

/**
 * The messages around `place`'s marker, or why they can't be shown. It tries each session the place claims, in order,
 * and returns the first chat that holds the marker. A claim's session counts only then. When none holds it, the reason
 * given is the first claim's, since the first is the agent whose shell it most likely was. A reader that throws is
 * taken as refusing.
 */
export async function findChatPlace(place: ChatPlace | undefined, context: ReaderContext, readers: ChatReaders = coreReaders): Promise<ChatFound> {
  if (place === undefined) return { unreachable: { kind: "no-place" } };
  if (place.sessions.length === 0) return { unreachable: { kind: "no-agent" } };
  let first: ChatUnreachable | undefined;
  for (const claim of place.sessions) {
    context.signal?.throwIfAborted();
    const found = await readers[claim.agent].find(claim, place, context).catch((error: unknown): ChatFound => {
      if (context.signal?.aborted) throw error;
      return { unreachable: { kind: "read-refused", agent: claim.agent, ...claim.session === undefined ? {} : { session: claim.session }, reason: error instanceof Error ? error.message : String(error) } };
    });
    if ("excerpt" in found) return found;
    first ??= found.unreachable;
  }
  return { unreachable: first! };
}
