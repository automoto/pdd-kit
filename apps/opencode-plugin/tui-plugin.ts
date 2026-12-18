import { coreReaders, findChatPlace, panelChecklist, planDecisions, previewFound, previewOf, previewSpans, progressDisplay, progressRoot, progressViewAt, readerContext, updateNotice, type Decision, type Openable, type Preview, type ProgressView } from "@githubnext/pdd-kit-core";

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
  /** The command layer OpenCode 1.19.6's own /diff registers through: a palette command's slashName is its slash command. */
  keymap?: { registerLayer(layer: { commands: PaletteCommand[] }): () => void };
  ui?: {
    dialog: { replace(render: () => unknown, onClose?: () => void): void };
    DialogSelect(props: { title: string; options: { title: string; value: string; description?: string; category?: string }[]; onSelect?(option: { value: string }): void; skipFilter?: boolean }): unknown;
    DialogAlert(props: { title: string; message: string; onConfirm?(): void }): unknown;
    toast?(input: { variant?: "info"; message: string }): void;
  };
}

/** A command in OpenCode 1's command palette, as packages/tui/src/keymap.tsx reads one at v1.19.6. */
interface PaletteCommand { name: string; title: string; namespace: "palette"; slashName: string; category?: string; run(): void }

/** How wide the preview's text is in OpenCode's dialog: its medium size, less its padding. */
const dialogColumns = 56;

/** A row of the status dialog's list: what it opens, its title, and the words beside it. */
interface StatusOption { open: Openable; title: string; description: string; category: string }

/** The status dialog's rows: each step that was recorded and each answered question, under its stage. */
function statusOptions(view: ProgressView | undefined, decisions: readonly Decision[]): StatusOption[] {
  if (view === undefined) return [];
  const rows = panelChecklist({ groups: view.groups, decisions });
  let category = "";
  return rows.flatMap(row => {
    if (row.kind === "stage") category = row.left.map(span => span.text).join("").replace(/^\S+ /, "");
    if (row.open === undefined) return [];
    const title = row.left.map(span => span.text).join("").trim();
    const right = [...row.right ?? [], ...row.link === undefined ? [] : [{ text: row.right === undefined ? row.link.text : ` · ${row.link.text}` }]];
    return [{ open: row.open, title, description: right.map(span => span.text).join(""), category }];
  });
}

/** What the status dialog lists for the project at `root`: its heading and rows, and the words shown when it has no rows. */
async function statusList(root: string): Promise<{ heading: string; options: StatusOption[]; empty: string }> {
  const view = await progressViewAt(root).catch(() => undefined);
  const decisions = view?.plan === undefined ? [] : await planDecisions(root, view.plan).catch(() => []);
  return {
    heading: `PDD Kit${view?.title === undefined ? "" : ` · ${view.title}`}${view?.now === undefined ? "" : ` · ${view.now}`}`,
    options: statusOptions(view, decisions),
    empty: view === undefined ? "No verification in progress in this project." : view.line,
  };
}

/** A preview as plain lines `columns` wide for OpenCode's dialog, under the dialog's own title. */
const previewText = (preview: Preview, columns = dialogColumns) => previewSpans(preview, columns, {}, { omitTitle: true }).map(spans => spans.map(span => span.text).join("")).join("\n");

/**
 * Registers /pdd-status in OpenCode 1: a dialog that lists each recorded step and each answered question of the project
 * `directory` is in. Selecting one shows its card, and then the chat around it once pdd-kit has read it; confirming
 * goes back to the list. Without OpenCode's command layer or dialogs, it registers nothing.
 */
export function registerStatusDialog(api: OpenCode1TuiApi): (() => void) | undefined {
  const { keymap, ui } = api;
  if (keymap === undefined || ui === undefined) return undefined;
  const root = progressRoot(api.state.path.directory).catch(() => api.state.path.directory);
  let disposed = false;
  let active: AbortController | undefined;
  // OpenCode 1.19.6 closes the outgoing dialog on replace, and clears an alert after onConfirm.
  // Each close must abort only its own work, not the successor already opening.
  const beginDialog = () => {
    active?.abort();
    active = new AbortController();
    return active;
  };
  const showPreview = (preview: Preview) => {
    const card = beginDialog();
    ui.dialog.replace(() => ui.DialogAlert({
      title: preview.title,
      message: previewText(preview),
      onConfirm: () => { if (!card.signal.aborted) void open(); },
    }), () => card.abort());
    return card.signal;
  };
  const open = async (): Promise<void> => {
    if (disposed) return;
    const list = beginDialog();
    const at = await root;
    const { heading, options, empty } = await statusList(at);
    if (list.signal.aborted) return;
    if (options.length === 0) {
      ui.dialog.replace(() => ui.DialogAlert({ title: "PDD Kit", message: empty }), () => list.abort());
      return;
    }
    ui.dialog.replace(() => ui.DialogSelect({
      title: heading,
      skipFilter: true,
      options: options.map(option => ({ title: option.title, value: option.open.key, description: option.description, category: option.category })),
      onSelect: chosen => {
        if (list.signal.aborted) return;
        const target = options.find(option => option.open.key === chosen.value)?.open;
        if (target === undefined) return;
        const preview = previewOf(target);
        const signal = showPreview(preview);
        if (preview.chat.state !== "loading") return;
        void findChatPlace(preview.place, readerContext(at, signal)).then(found => {
          if (!signal.aborted) showPreview(previewFound(preview, found, coreReaders));
        }, () => undefined);
      },
    }), () => list.abort());
  };
  const unregister = keymap.registerLayer({ commands: [{ name: "pdd-kit.status", title: "PDD Kit: where verification stands", namespace: "palette", slashName: "pdd-status", category: "PDD Kit", run: () => void open() }] });
  return () => {
    disposed = true;
    active?.abort();
    unregister();
  };
}

