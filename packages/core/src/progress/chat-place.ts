import { randomBytes } from "node:crypto";

/**
 * Where a step or an answer happened in a chat: the agent sessions the shell's environment named, the time, and a
 * marker pdd-kit printed into that chat. Every agent keeps a command's output as it was printed, so a later search for
 * the marker finds the exact message. A session named here is only a claim: a reader counts it once the marker is in
 * that session's history.
 */
export interface ChatPlace { marker: string; at: string; sessions: SessionClaim[] }

/** One agent's claim that the shell runs in its session: the session, and the tool call when the agent names it. */
export interface SessionClaim { agent: Agent; session?: string; call?: string }

export const agents = ["codex", "opencode", "copilot", "claude", "droid", "kiro", "gemini", "amp", "pi", "atomic"] as const;
export type Agent = (typeof agents)[number];
export const isAgent = (word: string): word is Agent => (agents as readonly string[]).includes(word);

/** The names people know each agent by. */
export const agentNames: Record<Agent, string> = {
  codex: "Codex", opencode: "OpenCode", copilot: "Copilot CLI", claude: "Claude Code", droid: "Droid", kiro: "Kiro CLI", gemini: "Gemini CLI", amp: "Amp", pi: "Pi", atomic: "Atomic",
};

const markerPattern = /^pk[0-9a-f]{8}$/;
export const isMarker = (word: string): boolean => markerPattern.test(word);

/** A new marker: `pk` and eight hex digits. */
export const newMarker = (): string => `pk${randomBytes(4).toString("hex")}`;

/**
 * An id as an agent's environment gives it, kept only when it can't name anything but itself: letters, digits, `.`,
 * `_`, `:` and `-`, not starting with a dot, at most 128 characters. Readers build file paths from it, so `..` or a `/`
 * would let any parent process point them elsewhere.
 */
const idPattern = /^[A-Za-z0-9_:-][A-Za-z0-9._:-]{0,127}$/;
export const isChatId = (value: string | undefined): value is string => value !== undefined && idPattern.test(value);

type Env = Readonly<Record<string, string | undefined>>;

const id = (value: string | undefined) => isChatId(value) ? value : undefined;
const claim = (agent: Agent, session: string | undefined, call?: string): SessionClaim =>
  ({ agent, ...id(session) === undefined ? {} : { session: session! }, ...id(call) === undefined ? {} : { call: call! } });

/**
 * Every agent session `env` names, the agents that give a tool call's id first, since the innermost agent is the one
 * whose shell this is. A shell inherits the variables of the agent that started its agent, so several claims are
 * normal; Atomic comes last, and Pi only when Atomic, which also sets `PI_SESSION_ID`, isn't the one that set it.
 */
export function sessionClaims(env: Env): SessionClaim[] {
  const claims: SessionClaim[] = [];
  if (id(env.CODEX_THREAD_ID) ?? id(env.CODEX_SESSION_ID)) claims.push(claim("codex", env.CODEX_THREAD_ID ?? env.CODEX_SESSION_ID, env.CODEX_TOOL_CALL_ID));
  if (id(env.PDD_KIT_OPENCODE_SESSION) ?? id(env.OPENCODE_SESSION_ID)) claims.push(claim("opencode", env.PDD_KIT_OPENCODE_SESSION ?? env.OPENCODE_SESSION_ID, env.PDD_KIT_OPENCODE_CALL));
  if (id(env.COPILOT_AGENT_SESSION_ID)) claims.push(claim("copilot", env.COPILOT_AGENT_SESSION_ID));
  if (id(env.CLAUDE_CODE_SESSION_ID)) claims.push(claim("claude", env.CLAUDE_CODE_SESSION_ID));
  if (id(env.FACTORY_SESSION_ID)) claims.push(claim("droid", env.FACTORY_SESSION_ID));
  if (id(env.KIRO_SESSION_ID)) claims.push(claim("kiro", env.KIRO_SESSION_ID));
  if (env.GEMINI_CLI === "1") claims.push(claim("gemini", undefined));
  if (id(env.AMP_THREAD_ID)) claims.push(claim("amp", env.AMP_THREAD_ID));
  if (id(env.PI_SESSION_ID) && env.PI_SESSION_ID !== env.ATOMIC_SESSION_ID) claims.push(claim("pi", env.PI_SESSION_ID));
  if (id(env.ATOMIC_SESSION_ID)) claims.push(claim("atomic", env.ATOMIC_SESSION_ID));
  return claims;
}

