import { readSourceText } from "../trust-kit/sites.ts";
import type { SourceMarker } from "../types.ts";
import { palSymbol } from "./il.ts";

/**
 * pal-csharp's annotations that make F* take something on trust, by the name each is written with: `[Admit]` (an
 * assumed contract), raw Pulse (`[PulseBody]`, `[IncludePulse]`, `[IncludePulseFile]`, `[PulseType]`,
 * `Pal.InlinePulse`, `Pal.GhostStmt`, `Pal.GhostCall`), a specification binding the translator takes as given
 * (`[SpecBinding]`, `[SpecType]`, `[SpecOp]`, `[SpecCtor]`), the facts `[Plain]`, `[NonNull]` and `[Wrapping]` state about
 * a value, and `Pal.Assume` and `Pal.Unreachable`. palcs warns on only two of them (PALCS0900, PALCS0902).
 */
export const trustMarkers: readonly string[] = [
  "Admit", "PulseBody", "IncludePulse", "IncludePulseFile", "PulseType", "SpecBinding", "SpecType", "SpecOp", "SpecCtor", "Plain", "NonNull", "Wrapping",
  "Assume", "GhostStmt", "InlinePulse", "Unreachable", "GhostCall",
];

/**
 * An awk program over C# files that prints `<file>:<line>: …` and exits 1 for each `[Lemma]` member whose attributes
 * don't include `[Conditional("PAL")]`. pal-csharp's `[Lemma]` doesn't carry it (src/Pal.Annotations/Attributes.cs at
 * b569258c says to add it), and without it a normal build keeps every call to the lemma. Each line is read as C# reads
 * it, with its comments dropped and its string, verbatim, raw and character literals emptied, so none of them hides or
 * fakes an attribute: a block comment, a verbatim string and a raw string run on over lines, a verbatim string ends
 * only at a quote not doubled, and a literal that is exactly `PAL`, a raw or interpolated one too, stays the
 * conditional's argument; a raw one over several lines by its value, its closing line's indentation taken off. An
 * interpolated string's holes are read as code, the literals in them too, and a format after a hole's own colon as
 * text; one that runs past the line, holds a comment or doesn't close fails, since the check can't follow it. A
 * preprocessor line opens no literal or comment: a conditional one (`#if`, `#elif`, `#else`, `#endif`, `#define`,
 * `#undef`) reads as `#` and ends a run of attributes, and any other (`#pragma`, `#region`) reads as a blank line. A
 * conditional one inside a comment or a literal that runs on over lines fails, since the check can't tell that from
 * text in an inactive region. A line ending at a carriage return before its newline is read without it, as C# reads
 * CRLF. The attributes are the run of lines from one that starts with `[` until the member, an attribute's own lines
 * included however many it spans. It reads bytes, so it runs under LC_ALL=C. C# takes any Unicode space, a form feed
 * and a vertical tab as white space, which the program's patterns don't all read as such, so an attribute that holds a
 * byte outside ASCII, or an attribute or the gap before its member that holds a form feed or a vertical tab, once
 * cleaned, fails too, as one that may hide a `[Lemma]`; the member's own text, from its first character that isn't
 * ASCII white space, may hold any. C# also ends a line at U+0085, U+2028, U+2029 and a lone carriage return, where awk
 * doesn't, so a line that holds one fails. An attribute line ends the run when anything follows its attributes, so no
 * white space after the member's first word keeps the run open, and a run of several lines ends on the line that closes
 * it when anything follows its attributes there.
 */