/**
 * The part of OpenCode 2's TUI plugin context this plugin uses, as `@opencode/plugin` 2.5.1 declares it in
 * `src/tui/context.ts`. The package isn't a dependency, as in server.ts.
 */
interface OpenCode2TuiContext {
  location: { directory: string } | undefined;
  renderer: Terminal;
  theme: { text: { muted: unknown; feedback: { warning: { base: unknown }; error: { base: unknown } } } };
  /** A layer's commands: one with a `slash` name is a slash command, and `palette` lists it in the command palette too. */
  keymap: { layer(factory: () => { mode: "global"; commands: { id: string; title: string; group: string; palette: true; slash: { name: string }; run(): void }[] }): void };
  ui: {
    slot(claim: { append: "prompt.footer.status"; render: (input: { sessionID?: string }) => unknown }): () => void;
    slot(claim: { append: "home.footer.status"; render: () => unknown }): () => void;
    /**
     * OpenCode 2's dialogs. Each replaces the one shown, at the medium size, and its promise settles once: with the
     * choice, or undefined when the dialog closes any other way (Esc, or another dialog replacing it).
     */
    dialog: {
      set(options: { size: "large" }): void;
      alert(options: { title: string; message: string }): Promise<void>;
      confirm(options: { title: string; message: string; label: { confirm: string; cancel: string } }): Promise<boolean | undefined>;
      select<Value>(options: { title: string; options: { title: string; value: Value; footer: string; category: string }[] }): Promise<Value | undefined>;
    };
    /** A short message in a corner, as OpenCode 2's plugin docs show it. */
    toast?: { show(options: { variant?: "info"; message: string }): void };
  };
}

/** OpenCode 2's large dialog is 88 columns, but never wider than the terminal less 2, and has 3 columns of padding each side. */
const largeDialogColumns = (terminal: Terminal) => Math.min(88, terminal.width - 2) - 6;

/**
 * Registers /pdd-status in OpenCode 2, also in its command palette: the same list as OpenCode 1's, in OpenCode 2's
 * large dialogs. A card's Back returns to the list, and its Close or Esc closes it. The returned function stops any
 * work still under way, such as a chat being read.
 */
export function registerStatusCommand(ctx: OpenCode2TuiContext): () => void {
  const { dialog } = ctx.ui;
  const directory = ctx.location?.directory ?? process.cwd();
  const root = progressRoot(directory).catch(() => directory);
  let disposed = false;
  let active: AbortController | undefined;
  const beginDialog = () => {
    active?.abort();
    active = new AbortController();
    return active;
  };
  const large = <T>(shown: Promise<T>) => {
    dialog.set({ size: "large" });
    return shown;
  };
  const showPreview = async (preview: Preview, at: string): Promise<void> => {
    const card = beginDialog();
    if (preview.chat.state === "loading") {
      void findChatPlace(preview.place, readerContext(at, card.signal)).then(found => {
        if (!card.signal.aborted) void showPreview(previewFound(preview, found, coreReaders), at);
      }, () => undefined);
    }
    const back = await large(dialog.confirm({ title: preview.title, message: previewText(preview, largeDialogColumns(ctx.renderer)), label: { confirm: "back", cancel: "close" } }));
    if (card.signal.aborted) return;
    card.abort();
    if (back === true) await open();
  };
  const open = async (): Promise<void> => {
    if (disposed) return;
    const list = beginDialog();
    const at = await root;
    const { heading, options, empty } = await statusList(at);
    if (list.signal.aborted) return;
    if (options.length === 0) return dialog.alert({ title: "PDD Kit", message: empty });
    const key = await large(dialog.select({
      title: heading,
      options: options.map(option => ({ title: option.title, value: option.open.key, footer: option.description, category: option.category })),
    }));
    const target = options.find(option => option.open.key === key)?.open;
    if (list.signal.aborted || target === undefined) return;
    await showPreview(previewOf(target), at);
  };
  ctx.keymap.layer(() => ({
    mode: "global",
    commands: [{ id: "pdd-kit.status", title: "PDD Kit: where verification stands", group: "PDD Kit", palette: true, slash: { name: "pdd-status" }, run: () => void open() }],
  }));
  return () => {
    disposed = true;
    active?.abort();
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
  const display = progressDisplay(terminal);
  const shown = new Map<Place, string>();
  void display.start(directory, render => {
    for (const place of places) {
      const room = place.room(terminal.width);
      const view = room < leastRoom ? undefined : render?.(room, { paint: (_tone, text) => `${phraseStart}${text}${phraseEnd}` });
      const line = view === undefined ? undefined : shownLine(view);
      const key = JSON.stringify(line ?? null);
      if (shown.get(place) === key) continue;
      shown.set(place, key);
      place.view.show(line);
    }
  });
  return display.stop;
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
      const unregister = registerStatusDialog(api);
      if (unregister !== undefined) api.lifecycle.onDispose(unregister);
      // Asked only where it can be shown: a notice given out is shown nowhere else that day.
      const ui = api.ui;
      const notice = ui?.toast && updateNotice({ inProcess: true });
      if (notice) ui?.toast?.({ variant: "info", message: notice });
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
      const unregister = registerStatusCommand(ctx);
      const toast = ctx.ui.toast;
      const notice = toast && updateNotice({ inProcess: true });
      if (notice) toast.show({ variant: "info", message: notice });
      return () => {
        for (const dispose of claims) dispose();
        stop();
        unregister();
      };
    },
  };
}