/** Here and now, as a chat place: every session `env` claims, the time `now`, and a new marker. */
export function chatPlaceHere(env: Env, now: Date = new Date(), marker: string = newMarker()): ChatPlace {
  return { marker, at: now.toISOString(), sessions: sessionClaims(env) };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const isClaim = (value: unknown): value is SessionClaim =>
  isObject(value) && typeof value.agent === "string" && isAgent(value.agent)
  && (value.session === undefined || (typeof value.session === "string" && isChatId(value.session)))
  && (value.call === undefined || (typeof value.call === "string" && isChatId(value.call)));

/** Whether `value` is a chat place as pdd-kit writes one. */
export const isChatPlace = (value: unknown): value is ChatPlace =>
  isObject(value) && typeof value.marker === "string" && isMarker(value.marker) && typeof value.at === "string" && !Number.isNaN(Date.parse(value.at))
  && Array.isArray(value.sessions) && value.sessions.every(isClaim);

export const referenceScheme = "pdd-chat:";

/**
 * A place as a reference: `pdd-chat:<marker>?at=<time>`, then `&<agent>=<session>` for each claim in order, with
 * `&<agent>.call=<id>` after a claim that names its tool call. An agent with no session is named with an empty value.
 */
export function chatReference(place: ChatPlace): string {
  const query = new URLSearchParams({ at: place.at });
  for (const { agent, session, call } of place.sessions) {
    query.append(agent, session ?? "");
    if (call !== undefined) query.append(`${agent}.call`, call);
  }
  return `${referenceScheme}${place.marker}?${query.toString()}`;
}

/** The place `reference` names, or undefined when it isn't a reference pdd-kit wrote. */
export function parseChatReference(reference: string): ChatPlace | undefined {
  if (!reference.startsWith(referenceScheme)) return undefined;
  const [marker = "", query = ""] = reference.slice(referenceScheme.length).split("?", 2);
  if (!isMarker(marker)) return undefined;
  const params = new URLSearchParams(query);
  const at = params.get("at");
  if (at === null || Number.isNaN(Date.parse(at))) return undefined;
  const sessions: SessionClaim[] = [];
  for (const [key, value] of params) {
    if (key === "at") continue;
    const [agent = "", part] = key.split(".", 2);
    if (!isAgent(agent)) return undefined;
    if (part === "call") {
      const last = sessions.at(-1);
      if (last?.agent !== agent || !isChatId(value)) return undefined;
      last.call = value;
    } else if (part === undefined && (value === "" || isChatId(value))) sessions.push({ agent, ...value === "" ? {} : { session: value } });
    else return undefined;
  }
  return { marker, at: new Date(at).toISOString(), sessions };
}

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A place's time as people read it, in UTC so every machine prints it alike: `12 Dec 01:34 UTC`. */
export function placeTime(at: string): string {
  const time = new Date(at);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${time.getUTCDate()} ${months[time.getUTCMonth()]} ${two(time.getUTCHours())}:${two(time.getUTCMinutes())} UTC`;
}

/** The reference as a Markdown link that reads well where it goes nowhere, such as on GitHub: `[chat, 12 Dec 01:34 UTC](pdd-chat:…)`. */
export const chatLink = (place: ChatPlace): string => `[chat, ${placeTime(place.at)}](${chatReference(place)})`;

/** One link to the chat in a Markdown text: where it starts (its `[`) and ends (after its `)`), and its reference. */
export interface ChatLinkSpan { start: number; end: number; reference: string }

/** How far before a link's `](` its `[` may be: a link text pdd-kit writes is short. */
const longestLinkText = 64;

/**
 * Every link to the chat in `markdown`, in order, found in one pass: each `](pdd-chat:`, its reference up to the `)`
 * that closes it, and the `[` that opens its text. A reference broken by a space or never closed is no link.
 */
export function chatLinkSpans(markdown: string): ChatLinkSpan[] {
  const spans: ChatLinkSpan[] = [];
  const opener = `](${referenceScheme}`;
  for (let from = 0; ;) {
    const at = markdown.indexOf(opener, from);
    if (at < 0) return spans;
    let end = at + 2;
    while (end < markdown.length && markdown[end] !== ")" && !/\s/.test(markdown[end]!)) end++;
    if (markdown[end] === ")") {
      const text = markdown.lastIndexOf("[", at);
      const start = text >= Math.max(from, at - longestLinkText) ? text : at;
      spans.push({ start, end: end + 1, reference: markdown.slice(at + 2, end) });
    }
    from = end;
  }
}

/** Every place a Markdown text links to, in the order they appear. */
export function chatPlacesIn(markdown: string): ChatPlace[] {
  return chatLinkSpans(markdown).flatMap(span => parseChatReference(span.reference) ?? []);
}
