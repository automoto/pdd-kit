import { progressRoot, progressViewAt, watchProgress, type ProgressView } from "@githubnext/pdd-kit-core";

/** The terminal OpenCode draws in, as its renderer reports it: how many columns it has, and when that changes. */
interface Terminal {
  readonly width: number;
  on(event: "resize", listener: () => void): unknown;
  off(event: "resize", listener: () => void): unknown;
}

/**
 * The part of OpenCode 1's TUI plugin API this plugin uses, as `@opencode-ai/plugin` 1.19.6 declares it in
 * `dist/tui.d.ts`. Its own types pull in OpenTUI, which the host provides at run time, so this file doesn't import them.
 * A colour is an OpenTUI RGBA from the theme, passed through to the text as it is.
 */
interface OpenCode1TuiApi {
  state: { path: { directory: string } };
  theme: { current: { textMuted: unknown; warning: unknown; error: unknown } };
  renderer: Terminal;
  slots: { register(plugin: { slots: { session_prompt_right(): unknown; home_bottom(): unknown } }): string };
  lifecycle: { onDispose(dispose: () => void): () => void };
}

/**
 * The part of OpenCode 2's TUI plugin context this plugin uses, as `@opencode/plugin` 2.5.1 declares it in
 * `src/tui/context.ts`. The package isn't a dependency, as in server.ts.
 */
interface OpenCode2TuiContext {
  location: { directory: string } | undefined;
  renderer: Terminal;
  theme: { text: { muted: unknown; feedback: { warning: { base: unknown }; error: { base: unknown } } } };
  ui: {
    slot(claim: { append: "prompt.footer.status"; render: (input: { sessionID?: string }) => unknown }): () => void;
    slot(claim: { append: "home.footer.status"; render: () => unknown }): () => void;
  };
}

/** The theme's colours the line is drawn in: muted text, and the warning and error colours of what needs the person. */
export interface LineColours {
  muted: unknown;
  attention: unknown;
  stopped: unknown;
}

/**
 * The line as drawn: `phrase` is what needs the person, drawn in its `tone`'s colour, between the muted `before` and
 * `after`. A line that fits whole colours only the phrase; a line cut to fit has its tone over all of it.
 */
export interface ShownLine {
  before: string;
  phrase: string;
  after: string;
  tone?: "attention" | "stopped";
}

/** The progress line on screen: `show` sets the line, and undefined hides it; `draw` renders it beside OpenCode's words, `drawRow` as a row of its own. */
export interface LineView {
  show(line: ShownLine | undefined): void;
  draw(): unknown;
  drawRow(): unknown;
}

const sessionContent = (columns: number) => columns - (columns > 120 ? 42 : 0) - 4;

/**
 * How many columns the line may take in each place it is drawn, for a terminal `columns` wide. Each leaves OpenCode's
 * own words whole, as measured on 1.19.6 and 2.5.1 with an agent and model label as long as "Build · Claude Sonnet 4.5
 * Anthropic". A session's content is the terminal less 4 columns, and less a 42-column sidebar past 120 columns.
 */
export const lineRoom = {
  /** OpenCode 1, under a session's prompt, right of the agent and model, which take about 41 columns. */
  session1: (columns: number) => Math.min(72, sessionContent(columns) - 41),
  /** OpenCode 1, a row of its own under the home prompt: at most 75 columns, less the 3 before the prompt's text. */
  home1: (columns: number) => Math.min(75, columns - 4) - 3,
  /** OpenCode 2, under a session's prompt, beside "esc interrupt" and the key hints, which take about 61 columns. */
  session2: (columns: number) => Math.min(72, sessionContent(columns) - 61),
  /** OpenCode 2, the home screen's footer, beside the MCP servers and the version. */
  home2: (columns: number) => columns - 30,
};

/** Less room than this would show little more than the plan's name, so the line shows nothing instead. */
const leastRoom = 20;

const phraseStart = "\u0001";
const phraseEnd = "\u0002";

