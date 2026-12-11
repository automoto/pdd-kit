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
 * only at a quote not doubled, and a literal whose value is `PAL`, a raw or interpolated one too, stays the
 * conditional's argument, which counts only as an attribute named `Conditional` or `ConditionalAttribute`, unqualified
 * or qualified by `System.Diagnostics.` (a `Conditional` qualified by anything else, a `using` alias too, fails, since
 * the check doesn't follow the name); a raw one over several lines by its value, its closing line's indentation taken
 * off. An interpolated string's holes are read as code, the literals in them too, and a format after a hole's own colon
 * as text; one that runs past the line, holds a comment or doesn't close fails, since the check can't follow it. A
 * preprocessor line opens no literal or comment: a conditional one (`#if`, `#elif`, `#else`, `#endif`, `#define`,
 * `#undef`) reads as `#` and ends a run of attributes, and any other (`#pragma`, `#region`) reads as a blank line. A
 * conditional one inside a comment or a literal that runs on over lines fails, since the check can't tell that from
 * text in an inactive region. A line ending at a carriage return before its newline is read without it, as C# reads
 * CRLF. The attributes are the run of lines from one that starts with `[` until the member, an attribute's own lines
 * included however many it spans, and an attribute after a gap of characters outside ASCII read as one of them, one
 * whose `[` ends the line too; only the attributes count, so neither the member's brackets nor its text open the run or
 * name the conditional. It reads bytes, so it runs under LC_ALL=C. C# takes any Unicode space, a form feed and a
 * vertical tab as white space, which the program's patterns don't all read as such, so an attribute that holds a byte
 * outside ASCII, or an attribute or the gap before its member that holds a form feed or a vertical tab, once cleaned,
 * fails too, as one that may hide a `[Lemma]`; the member's own text, from its first character that isn't ASCII white
 * space, may hold any. C# also ends a line at U+0085, U+2028, U+2029 and a lone carriage return, where awk doesn't, so
 * a line that holds one fails. An attribute line ends the run when anything follows its attributes, so no white space
 * after the member's first word keeps the run open. So does an attribute that spells a name with a Unicode escape, and
 * an attribute after code on its line (a `[` after `{`, `}` or `;`, then a name or a target, unless `=` follows its
 * `]`, as after an initializer's `[k]` or a list pattern), which the run doesn't read. A conditional directive inside
 * an open bracket, an attribute's or code's, fails, since the check reads both branches as one, and so does a bracket
 * still open at the end of the file. A run of several lines ends on the line that closes it when anything follows its
 * attributes there, and `Lemma` is read after a target (`method:`) and any qualifiers (`global::PalLang.`, `P.`), so an
 * unrelated attribute named `Lemma` needs `[Conditional("PAL")]` too. A `[Lemma]` anywhere else on a line where an
 * attribute can stand, such as on a lambda, fails too (a `[` after a name other than a keyword such as `return`, after
 * `!`, a literal or an index's `]` opens an index, such as `xs[Lemma]`, not an attribute), its brackets followed over
 * lines from wherever they open, a member's line included, with a line inside them that starts with `[` read as part of
 * them and not as an attribute, its name read as C# compares names: a Unicode escape of an ASCII character read as that
 * character, and any other character outside ASCII dropped. A `using` alias, `using unsafe` too, read over lines up to
 * its `;` (`using var = …` too, an alias named `var`), each directive on a line in turn, fails when its target is a
 * type named `Lemma` or `LemmaAttribute` (not one that only names it as a type argument), since the check reads names
 * as written and doesn't follow an alias, and when it holds a character outside ASCII, a form feed, a vertical tab or a
 * Unicode escape. An alias of the PalLang namespace needs no refusal: `[P.Lemma]` reads as a qualified name.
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
  "    else if (depth <= 0 && c !~ /[[:space:]]/ && substr(text, i) !~ /^[[:space:]\\200-\\377]*\\[[[:space:]\\200-\\377]*([A-Za-z_@\\\\\\200-\\377]|$)/) break",
  "  }",
  "  return substr(text, 1, i - 1)",
  "}",
  "function midline(text,   m, p, i, n, depth, c) {",
  "  while (match(text, /[{};][[:space:]\\200-\\377]*\\[[[:space:]\\200-\\377]*[A-Za-z_@\\\\\\200-\\377]/)) {",
  "    m = substr(text, RSTART, RLENGTH); p = RSTART + index(m, \"[\") - 1; n = length(text); depth = 0",
  "    for (i = p; i <= n; i++) {",
  "      c = substr(text, i, 1)",
  "      if (c == \"[\") depth++",
  "      else if (c == \"]\") { depth--; if (depth == 0) break }",
  "    }",
  "    if (i > n || substr(text, i + 1) !~ /^[[:space:]]*=/) return 1",
  "    text = substr(text, i + 1)",
  "  }",
  "  return 0",
  "}",
  "function named(text,   out, h, v, j) {",
  "  out = \"\"",
  "  while (match(text, /\\\\(u[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]|U[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f])/)) {",
  "    out = out substr(text, 1, RSTART - 1); h = substr(text, RSTART + 2, RLENGTH - 2); text = substr(text, RSTART + RLENGTH)",
  "    v = 0; for (j = 1; j <= length(h); j++) v = v * 16 + index(\"0123456789abcdef\", tolower(substr(h, j, 1))) - 1",
  "    if (v > 32 && v < 127) out = out sprintf(\"%c\", v)",
  "  }",
  "  out = out text; gsub(/[\\200-\\377]/, \"\", out)",
  "  return out",
  "}",
  "function attrpos(k) {",
  "  if (pc[k] == \"\") return 1",
  "  if (pc[k] == \"]\") return lc[k]",
  "  if (pc[k] ~ /[A-Za-z0-9_\\200-\\377]/) return pw[k] ~ /^(return|in|await|is|as|case|when|and|or|not|else|yield|throw|select|where|let|on|equals|by|from|into|with|default)$/",
  "  if (pc[k] == \">\") return pp[k] == \"=\"",
  "  return pc[k] != \"!\" && pc[k] != \"\\\"\" && pc[k] != \"\\047\"",
  "}",
  "function feed(text, k,   i, n, c, w) {",
  "  n = length(text)",
  "  for (i = 1; i <= n; i++) {",
  "    c = substr(text, i, 1)",
  "    if (sd[k] > 0 && st[k] != \"\" && wc[k] && (c == \"]\" || c == \",\" || c == \"(\") && named(st[k] c) ~ /^[[,][[:space:]]*([A-Za-z_][A-Za-z_0-9]*[[:space:]]*:[[:space:]]*)?(@?[A-Za-z_][A-Za-z_0-9]*[[:space:]]*(::|\\.)[[:space:]]*)*@?Lemma(Attribute)?[[:space:]]*[],(]$/) sp[k] = 1",
  "    if (c == \"[\") { w = attrpos(k); if (sd[k] == 0) sp[k] = 0; sd[k]++; sc[k, sd[k]] = w; wc[k] = w; st[k] = c }",
  "    else if (c == \"]\") { if (sd[k] > 0) { lc[k] = sc[k, sd[k]]; if (--sd[k] == 0 && sp[k]) sh[k] = 1 }; st[k] = \"\" }",
  "    else if (c == \",\") { wc[k] = sd[k] > 0 ? sc[k, sd[k]] : 0; st[k] = c }",
  "    else if (st[k] != \"\" && c ~ /[[:space:]A-Za-z0-9_:.@\\\\\\200-\\377]/) st[k] = st[k] c",
  "    else st[k] = \"\"",
  "    if (c ~ /[A-Za-z0-9_\\200-\\377]/) pw[k] = rw[k] ~ /[A-Za-z0-9_\\200-\\377]/ ? pw[k] c : c",
  "    if (c !~ /[[:space:]]/) { pp[k] = pc[k]; pc[k] = c }",
  "    rw[k] = c",
  "  }",
  "}",
  "function clear(k) { sd[k] = 0; st[k] = \"\"; sp[k] = 0; sh[k] = 0 }",
  "function unclosed() {",
  "  if (open > 0 || cdepth > 0) { print lastfile \":\" lastline \": a bracket still open at the end of the file, which this check cannot read; close it in the file\"; bad = 1 }",
  "}",
  "function code(text) {",
  "  feed(\" \" text, \"c\")",
  "  cdepth += count(text, \"\\\\[\") - count(text, \"\\\\]\")",
  "  if (cdepth <= 0) { if (sh[\"c\"] && refused != FNR) { print FILENAME \":\" FNR \": a [Lemma] outside the attributes of a member, which this check does not read; put it at the start of the line of its member\"; bad = 1 }; clear(\"c\"); cdepth = 0 }",
  "}",
  "function escaped(text) {",
  "  if (text ~ /\\\\[uU][0-9A-Fa-f]/) { print FILENAME \":\" FNR \": an attribute line spells a name with a Unicode escape, which this check does not read; write the name plainly\"; bad = 1 }",
  "}",
  "function aliased(text, at,   head) {",
  "  if (text !~ /=/) return",
  // An alias names one word before its `=`, after `unsafe` when it has it; a using declaration names a type, `var` among
  // them, and a variable, so it is no alias, whatever its right side holds. Only words this check reads tell the two
  // apart: before the `=`, a character outside ASCII, a form feed, a vertical tab or an escape may be a separator C#
  // reads, so the text may be an alias, and the refusal below stands.
  "  head = text; sub(/[[:space:]]*=.*/, \"\", head); sub(/^using[[:space:]]+(unsafe[[:space:]]+)?/, \"\", head)",
  "  if (head ~ /[[:space:]]/ && head !~ /[\\f\\v\\200-\\377]/ && head !~ /\\\\[uU][0-9A-Fa-f]/) return",
  "  if (text ~ /[\\f\\v\\200-\\377]/ || text ~ /\\\\[uU][0-9A-Fa-f]/) { print FILENAME \":\" at \": a using alias with a character outside ASCII, a form feed, a vertical tab or a Unicode escape, which this check does not read; write it plainly\"; bad = 1 }",
  "  else if (text ~ /^using[[:space:]]+(unsafe[[:space:]]+)?@?[A-Za-z_][A-Za-z_0-9]*[[:space:]]*=([^;]*[^A-Za-z_0-9@])?@?Lemma(Attribute)?[[:space:]]*;/) { print FILENAME \":\" at \": a using alias of a Lemma attribute, which this check does not follow; write [Lemma] without an alias\"; bad = 1 }",
  "}",
  "function hidden(text) {",
  "  if (text ~ /[\\f\\v\\200-\\377]/) {",
  "    print FILENAME \":\" FNR \": an attribute, or the gap before its member, holds a character outside ASCII, a form feed or a vertical tab, which C# may read as white space and this check does not; write it with spaces\"; bad = 1",
  "  }",
  "}",
  "function literal(text) { return text == \"PAL\" ? \"\\\"PAL\\\"\" : \"\\\"\\\"\" }",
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
  "FNR == 1 { if (NR > 1) unclosed(); block = \"\"; start = 0; open = 0; mode = \"\"; checked = 0; clear(\"c\"); pc[\"c\"] = pp[\"c\"] = pw[\"c\"] = rw[\"c\"] = \"\"; lc[\"c\"] = 0; cdepth = 0; refused = 0; pending = \"\" }",
  "{",
  "  if ($0 ~ /\\r./ || $0 ~ /\\302\\205|\\342\\200\\250|\\342\\200\\251/) {",
  "    print FILENAME \":\" FNR \": a line holds a character C# reads as a line break (a carriage return inside the line, U+0085, U+2028 or U+2029), which this check does not; break the line with a newline\"; bad = 1",
  "  }",
  "  line = clean($0)",
  "  closed = 0",
  "  lastfile = FILENAME; lastline = FNR",
  "  if (line == \"#\" && (open > 0 || cdepth > 0)) { print FILENAME \":\" FNR \": a conditional directive inside an open bracket, which this check does not read across its branches; close the bracket before the directive\"; bad = 1 }",
  "  if (midline(line)) {",
  "    print FILENAME \":\" FNR \": an attribute after code on its line, which this check reads only at the start of a line; put it on a line of its own\"; bad = 1; refused = FNR",
  "  }",
  "  rest = line",
  "  while (rest != \"\") {",
  "    if (pending != \"\") {",
  "      if (pending == \"using\" && rest ~ /^[[:space:]]*(\\(|var[[:space:]]+[A-Za-z_@\\\\\\200-\\377]|static([[:space:]]|$))/) { pending = \"\"; continue }",
  "      semi = index(rest, \";\")",
  "      if (!semi) { pending = pending \" \" rest; if (pending ~ /[{}]/) pending = \"\"; break }",
  "      chunk = pending \" \" substr(rest, 1, semi); pending = \"\"",
  "      if (chunk !~ /[{}]/) aliased(chunk, usingAt)",
  "      rest = substr(rest, semi + 1); continue",
  "    }",
  "    if (!match(rest, /(^|[^A-Za-z_0-9.@\\\\])using([[:space:]\\200-\\377]|$)/)) break",
  "    rest = substr(rest, RSTART); sub(/^[^u]/, \"\", rest)",
  "    if (rest !~ /^using[[:space:]]*(\\(|var[[:space:]]+[A-Za-z_@\\\\\\200-\\377]|static([[:space:]]|$))/) { pending = \"using\"; usingAt = FNR }",
  "    rest = substr(rest, 6)",
  "  }",
  "}",
  "open > 0 {",
  "  depth = open; hidden(attributes(line, open)); escaped(attributes(line, open)); code(substr(line, length(attributes(line, open)) + 1)); checked = FNR",
  "  block = block \" \" attributes(line, depth)",
  "  open += count(attributes(line, depth), \"\\\\[\") - count(attributes(line, depth), \"\\\\]\")",
  "  if (open > 0 || length(attributes(line, depth)) == length(line)) next",
  "  closed = 1",
  "}",
  "!closed && cdepth == 0 && line ~ /^[[:space:]]*$/ { next }",
  "!closed && cdepth == 0 && line ~ /^[[:space:]\\200-\\377]*\\[/ {",
  "  hidden(attributes(line, 0)); escaped(attributes(line, 0)); code(substr(line, length(attributes(line, 0)) + 1)); checked = FNR",
  "  if (block == \"\") start = FNR",
  "  block = block \" \" attributes(line, 0)",
  "  open = count(attributes(line, 0), \"\\\\[\") - count(attributes(line, 0), \"\\\\]\")",
  "  if (open > 0 || length(attributes(line, 0)) == length(line)) next",
  "}",
  "{",
  "  if (block != \"\" && checked != FNR) hidden(attributes(line, 0))",
  "  if (checked != FNR) code(line)",
  "  if (block ~ /[[,][[:space:]]*([A-Za-z_][A-Za-z_0-9]*[[:space:]]*:[[:space:]]*)?(@?[A-Za-z_][A-Za-z_0-9]*[[:space:]]*(::|\\.)[[:space:]]*)*@?Lemma(Attribute)?[[:space:]]*[],(]/ && block !~ /[[,][[:space:]]*([A-Za-z_][A-Za-z_0-9]*[[:space:]]*:[[:space:]]*)?((global[[:space:]]*::[[:space:]]*)?@?System[[:space:]]*\\.[[:space:]]*@?Diagnostics[[:space:]]*\\.[[:space:]]*)?@?Conditional(Attribute)?[[:space:]]*\\([[:space:]]*\"PAL\"[[:space:]]*\\)/) {",
  "    if (block ~ /(\\.|::)[[:space:]]*@?Conditional(Attribute)?[[:space:]]*\\([[:space:]]*\"PAL\"[[:space:]]*\\)/) print FILENAME \":\" start \": a [Lemma] whose [Conditional(\\\"PAL\\\")] is qualified by a name other than System.Diagnostics, such as a using alias, which this check does not follow; write [Conditional(\\\"PAL\\\")] or [System.Diagnostics.Conditional(\\\"PAL\\\")]\"",
  "    else print FILENAME \":\" start \": a [Lemma] without [Conditional(\\\"PAL\\\")], so a normal build keeps every call to it\"",
  "    bad = 1",
  "  }",
  "  block = \"\"",
  "}",
  "END { unclosed(); if (pending != \"\") aliased(pending, usingAt); exit bad }",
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