export const lemmaConditionalAwk = [
  "function count(text, pattern,   copy) { copy = text; return gsub(pattern, \"\", copy) }",
  "function attributes(text, depth,   i, n, c) {",
  "  n = length(text); i = 1",
  "  if (depth <= 0 && match(text, /^[[:space:]\\200-\\377]*\\[/)) i = RLENGTH",
  "  for (; i <= n; i++) {",
  "    c = substr(text, i, 1)",
  "    if (c == \"[\") depth++",
  "    else if (c == \"]\") depth--",
  "    else if (depth <= 0 && c !~ /[[:space:]]/) break",
  "  }",
  "  return substr(text, 1, i - 1)",
  "}",
  "function hidden(text) {",
  "  if (text ~ /[\\f\\v\\200-\\377]/) {",
  "    print FILENAME \":\" FNR \": an attribute, or the gap before its member, holds a character outside ASCII, a form feed or a vertical tab, which C# may read as white space and this check does not; write it with spaces\"; bad = 1",
  "  }",
  "}",
  "function literal(text) { return text == \"PAL\" ? \"__PAL__\" : \"\\\"\\\"\" }",
  "function stringEnd(line, i, n,   j, prefix, d, k, quotes, verbatim, c, r, h) {",
  "  j = i; prefix = \"\"",
  "  while (substr(line, j, 1) == \"@\" || substr(line, j, 1) == \"$\") { prefix = prefix substr(line, j, 1); j++ }",
  "  d = gsub(/\\$/, \"$\", prefix)",
  "  k = 0; while (substr(line, j + k, 1) == \"\\\"\") k++",
  "  if (k >= 3 && prefix !~ /@/) {",
  "    quotes = substr(line, j, k); j += k",
  "    while (j <= n) {",
  "      if (substr(line, j, k) == quotes) return j + k",
  "      if (d > 0 && substr(line, j, 1) == \"{\") {",
  "        r = 0; while (substr(line, j + r, 1) == \"{\") r++",
  "        if (r >= d) { h = holeEnd(line, j + r, n, d); if (h <= 0) return -1; j = h } else j += r",
  "        continue",
  "      }",
  "      j++",
  "    }",
  "    return 0",
  "  }",
  "  verbatim = prefix ~ /@/; j++",
  "  while (j <= n) {",
  "    c = substr(line, j, 1)",
  "    if (!verbatim && c == \"\\\\\") { j += 2; continue }",
  "    if (c == \"\\\"\") { if (verbatim && substr(line, j + 1, 1) == \"\\\"\") { j += 2; continue }; return j + 1 }",
  "    if (d > 0 && (c == \"{\" || c == \"}\") && substr(line, j + 1, 1) == c) { j += 2; continue }",
  "    if (d > 0 && c == \"{\") { h = holeEnd(line, j + 1, n, 1); if (h <= 0) return -1; j = h; continue }",
  "    j++",
  "  }",
  "  return verbatim ? 0 : d > 0 ? -1 : n + 1",
  "}",
  "function rawValue(text,   n, parts, i, indent, value) {",
  "  n = split(text, parts, \"\\n\")",
  "  if (n < 2) return text",
  "  indent = parts[n]; value = \"\"",
  "  for (i = 2; i < n; i++) {",
  "    if (substr(parts[i], 1, length(indent)) == indent) parts[i] = substr(parts[i], length(indent) + 1)",
  "    value = value (i > 2 ? \"\\n\" : \"\") parts[i]",
  "  }",
  "  return value",
  "}",
  "function holeEnd(line, i, n, braces,   depth, parens, c, r, e) {",
  "  depth = 0; parens = 0",
  "  while (i <= n) {",
  "    c = substr(line, i, 1)",
  "    if (c == \"(\" || c == \"[\") { parens++; i++; continue }",
  "    if ((c == \")\" || c == \"]\") && parens > 0) { parens--; i++; continue }",
  "    if (c == \":\" && depth == 0 && parens == 0 && substr(line, i + 1, 1) != \":\" && substr(line, i - 1, 1) != \":\") {",
  "      while (i <= n && substr(line, i, 1) != \"}\") i++",
  "      r = 0; while (substr(line, i + r, 1) == \"}\") r++",
  "      if (i > n || r < braces) return -1",
  "      return i + braces",
  "    }",
  "    if (c == \"{\") { depth++; i++; continue }",
  "    if (c == \"}\") {",
  "      if (depth > 0) { depth--; i++; continue }",
  "      r = 0; while (substr(line, i + r, 1) == \"}\") r++",
  "      if (r >= braces) return i + braces",
  "      return -1",
  "    }",
  "    if (substr(line, i, 2) == \"//\") return -1",
  "    if (substr(line, i, 2) == \"/*\") { e = index(substr(line, i + 2), \"*/\"); if (!e) return -1; i += e + 3; continue }",
  "    if (c == \"\\\"\" || ((c == \"@\" || c == \"$\") && substr(line, i) ~ /^[@$]+\"/)) { e = stringEnd(line, i, n); if (e <= 0) return -1; i = e; continue }",
  "    if (c == \"\\047\") {",
  "      e = substr(line, i + 1, 1) == \"\\\\\" ? i + 3 : i + 2",
  "      while (e <= n && substr(line, e, 1) != \"\\047\") e++",
  "      if (e > n) return -1",
  "      i = e + 1; continue",
  "    }",
  "    i++",
  "  }",
  "  return -1",
  "}",
  "function directive(line,   p) {",
  "  p = index(line, \"#\")",
  "  if (p == 0 || substr(line, 1, p - 1) ~ /[!-~]/) return \"\"",
  "  return substr(line, p + 1) ~ /^[^!-~]*(if|elif|else|endif|define|undef)([^A-Za-z0-9_]|$)/ ? \"#\" : \" \"",
  "}",
  "function clean(line,   out, i, j, n, c, k, prefix, e, r, h, d) {",
  "  sub(/\\r$/, \"\", line)",
  "  d = directive(line)",
  "  if (mode == \"\" && d != \"\") return d == \"#\" ? \"#\" : \"\"",
  "  if (mode != \"\" && d == \"#\") {",
  "    print FILENAME \":\" FNR \": a conditional directive inside a comment or a literal that runs on over lines, which this check cannot tell from an inactive region; close the comment or the literal before it\"; bad = 1",
  "  }",
  "  out = \"\"; i = 1; n = length(line)",
  "  while (i <= n) {",
  "    c = substr(line, i, 1)",
  "    if (mode == \"block\") { if (substr(line, i, 2) == \"*/\") { mode = \"\"; out = out \" \"; i += 2 } else i++; continue }",
  "    if (mode == \"verbatim\") {",
  "      if (dollars > 0 && (c == \"{\" || c == \"}\") && substr(line, i + 1, 1) == c) { text = text c c; i += 2; continue }",
  "      if (dollars > 0 && c == \"{\") { h = holeEnd(line, i + 1, n, 1); if (h <= 0) { print FILENAME \":\" FNR \": an interpolated string with a hole this check cannot follow (it runs past the line, holds a comment or does not close), which this check does not read; move the expression out of the string\"; bad = 1; i = n + 1 } else { text = text substr(line, i, h - i); i = h }; continue }",
  "      if (c == \"\\\"\" && substr(line, i + 1, 1) == \"\\\"\") { text = text c; i += 2 }",
  "      else if (c == \"\\\"\") { out = out literal(text); mode = \"\"; i++ }",
  "      else { text = text c; i++ }",
  "      continue",
  "    }",
  "    if (mode == \"raw\") {",
  "      if (substr(line, i, length(raw)) == raw) { out = out literal(rawValue(text)); mode = \"\"; i += length(raw); continue }",
  "      if (dollars > 0 && c == \"{\") {",
  "        r = 0; while (substr(line, i + r, 1) == \"{\") r++",
  "        if (r >= dollars) { h = holeEnd(line, i + r, n, dollars); if (h <= 0) { print FILENAME \":\" FNR \": an interpolated string with a hole this check cannot follow (it runs past the line, holds a comment or does not close), which this check does not read; move the expression out of the string\"; bad = 1; i = n + 1 } else { text = text substr(line, i, h - i); i = h } } else { text = text substr(line, i, r); i += r }",
  "        continue",
  "      }",
  "      text = text c; i++; continue",
  "    }",
  "    if (substr(line, i, 2) == \"//\") break",
  "    if (substr(line, i, 2) == \"/*\") { mode = \"block\"; i += 2; continue }",
  "    j = i; prefix = \"\"",
  "    while (substr(line, j, 1) == \"@\" || substr(line, j, 1) == \"$\") { prefix = prefix substr(line, j, 1); j++ }",
  "    if (substr(line, j, 1) == \"\\\"\") {",
  "      k = 0; while (substr(line, j + k, 1) == \"\\\"\") k++",
  "      dollars = gsub(/\\$/, \"$\", prefix)",
  "      e = stringEnd(line, i, n)",
  "      if (e < 0) { print FILENAME \":\" FNR \": an interpolated string with a hole this check cannot follow (it runs past the line, holds a comment or does not close), which this check does not read; move the expression out of the string\"; bad = 1; out = out \"\\\"\\\"\"; i = n + 1; continue }",
  "      if (e > 0) {",
  "        if (k >= 3 && prefix !~ /@/) out = out literal(substr(line, j + k, e - k - j - k))",
  "        else out = out literal(substr(line, j + 1, e - j - 2))",
  "        i = e; continue",
  "      }",
  "      if (k >= 3 && prefix !~ /@/) { raw = substr(line, j, k); text = \"\"; mode = \"raw\"; i = j + k; continue }",
  "      text = \"\"; mode = \"verbatim\"; i = j + 1; continue",
  "    }",
  "    if (c == \"\\047\") {",
  "      j = substr(line, i + 1, 1) == \"\\\\\" ? i + 3 : i + 2",
  "      while (j <= n && substr(line, j, 1) != \"\\047\") j++",
  "      if (j <= n) { out = out \"\\047 \\047\"; i = j + 1; continue }",
  "    }",
  "    out = out c; i++",
  "  }",
  "  if (mode == \"verbatim\" || mode == \"raw\") text = text \"\\n\"",
  "  return out",
  "}",
  "FNR == 1 { block = \"\"; start = 0; open = 0; mode = \"\"; checked = 0 }",
  "{",
  "  if ($0 ~ /\\r./ || $0 ~ /\\302\\205|\\342\\200\\250|\\342\\200\\251/) {",
  "    print FILENAME \":\" FNR \": a line holds a character C# reads as a line break (a carriage return inside the line, U+0085, U+2028 or U+2029), which this check does not; break the line with a newline\"; bad = 1",
  "  }",
  "  line = clean($0)",
  "  closed = 0",
  "}",
  "open > 0 {",
  "  depth = open; hidden(attributes(line, open)); checked = FNR",
  "  block = block \" \" line",
  "  open += count(line, \"\\\\[\") - count(line, \"\\\\]\")",
  "  if (open > 0 || length(attributes(line, depth)) == length(line)) next",
  "  closed = 1",
  "}",
  "!closed && line ~ /^[[:space:]]*$/ { next }",
  "!closed && line ~ /^[[:space:]\\200-\\377]*\\[/ {",
  "  hidden(attributes(line, 0)); checked = FNR",
  "  if (block == \"\") start = FNR",
  "  block = block \" \" line",
  "  open = count(line, \"\\\\[\") - count(line, \"\\\\]\")",
  "  if (open > 0 || length(attributes(line, 0)) == length(line)) next",
  "}",
  "{",
  "  if (block != \"\" && checked != FNR) hidden(attributes(line, 0))",
  "  if (block ~ /[[,][[:space:]]*(PalLang\\.)?Lemma(Attribute)?[[:space:]]*[],(]/ && block !~ /Conditional(Attribute)?[[:space:]]*\\([[:space:]]*__PAL__[[:space:]]*\\)/) {",
  "    print FILENAME \":\" start \": a [Lemma] without [Conditional(\\\"PAL\\\")], so a normal build keeps every call to it\"; bad = 1",
  "  }",
  "  block = \"\"",
  "}",
  "END { exit bad }",
].join("\n");

