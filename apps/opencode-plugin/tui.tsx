/** @jsxImportSource @opentui/solid */
import { createSignal, Show, type Accessor } from "solid-js";

import { pddKitTui, type ShownLine } from "./tui-plugin.ts";

/**
 * PDD Kit in OpenCode's TUI: the project's verification progress beside the prompt. OpenCode 1.19.6 and OpenCode 2 load
 * this file through the package's `exports["./tui"]`, and each calls its own entry of the one default export.
 */
export default pddKitTui(colours => {
  const [line, setLine] = createSignal<ShownLine>();
  const toneColour = (tone: ShownLine["tone"]) => tone === undefined ? colours().muted : colours()[tone];
  const text = (shown: Accessor<ShownLine>) => (
    <text fg={colours().muted} wrapMode="none" truncate>
      {shown().before}
      <span style={{ fg: toneColour(shown().tone), bold: shown().tone === "attention" }}>{shown().phrase}</span>
      {shown().after}
    </text>
  );
  return {
    show: shown => void setLine(shown),
    draw: () => <Show when={line()}>{text}</Show>,
    drawRow: () => <Show when={line()}>{shown => <box width="100%" maxWidth={75} paddingLeft={3} paddingTop={1}>{text(shown)}</box>}</Show>,
  };
});
