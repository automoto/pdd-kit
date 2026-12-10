import { escapeNames } from "../fstar-kit/index.ts";
import { readSourceText } from "../trust-kit/sites.ts";
import type { SourceMarker } from "../types.ts";

/** The pal.h macros that carry raw Pulse or an admit into the generated code. */
const rawPulse = ["_pal_admit", "_inline_pulse", "_include_pulse", "_let"];
/** The pal.h macros a project must not redefine, since the annotations expand through them. */
const palMacros = ["_requires", "_ensures", "_invariant", "_ghost_stmt", "_pal_admit", "_assert", "_spec", "_lemma", "_old", "_live", "_inline_pulse", "_include_pulse", "_let"];

/**
 * The lines of C a reader should look at, with the reason: raw Pulse, an escape name, a compiler- or PAL-dependent
 * conditional, a redefinition of a pal.h macro, a weak or aliased symbol, inline assembly, a `main` with a precondition, and a hidden character. A plain scan with
 * comments removed, for an agent to read; the annotations expand through the preprocessor, so a hit isn't a verdict.
 */
export function cMarkers(source: string): SourceMarker[] {
  const found: SourceMarker[] = [];
  // The lines and comments as the trust gate reads them: \r\n, a lone \r and \n each end a line, and text is a comment
  // only where every C dialect gcc and clang lex reads one, so a literal never hides a marker.
  const { lines: original, uncommented: stripped } = readSourceText("", source, "c");
  for (const [index, line] of stripped.entries()) {
    const note = (marker: string) => found.push({ line: index + 1, marker, text: (original[index] ?? "").trim().slice(0, 160) });
    for (const word of new Set(line.match(/[A-Za-z_][\w]*/g) ?? [])) {
      if (rawPulse.includes(word)) note(`${word} (raw Pulse or an admitted contract)`);
      else if (escapeNames.includes(word)) note(`${word} (an escape hatch's name)`);
    }
    if (/^\s*#\s*(?:if|ifdef|ifndef|elif)\b.*\b(?:__clang__|__GNUC__|__has_\w+|C2PULSE|PAL)\b/.test(line)) note("a conditional on the compiler or on PAL: what PAL (clang) sees may differ from what gcc builds");
    if (new RegExp(`^\\s*#\\s*(?:define|undef)\\s+(?:${palMacros.join("|")})\\b`).test(line)) note("a pal.h macro redefined");
    if (/^\s*#\s*define\s+C2PULSE\b/.test(line) || line.includes("-DC2PULSE")) note("C2PULSE defined in the source");
    if (/__attribute__\s*\(\(\s*(?:weak|alias)\b|#\s*pragma\s+weak\b/.test(line)) note("a weak or aliased symbol: the linker may pick another definition than the one verified");
    if (/\b(?:asm|__asm__|__asm)\b/.test(line)) note("inline assembly, which PAL can't annotate");
    if (/\bmain\s*\([^)]*\)\s*_requires\s*\(/.test(line)) note("main's precondition, which nothing establishes before main runs");
    if (/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/.test(original[index] ?? "")) note("hidden or non-ASCII whitespace character");
  }
  return found;
}
