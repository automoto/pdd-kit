/**
 * The parts of OpenTUI's Solid renderer and of Solid that tui.tsx uses, as `@opentui/solid` 0.4.5 and 0.9.13 and
 * `solid-js` 1.9 declare them. Neither package is a dependency: OpenCode's TUI provides both at run time, and maps
 * tui.tsx's imports of them to its own copies.
 */
declare module "@opentui/solid/jsx-runtime" {
  export namespace JSX {
    type Element = unknown;
    interface ElementChildrenAttribute {
      children: {};
    }
    interface IntrinsicElements {
      /** One line of text: `fg` is its colour, `wrapMode: "none"` keeps it on one row, and `truncate` cuts it with an ellipsis. */
      text: { fg?: unknown; wrapMode?: "none" | "char" | "word"; truncate?: boolean; children?: unknown };
      /** A run of text inside a `text`, with its own colour, and bold if `bold`. */
      span: { style?: { fg?: unknown; bold?: boolean }; children?: unknown };
      /** A layout box: its width, its widest, and the space inside it before its left edge and above it. */
      box: { width?: number | `${number}%`; maxWidth?: number; paddingLeft?: number; paddingTop?: number; children?: unknown };
    }
  }
}

declare module "solid-js" {
  export type Accessor<T> = () => T;
  export type Setter<T> = (value: T) => T;
  export function createSignal<T>(): [Accessor<T | undefined>, Setter<T | undefined>];
  /** Renders `children` with `when`'s value while it is truthy, and nothing otherwise. */
  export function Show<T>(props: { when: T | undefined | null | false | ""; children: (item: Accessor<NonNullable<T>>) => unknown }): unknown;
}