/**
 * The lines of C# a reader should look at, with the reason: a trust marker, a mention of the PAL symbol or a conditional
 * on a symbol (what palcs translates may not be what a Release build compiles), a name spelled with a Unicode escape, and a
 * hidden character. A plain scan with comments removed, for an agent to read; a hit isn't a verdict.
 */
export function csharpMarkers(source: string): SourceMarker[] {
  const found: SourceMarker[] = [];
  // The lines and comments as the trust gate reads them: \r\n, a lone \r and \n each end a line, and verbatim,
  // interpolated and raw strings are read as C# reads them, so a literal never hides a marker.
  const { lines: original, uncommented: stripped } = readSourceText("", source, "csharp");
  for (const [index, line] of stripped.entries()) {
    const note = (marker: string) => found.push({ line: index + 1, marker, text: (original[index] ?? "").trim().slice(0, 160) });
    for (const word of new Set(line.match(/@?[A-Za-z_\\][\w\\]*/g) ?? [])) {
      const plain = word.startsWith("@") ? word.slice(1) : word;
      const marker = plain.endsWith("Attribute") ? plain.slice(0, -"Attribute".length) : plain;
      if (plain.includes("\\")) note(`${plain}: a name spelled with a Unicode escape`);
      else if (trustMarkers.includes(marker)) note(`${marker} (F* takes what it states on trust)`);
      else if (plain === palSymbol) note(`the ${palSymbol} symbol: annotations compiled into what ships, or code hidden from palcs`);
    }
    if (/^\s*#\s*(?:if|elif|define|undef)\b/.test(line)) note("a preprocessor conditional or definition: the branch palcs translates may not be the one a build compiles");
    if (/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/.test(original[index] ?? "")) note("hidden or non-ASCII whitespace character");
  }
  return found;
}