/** The view's line as drawn, with the phrase core paints, which it does only on a line that fits whole. */
function shownLine(view: ProgressView): ShownLine {
  const tone = view.nowTone === "attention" || view.nowTone === "stopped" ? view.nowTone : undefined;
  const [before = "", rest] = view.line.split(phraseStart);
  if (rest !== undefined) {
    const [phrase = "", after = ""] = rest.split(phraseEnd);
    return { before, phrase, after, ...tone === undefined ? {} : { tone } };
  }
  return tone === undefined ? { before: view.line, phrase: "", after: "" } : { before: "", phrase: view.line, after: "", tone };
}

/** One place the line is drawn: the room it has there, and its view. */
interface Place {
  room(columns: number): number;
  view: LineView;
}

/**
 * Keeps each place's view in step with the progress line of the project `directory` is in, fitted to the room it has
 * there and fitted again when the terminal is resized, until the returned function is called.
 */
function followProgress(directory: string, terminal: Terminal, places: readonly Place[]): () => void {
  const root = progressRoot(directory).catch(() => directory);
  const shown = new Map<Place, string>();
  let stopped = false;
  let generation = 0;
  let unwatch = () => {};
  const draw = async () => {
    const mine = ++generation;
    const at = await root;
    const lines = await Promise.all(places.map(async place => {
      const room = place.room(terminal.width);
      if (room < leastRoom) return undefined;
      const view = await progressViewAt(at, room, { paint: (_tone, text) => `${phraseStart}${text}${phraseEnd}` }).catch(() => undefined);
      return view === undefined ? undefined : shownLine(view);
    }));
    if (stopped || mine !== generation) return;
    places.forEach((place, index) => {
      const line = lines[index];
      const key = JSON.stringify(line ?? null);
      if (shown.get(place) === key) return;
      shown.set(place, key);
      place.view.show(line);
    });
  };
  const redraw = () => void draw();
  void root.then(at => {
    if (!stopped) unwatch = watchProgress(at, redraw);
  });
  terminal.on("resize", redraw);
  redraw();
  return () => {
    stopped = true;
    unwatch();
    terminal.off("resize", redraw);
    for (const place of places) place.view.show(undefined);
  };
}

/**
 * PDD Kit's TUI plugin for OpenCode 1.19.6 (`tui`) and OpenCode 2 (`setup`): the project's verification progress as one
 * line in the theme's muted text colour, with what needs the person in the theme's warning colour, in bold, and a
 * stopped run in its error colour. OpenCode 1 shows it under a session's prompt, right of the agent and model, and in a
 * row under the home prompt. OpenCode 2 shows it under a session's prompt, and in the home screen's footer. It follows
 * the project's progress record, and shows nothing while the project has none. `lineView` makes a view of the line,
 * given the colours to draw it in.
 */
export function pddKitTui(lineView: (colours: () => LineColours) => LineView) {
  return {
    id: "pdd-kit",
    tui: async (api: OpenCode1TuiApi): Promise<void> => {
      const colours = () => ({ muted: api.theme.current.textMuted, attention: api.theme.current.warning, stopped: api.theme.current.error });
      const session = lineView(colours);
      const home = lineView(colours);
      api.lifecycle.onDispose(followProgress(api.state.path.directory, api.renderer, [{ room: lineRoom.session1, view: session }, { room: lineRoom.home1, view: home }]));
      api.slots.register({ slots: { session_prompt_right: session.draw, home_bottom: home.drawRow } });
    },
    setup: (ctx: OpenCode2TuiContext): (() => void) => {
      const colours = () => ({ muted: ctx.theme.text.muted, attention: ctx.theme.text.feedback.warning.base, stopped: ctx.theme.text.feedback.error.base });
      const session = lineView(colours);
      const home = lineView(colours);
      const stop = followProgress(ctx.location?.directory ?? process.cwd(), ctx.renderer, [{ room: lineRoom.session2, view: session }, { room: lineRoom.home2, view: home }]);
      const claims = [
        ctx.ui.slot({ append: "prompt.footer.status", render: input => () => input.sessionID === undefined ? undefined : session.draw() }),
        ctx.ui.slot({ append: "home.footer.status", render: home.draw }),
      ];
      return () => {
        for (const dispose of claims) dispose();
        stop();
      };
    },
  };
}
