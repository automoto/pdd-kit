[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Installing

**Installed copy**:
The folder ~/.pdd-kit/app that the **installer** fills from a release, such as the files of pdd-kit 0.1.0-alpha.3.
_Avoid_: app folder, install folder

**Installer**:
scripts/install.sh, install.ps1 or install.cmd, which sets up the pdd-kit command from a checkout or a checked release. Without a checkout or a release for the machine, it stops.
_Avoid_: setup script

**Record**:
The file .pdd-kit-installer in the **installed copy**, mapping each path the **installer** put there to its SHA-256 or link target, such as bin/pdd-kit.mjs to sha256:9f2c.
_Avoid_: manifest, inventory

**Removal plan**:
The list of entries of the **installed copy** that an update or uninstall removes, and the list it keeps, decided from the **record** and what each entry holds now.
_Avoid_: cleanup list

**Data folder**:
~/.pdd-kit, which holds the **installed copy**, setup.json and the **tools folder**.
_Avoid_: home folder, state folder

**Folder rule**:
The check that a folder uninstall removes is not a filesystem root, the home folder, or a folder above the home folder.
_Avoid_: safety check

## Proof tools

**Pinned tool**:
A proof tool at the exact version, commit or SHA-256 that pdd-kit's code names, such as lemmascript 0.6.19.
_Avoid_: dependency, toolchain version

**Tools folder**:
~/.pdd-kit/tools, or PDD_KIT_TOOLS_HOME, with one folder per **pinned tool** and version, such as ~/.pdd-kit/tools/verus/0.2026.11.29.f823b28.
_Avoid_: cache

**Tool mark**:
The one line .pdd-kit-tool.json an install leaves in the folder it made, {"tool":…,"version":…,"id":…} and a newline, which tells PDD Kit's own install from anything else there.
_Avoid_: marker, stamp

**Mark check**:
The rule that a **tool mark** is exactly the line an install of that tool and version writes, with an id of lowercase hex and dashes.
_Avoid_: mark parse

**Purge mark rule**:
The **mark check** as uninstall --purge applies it to a folder in the **tools folder**.
_Avoid_: purge check

**Process group rule**:
The rule that a process group pdd-kit signals has a PID from 2 to 2147483647 and is not pdd-kit's own process or, when known, its own group.
_Avoid_: kill guard

## Routing

**Unit**:
The code one plan entry verifies, named as file::function, such as src/cache.rs::put.
_Avoid_: target, module

**Backend**:
One of verus, lemmascript, pulse-c, pulse-csharp or tla, the tool that checks a **unit**.
_Avoid_: verifier, prover

**Subject**:
What a **unit** is about: protocol, state-machine, pure-function or stateful-or-async.
_Avoid_: kind, category

**Routing rule**:
The order that picks a **unit**'s **backend**: the plan's choice, the project's setting for the unit, TLA+ for a protocol, the project's setting for the language, then the language's default.
_Avoid_: resolver policy

**Trusted boundary**:
A **unit** no **backend** takes, which tests check and the proofs assume.
_Avoid_: unverified unit

## Agents and search

**Command line rule**:
How pdd-kit reads its first words: tool, mcp, setup, uninstall or help, and everything after tool, setup or uninstall left for that command.
_Avoid_: argument parser

**Roots**:
The local folders an MCP client lists in its answer to roots/list, such as file:///work/app, which bound where ast_grep searches.
_Avoid_: workspace, allowed paths

**Roots rule**:
The check that a path is a root or inside one, read from the path relative to that root.
_Avoid_: fence check

**Version rule**:
How pdd-kit mcp picks the protocol version it answers initialize with.
_Avoid_: negotiation

**Limit line**:
The last line of an ast_grep result when more matches remain, such as Result limit reached: matches 51-100 of 130 shown. Page with skip: 100, or narrow paths.
_Avoid_: pagination notice

**Skip rule**:
The check that an ast_grep skip is from 0 to 4294967295, the native search's u32 offset.
_Avoid_: offset validation

**sh quoting**:
Writing a path or value as one POSIX single-quoted word, each ' in it written as '\''.
_Avoid_: escaping

**PowerShell quoting**:
Writing a path or value as one PowerShell single-quoted string, each quote PowerShell reads as one, ' ‘ ’ ‚ ‛, doubled.
_Avoid_: escaping

## Proved rules

**reading**:
One of the twelve ways the gates read a C source: ISO C17, GNU C17, ISO C23 or GNU C23, each with the standard's, gcc's or clang's lexer. readingOf(4) is GNU C17 with gcc's lexer.

**readingOf**:
The reading numbered n of the twelve: ISO C17, GNU C17, ISO C23 and GNU C23 in turn, each with the standard's (0), gcc's (1) and clang's (2) lexer. readingOf(4) takes raw strings and no trigraphs, with lexer 1.

**readComments**:
The rule for where a reading's line comments start. readComments("a // b", isoC17(1)) is [2]; with GNU C17 the text R"(, a newline, // t )" gives [], since the raw string holds the slashes.

**readMask**:
The rule for a reading's masked text: the code, with comments and literal contents blanked to spaces, or the uncommented text, with only comments blanked. readMask on "ab" // c in ISO C23 gives the code with ab and the comment blanked.

**lineEndFrom**:
The rule for where a line comment that starts at a place ends: at the logical newline that ends its line, past any line splice. lineEndFrom("// a\nb", gnuC17(1), 0, 0) is 4; a backslash before the newline carries the comment to the next line's end.

**allBlank**:
Whether readings 0 to n - 1 all blank character i of the text, in the code or, with commentsOnly, in the uncommented text. allBlank("\"a\"", false, 1, 12) is true; with commentsOnly it is false.

**lineBreaks**:
How many lines end in the first n characters of the text: one at each carriage return, and at each line feed no carriage return comes before. lineBreaks("a\r\nb\rc", 5) is 2.

**logical character**:
A character after a reading's translation phases 1 and 2: trigraphs mapped where the reading takes them, line splices removed, and \r\n, a lone \r and \n each one newline.

**splitAtStar**:
The star rule: a paths key or target split around its one *, as stars (0, 1, or 2 for two or more), head and tail. "@app/*" splits into 1, "@app/" and "".

**encloses**:
Whether a specifier starts with a head and ends with a tail that don't overlap: "@app/x.ts" is enclosed by "@app/" and ".ts", "aba" isn't by "ab" and "ba".

**hasSuffix**:
Whether a text ends with a suffix: "a/b.ts" ends with ".ts", "a/b.tsx" doesn't.

**hasNodeModulesSegment**:
Whether a path, split at its separator, has a segment named node_modules: "a/node_modules/b.ts" does, "a/node_modules_x/b.ts" doesn't.

**insideFolder**:
The roots rule: a path counts as inside a root only when its path relative to that root is empty, or is relative and its first segment, up to the first / or \, isn't .., so ..cache is inside and ../x is not.

**commentRule**:
The comment rule read one character at a time from a position and a mode (code, string, after a backslash, line comment, block comment): code and strings are kept, comments dropped, a line comment's newline kept, and a block comment open at the end makes the text unreadable.

**commaRule**:
The trailing comma rule read one character at a time from a position and a mode (code, string, after a backslash): a comma in code that closesAfterSpace is dropped, every other character kept.

**closesAfterSpace**:
Whether only spaces, tabs, newlines and carriage returns lie from a position to a } or ]: true for " \n}", false for " x]" and for whitespace that runs to the end.

**JSON whitespace**:
Space, tab, newline and carriage return, the only whitespace JSON allows between values.

**accounted for**:
A source is accounted for when an obligation was enumerated from it, or its obligation source read it whole and declared it holds nothing to check: src/types.ts with no function, say.

**match**:
Obligations and evidence match when each obligation has a piece of evidence of the same kind and key, and each piece of evidence has an obligation of the same kind and key: (proof, clamp) and (proof, clamp).

**isPlanningStep**:
Whether a word is one of the eight steps before approval, plan.intent to plan.ready: isPlanningStep("plan.review") is true, isPlanningStep("approved") false.

**isProvingStep**:
Whether a word is prove.implement, prove.attack or prove.repair: isProvingStep("prove.attack") is true.

**isResultStep**:
Whether a word is a proof's result, proved, blocked or failed: isResultStep("blocked") is true.

**isShippingStep**:
Whether a word is ship.build, ship.ci or ship.done: isShippingStep("ship.ci") is true.

**isPlanStep**:
Whether a word is a plan's step, planning, approved, proving, a result or shipping: isPlanStep("approved") is true, isPlanStep("setup.ready") false.

**isSetupStep**:
Whether a word is setup.install, setup.connect or setup.ready: isSetupStep("setup.ready") is true.

**isQuickStep**:
Whether a word is quick.checking or quick.done: isQuickStep("quick.done") is true.

**tryCap**:
The tries a kind may take: tryCap("review") is 5, tryCap("attack") is 10.

**tryKindOf**:
The kind of try a step counts: tryKindOf("plan.review") is "review", tryKindOf("prove.attack") is "attack", and "" for any other step.

**transitionRefusal**:
Why a plan can't move from its current step to the next, or "" when it can: transitionRefusal("plan.ready", "approved") is "", and transitionRefusal("plan.write", "prove.implement") says proving starts only after the person approves the plan.

**covers**:
A path relation, not a proof by itself. For example, covers("src", true, "", "src/lib.rs") holds, but covers("src", true, "", "src2/lib.rs") does not. Source coverage adds backend, file type and crate checks.

**gateStep**:
The step a matching gate can claim from the current step, or "" for none. For example, gateStep("trust", "prove.attack") is "proved" and gateStep("trust", "proved") is "".

**milestoneOf**:
The index of the milestone a plan's checklist shows a step under, 0 to 7 in the order a plan goes through them, or -1 for a word that isn't a plan's step: milestoneOf("plan.spec") is 1, milestoneOf("blocked") 6, and milestoneOf("setup.ready") -1.

**tryRefusal**:
Why a try of a kind can't follow the tries before it, or "" when it can: tryRefusal("review", 2, 3) is "", and tryRefusal("review", 5, 6) says reviewers get at most 5 tries, and this is try 6.

**isLetterOrDigit**:
Whether a string is one ASCII letter or digit: "Z" and "9" are, ":" and "ab" are not.

**isFolderChar**:
Whether a string is one character a folder name under the tools folder may hold: an ASCII letter or digit, ., _, + or -. "_" and "+" are; "\\" is not.

**isLowerHexDigit**:
Whether a string is one lowercase hexadecimal digit, 0 to 9 or a to f: "f" is; "g" and "A" are not.

**token**:
What the masking reads at a character past the last token's end: a newline, a space or tab opening a line, a line comment, a block comment, a C preprocessor line, a C# raw, verbatim or ordinary string (a string or template in TypeScript), a C or C# character literal, or one other character.

**lineStart**:
Whether only spaces and tabs come before a character on its line; a # opens a preprocessor line only there, in C and C#.

**attributeLinesRule**:
The rule for C# attribute lines: from a place in the code on, whether each line holds code and lies wholly in attribute lists. attributeLinesRule("[A]\nx", 0, 0, 0, false, true) is [true, false].

**charLiteralRule**:
The length of the C or C# character literal that opens at a place, or 0 when none does: one character, or a backslash and an escape, between quotes. charLiteralRule("'\\x41'", 0) is 6.

**closeQuoteRule**:
Where a literal on a given quote ends, read from a place: past the first such quote (or newline, unless the quote is a backtick) no backslash escapes, or the end of the text. closeQuoteRule('"ab" x', '"', 1) is 4.

**directiveEndRule**:
Where a C preprocessor line ends: the first newline that no backslash continues, or the end of the text. directiveEndRule("# a\\\nb\nc", 0) is 6.

**findRule**:
The first index at or after a place where the text holds a needle, or -1 when none does. findRule("a // b", "//", 0) is 2.

**isLineBreak**:
Whether a character ends a line: a line feed, and in TypeScript (not cLike) a line or paragraph separator (U+2028, U+2029) too. isLineBreak("\u2028", false) is true; with cLike it is false.

**isWhite**:
Whether a character is one of the 25 white-space characters JavaScript's \s and trim count. isWhite("\u00a0") is true; isWhite("x") is false.

**lineCommentsRule**:
Where the line comments masking records start, read one character at a time from a place: inside a token nothing starts, and past it the next token starts. lineCommentsRule("a // b\n// c", false, false, 0, 0, true) is [2, 7].

**lineEndRule**:
Where the line that holds a place ends: the first line break (isLineBreak) from there on, or the end of the text. lineEndRule("a // b\nc", false, 2) is 6.

**newlinesBefore**:
How many line breaks (isLineBreak) the first n characters of the text hold. newlinesBefore("a\nb\u2028c", false, 5) is 2.

**quoteRunRule**:
How many double quotes run from a place. quoteRunRule('"""x', 0) is 3.

**quotesFromRule**:
The first index at or after a place where n double quotes run, or -1 when none does. quotesFromRule('a """ b', 3, 0) is 2.

**spanRule**:
The token that starts at a place, of the kind tokenKindRule reads there: where it ends, which characters masking blanks (from to to), whether it is a comment and a line comment, and whether the next token starts a line. spanRule("// a\nb", 0, false, false, true) ends at 4 and is a line comment.

**tokenKindRule**:
Which kind of token starts at a place: 0 a newline, 1 a space or tab opening a line, 2 a line comment, 3 a block comment, 4 a C preprocessor line, 5 a C# raw string, 6 a C# verbatim string, 7 an ordinary string, 8 a character literal, 9 any other character. tokenKindRule("// a", 0, false, false, true) is 2.

**uncommentedRule**:
The uncommented text from a place on: each character of a comment token but a line break is a space, and every other character is the text's own. uncommentedRule("a /* b */ c", false, false, 0, 0, true, false) is a, nine spaces and c.

**verbatimEndRule**:
Where a C# verbatim literal ends, read from a place: past the first quote no second quote doubles, or the end of the text. verbatimEndRule('@"a""b" x', 2) is 7.

**whiteChars**:
The 25 characters JavaScript's \s and trim count as white space, from the tab and space to the ideographic space (U+3000) and the byte order mark (U+FEFF).

**readShWord**:
What a POSIX shell reads from a whole word, as the sh reader models quote removal: readShWord("'it'\\''s'", "") reads it's.

**readShPathLine**:
The value an sh line export PATH=… gives PATH when the shell's PATH was the second argument: export PATH='/a':"$PATH" with /usr/bin gives /a:/usr/bin.

**readPowershellExpression**:
What PowerShell makes of single-quoted strings, [IO.Path]::PathSeparator and $env:PATH joined by +: 'a’’b' reads a’b.

**readPowershellPathLine**:
The value a PowerShell line $env:PATH = … gives PATH for a given separator and previous PATH.

**shQuotedPrefix**:
The inside of a text's first n characters as sh quoting writes them, each ' as '\''; it fixes the exact word the PATH line's proof builds on.

**powershellQuotedPrefix**:
The inside of a text's first n characters as PowerShell quoting writes them, each quote twice.

**WordReading**:
What a reader made of a word: ok says whether it reads the word, text is what it read, such as { ok: true, text: "it's" }.

**shPathPrefix**:
The first k folders of an sh PATH line as shPathLine writes them, after export PATH= and with : between the quoted folders: shPathPrefix(["/a b", "/c"], 2) is export PATH='/a b':'/c'. The loop's invariant names it.

**powershellPathPrefix**:
The first k folders of a PowerShell PATH line as powershellPathLine writes them, after $env:PATH = and each followed by + [IO.Path]::PathSeparator +: powershellPathPrefix(["C:/a"], 1) is $env:PATH = 'C:/a' + [IO.Path]::PathSeparator + . The loop's invariant names it.

**readShFrom**:
The sh reader itself, from index i in a state (0 outside quotes, 1 inside single quotes, 2 after a backslash) with the text read so far; readShWord is readShFrom from index 0, outside quotes, with nothing read.

**readPowershellFrom**:
The PowerShell reader itself, from index i in a state (0 where a term starts, 1 inside a string, 2 after a term) with the value so far; readPowershellExpression is readPowershellFrom from index 0 where a term starts.

**isPowershellQuote**:
Whether a one-character string is one PowerShell reads as a single quote: ' ‘ ’ ‚ or ‛. isPowershellQuote("’") is true.

**decimal**:
The text JavaScript writes for an integer in a template literal, its decimal digits with a leading minus when negative: decimal(100) is "100". In the proof it is Lean's toString of an Int, which matches for integers below 1e21 in size.

**isTargetFact**:
Whether a line is one of the facts PAL states about its target: little_endian or ptr_64 set to true or false, or max_align set to one or more ASCII digits. "assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == 16" is one.

**isGlobalFact**:
Whether a line declares one of the names PAL writes into a C global's module: addr_var_, addr_var_…_not_null, var_, acquire_var_, elem_off_var_ or acquire_elem_var_ with the global's name, then " :". "assume val var_g : x" is g's.

**isLiteralFact**:
Whether a line is the ghost step PAL writes to acquire a string literal: "assume val acquire_literal_", ASCII digits, then " : unit -> stt_ghost unit emp_inames emp" and nothing after.

**isExternalWindow**:
Whether a line is the "  assume (pure False);" PAL writes as the body of a function it has none of, with {, the comment that the contract is assumed, "  unreachable ()" and } around it exactly.

**isIndented**:
Whether a line is white space, as \s reads it, then a character that isn't. isIndented("  (x: int)") is true; isIndented("  ") false.

**lineAt**:
The line at a place of a list of lines, or "" past the last. lineAt(["a", "b"], 1) is "b"; lineAt(["a"], 3) is "".

**startsWithText**:
Whether a text starts with another. startsWithText("assume val func_f ", "assume val func_f ") is true.

**endsWithText**:
Whether a text ends with another. endsWithText("let x =", " =") is true.

**isDigit**:
Whether a character is one ASCII digit, as \d reads it without the u flag: isDigit("7") is true, isDigit("٣") false.

**isSpace**:
Whether a character is JavaScript's white space, as \s reads it: a space, a tab, a line end, U+00A0, U+FEFF and the other Unicode spaces; U+200B is none.

**bodyAt**:
Whether a definition of func_<name> with a body starts at a line: a fn head whose indented lines are followed by a line that is only {, or a let head with a line ending in " =" before the next empty line.

**headKind**:
Which definition of func_<name> a line starts: 1 for fn, 2 for let, each maybe rec, and 0 for none. headKind("let rec func_f x", "f") is 2.

**indentedEnd**:
The first line from a place on that isn't indented, or the number of lines. indentedEnd(["fn func_f", "  (x: int)", "{"], 1) is 2.

**letValueFrom**:
Whether a line from a place on, before the first empty one, ends with " =". letValueFrom(["let func_f :", "  int ="], 0) is true.

**page_start**:
Where a page of total matches starts: at offset, or at the end when offset is past it. For 5 matches and offset 7 it is 5.

**page_end**:
Where that page ends: limit past its start, or at the end when fewer matches remain. For 5 matches, offset 1 and limit 2 it is 3.

**run_end**:
For a position inside a run of $ in a pattern, the first position after the run. In "$$A" it is 2 for positions 0 and 1.

**run_start**:
For a position inside a run of $ in a pattern, the position where the run starts. In "x$$" it is 1 for positions 1 and 2.

**names_metavariable**:
Whether a character after a run of $ makes the run a metavariable's sigil: an ASCII letter A to Z, or _. É doesn't.

**is_sigil**:
Whether the $ at a position is a metavariable's sigil: its run comes before a names_metavariable character, or is exactly three $ long.

**translated**:
What one position of a pattern becomes: the expando for a $ that is_sigil, and the same character otherwise.

**Page**:
The run of the ordered matches that astGrep returns for one offset and limit.

**Character**:
One Unicode scalar value, Rust's char. A pattern's length counts characters, so é$_ is 3 long, though it is 4 UTF-8 bytes.

**Sigil**:
The $ that starts a metavariable in an ast-grep pattern, such as $NAME or $$$ARGS.

**Expando**:
The character a language's grammar accepts where a metavariable stands, such as µ, which ast-grep reads as $.

**refused_byte**:
A byte no folder entry's name may hold: / and NUL on every system, and on Windows also \ and :, which names a stream of a file.

**names_one_entry**:
Whether a name's bytes name one entry of a folder: not empty, . or .., with no refused_byte, and on Windows not ending in . or a space.

**encode_utf8**:
vstd's UTF-8 encoding of a text as bytes: encode_utf8 of "é" is 0xc3, 0xa9. A String's view, written parts@[i]@, is its characters, so this gives its bytes.

**slashedPrefix**:
The first n characters of a text, each separator among them written as /: slashedPrefix("src\\a.ts", "\\", 8) is "src/a.ts".

**readWindowsFrom**:
How Windows reads PATH's text from a position on: ; ends a folder except inside double quotes, the quotes are no part of a folder, and each folder is trimmed and kept only when something is left. From the start, "C:\a; \"D:\x;y\"" reads as ["C:\a", "D:\x;y"].

**readPosixFrom**:
How a POSIX shell splits PATH's text from a position on: each : ends a folder, and empty folders count. From the start, "a::b" reads as ["a", "", "b"].

**keptQualified**:
The folders of a list that qualified accepts, in their order: ["C:\a", "tools"] keeps ["C:\a"].

**keptRooted**:
The folders of a list that start with /, in their order: ["/usr/bin", "."] keeps ["/usr/bin"].

**trimSpec**:
A text with JavaScript's trim spaces taken off both ends, one character at a time from each end: "\t a b \n" gives "a b".

**firstKept and lastKept**:
The positions where trimSpec's kept text starts and ends: the first character from the start that isn't a trim space, and the end of the last one before the end.

**isTrimSpace**:
Whether a one-character text is one String.prototype.trim takes off: tab, line ends, space, no-break space, the Unicode spaces and the byte order mark.

**isSeparator**:
Whether a text is \ or /, a separator in a Windows path.

**isDriveLetter**:
Whether a text is one ASCII letter, a drive's name: "C" is, "1" and "CC" aren't.

**qualified**:
Whether a Windows path names its drive, as C:\ or C:/, or its server and share, as \\server\share, so no folder resolves it again: "C:x" and "\\server" aren't.

**rooted**:
Whether a POSIX folder starts with /.

**plainFolder**:
A folder that reads back as itself from a Windows PATH: something in it, no double quote, and no trim space at either end. "C:\a" is plain; " C:\a" isn't.

**quotedFolder**:
A folder as the Windows writer writes it: in double quotes when it holds ;, as it is otherwise.

**windowsText**:
The Windows writer's text for a list of folders: each folder as quotedFolder writes it, joined by ;. For ["C:\a", "D:\x;y"], C:\a;"D:\x;y".

**posixText**:
The POSIX writer's text for a list of folders: the folders joined by :. For ["/a", "/b"], /a:/b.

**keptFolder**:
A list of folders with one more folder, trimmed, after them, unless trimming leaves nothing.

**isStrongLetter**:
Whether a text is a letter nm -P prints for a definition no other object overrides: T, D, B, R, G, S or A. T is one.

**isWeakLetter**:
Whether a text is a letter nm -P prints for a definition any strong one overrides, a weak or a common one: W, V, C or c. W is one.

**isUndefinedLetter**:
Whether a text is a letter nm -P prints for a symbol the object needs from another: U, w or v. U is one.

**isLocalLetter**:
Whether a text is a letter nm -P prints for a definition only its own file sees: t, d, b, r, g, s or a. t is one.

**isNmLetter**:
Whether a text is a letter GNU or LLVM nm -P documents: a strong, weak, undefined or local one, or i, I, N, n, p, u, - or ?. Z isn't one.

**isHexDigit**:
Whether a text is exactly one hex digit, 0 to 9, a to f or A to F. f is one; fg and g aren't.

**isBlank**:
Whether a text is a space or a tab, the two blanks Make splits a rule's names at. A space is one; a no-break space isn't.

**nameSpan**:
Where one name of a rule starts and ends in it, as slice(start, end) takes it. In a.c b.h, b.h's span is 4 to 7.

**standard axiom**:
One of Lean's three axioms every proof may use: propext, Classical.choice and Quot.sound.

**native-code axiom**:
An axiom a proof brings in when it trusts compiled code: Lean.ofReduceBool, Lean.ofReduceNat, Lean.trustCompiler, or one whose name holds native_decide, such as big._native.native_decide.ax_1_1.

**extern axiom**:
The axiom lsc writes for a function it assumes from another file, named <function>_spec, such as clamp_spec; the gate allows it because the other file's proof discharges it.

**shape**:
The JSON kind of a value as the reader passes it: null, boolean, integer, number, string, strings (an array of strings only), array or object.

**states pair**:
The object of a states line: exactly a theorem and the def it states, such as {"theorem": "P.f.spec", "def": "P.f.spec_triple"}.

**isStandardAxiom**:
Whether an axiom is one of Lean's three standard axioms: propext, Classical.choice or Quot.sound. isStandardAxiom("propext") is true, isStandardAxiom("sorryAx") is false.

**isNativeAxiom**:
Whether an axiom trusts compiled code: Lean.ofReduceBool, Lean.ofReduceNat, Lean.trustCompiler, or a name holding native_decide such as big._native.native_decide.ax_1_1. isNativeAxiom("propext") is false.

**isAllowedAxiom**:
Whether the trust gate lets a proof rest on an axiom: a standard axiom, or one lsc wrote for an extern that is neither sorryAx nor native. isAllowedAxiom("clamp_spec", ["clamp_spec"]) is true; isAllowedAxiom("sorryAx", ["sorryAx"]) is false.

**isAuditKind**:
Whether a kind is one the audit prints: theorem, def, axiom, opaque, inductive, constructor, recursor or quot. isAuditKind("lemma") is false.

**fieldFits**:
Whether a value of a given JSON shape, and text, fits a field as the audit prints it: a non-empty string for name, a known kind for kind, a boolean for declared, strings for axioms, a string or null for value. fieldFits("name", "string", "") is false.

**isStatesPair**:
Whether a states object is exactly a theorem and the def it states, both non-empty text, such as {theorem: "P.f.spec", def: "P.f.spec_triple"}. An object with a third key, or an empty text, is no pair.

**lexStateAt**:
The lexer's state before character k: how many block comments deep it is, and whether it is in code, a line comment, a string, the character after a backslash in a string, or the second character of /- or -/. In x -- y, the state before y is a line comment.

**lexStep**:
The state after one character, given the character after it: /- opens a block comment, -/ closes one, -- starts a line comment that a newline ends, and " starts a string that an unescaped " ends. In /-/, the / after /- doesn't close it.

**blankCharacter**:
What the scan reads in place of one character in a state: a newline for a newline, the character itself in code (a string's quotes count as code), and a space for any other character of a comment or a string. In -- sorry, the s reads as a space.

**wordStartsAt**:
Whether a word starts at a position: an ASCII letter or _ there, after neither an ASCII letter, digit, _ or ' nor . nor «. In Foo.sorry, no word starts at the s.

**nameEnd**:
Where the run of ASCII letters, digits, _ and ' that starts at a position ends. In sorry' x, the run from 0 ends at 6.

**isWordCharacter**:
Whether a character is one of JavaScript's \w: an ASCII letter, a digit or _. The ' isn't one.

**isNameCharacter**:
Whether a character is one of \w or '. In x', both are.

**instanceAfterAt**:
Whether a keyword, then a run of spaces, then the word instance start at a position, the keyword after a character that isn't one of \w and instance before one that isn't. local instance at 0 does; local instances doesn't.

**keywordAt**:
Whether a keyword starts at a position after a character that isn't one of \w, and at least one space follows it. set_option at 0 of set_option x does.

**spaceEnd**:
Where the run of the given space characters that starts at a position ends. In a   b, with a space as the spaces, the run from 1 ends at 4.

**setOptionAt**:
Whether set_option, then a run of spaces, then an option watchedOptionAt names start at a position. set_option maxRecDepth 1000 at 0 does.

**watched set_option**:
A set_option of an option the scan watches: debug.skipKernelTC, maxRecDepth, autoImplicit, or any option whose name starts with pp. or linter., such as set_option pp.all true. Each changes what Lean checks or how it shows a statement; set_option trace.Meta true isn't one.

**watchedOptionAt**:
Whether debug.skipKernelTC, maxRecDepth, autoImplicit, pp. or linter. starts at a position, as a prefix: maxRecDepthX counts.

**interpolates**:
Whether the string after the token name is interpolated, its braces holding code: after s!, f! and println!, and no other. After s!, "{x}" holds the code x.

**braceCharacter**:
What the brace scan reads in place of a character: a newline for a newline, a { for a brace in a plain string, and a space for anything else. In f "{" x, the brace reads as {.

**codeStep**:
The lexer's step on a character in code: whether it opens a comment, a string, a raw string, a character literal or a name in guillemets, and what kind of word the character goes on. In x'"a", the prime goes on the name x, so the quote opens a string.

**dotRawCharacter**:
What the dot scan reads in place of a character: a newline for a newline, a . for a dot in code right before r" or r# that goes on no name, and a space for anything else. In (x).r"", the dot reads as .

**beginsWith**:
Whether a text begins with another: its first as many characters as the other has are the other. beginsWith("models/tla/a.tla", "models/tla/") is true, and beginsWith("models/tla-other/a.tla", "models/tla/") is false.

**isSpaceIn**:
Whether one character is in the white space the caller reads lines with; promise-comments.ts passes every character trim and \s take, such as a tab or U+3000.

**isWordChar**:
Whether one character is part of a word as a regular expression's \b reads it: an ASCII letter or digit, or _, such as the e of contracted.

**isWritable**:
Whether an entry can be written into the text so that it reads back as itself: its path holds no line break, and a file's SHA-256 is 64 lowercase hex digits while any other entry has none. {path: "./a", isFile: false, digest: ""} is writable.

**linesFrom**:
The lines of a list of entries from index k on, in order. For [./b, ./a], neither a file, from 0 it is "not a file  ./b\nnot a file  ./a\n".

**entryLine**:
The line one entry adds: its SHA-256, or not a file, then two spaces, its path and a line break, as in "not a file  ./l\n".

**EntryList**:
A record holding a list of entries, so a contract can quantify over lists: {entries: [{path: "./a", isFile: false, digest: ""}]}.

**hasNoLineBreakFrom**:
Whether a string holds no line break from index k on; "./a" from 0 does.

**isHexFrom**:
Whether a string is all lowercase hex digits from index k on; "0f" from 0 is, "0F" isn't.

**platform**:
A machine as pdd-kit names it to choose a tool's build: Node's <platform>-<arch>, such as linux-x64 or win32-arm64, with -musl after it on a Linux whose C library is musl, such as Alpine.

**row**:
One branch of an install's sh case on $system: the uname patterns of a platform's machines, which run that platform's build.

**special_of**:
The language a file's whole name decides, as a byte sequence: Some(Make) for b"Makefile".

**extension_at**:
Whether a file name's extension starts at byte k: right after its last dot, which isn't its first byte, in a name that isn't ".."; for "a.tar.gz" that is k = 6.

**no_extension**:
Whether a file name has no extension: it is ".." or holds no dot after its first byte, as ".bashrc" does.

**pragma_line_at**:
Whether the line of a source that starts at byte i, as split_inclusive('\n') cuts lines, is #lang-pulse followed by nothing but White_Space code points.

**all_white**:
Whether a byte sequence is one White_Space code point after another in UTF-8, such as " \t\r\n" or E3 80 80 (U+3000).

**statGroupOf**:
The process group a stat line names, as a pure definition: the third run of characters other than white space after the last ), when the line goes on after the run before it and the run is ASCII digits spelling 1 to 2147483647; else 0. statGroupOf("7 (sh) S 1 5 5 0") is 5.

**isStatSpace**:
Whether a character is one of the 25 that JavaScript's \s and trimStart count as white space, such as a space, a tab or U+3000.

**isNameChar**:
Whether one character may stand in a tool's name or version as the mark writes it: printable ASCII from space to ~, except " and \. For example ~ is one and " isn't.

**isIdChar**:
Whether one character may stand in an install id: a digit, a to f, or -. For example - is one and A isn't.

**markLine**:
The one line an install writes as a tool folder's mark: {"tool":"tla","version":"1.8","id":"4e5f"} and a newline, for tla 1.8 under the id 4e5f.

**holds_glob**:
Whether a byte sequence holds *, ? , [ or {, as "src/*.rs" does.

**names_node_modules**:
Whether some part of a byte sequence, between / or \ separators or its ends, is exactly node_modules, as in "a/node_modules/b" but not "node_modules2/x".

**decodedFrom**:
The text from a position on as plan check reads it: each character reference becomes what it stands for and every other character is copied. decodedFrom("a&amp;b", 0) is "a&b".

**tagOf**:
The tag a line opens with, as the old regular expressions read it: its name, its attributes in order with each value decoded once, whether it closes itself, and the rest of the line; or no tag. tagOf("<br/>x") is br, closing itself, with x after it.

**referenceLength**:
The length of the character reference that starts at a position, or 0 when none does: &#x and hex digits, &# and decimal digits, or & and letters, closed by ;. referenceLength("&amp;", 0) is 5.

**referenceText**:
What a reference stands for: one of six named characters, a code point's character, or the reference as written for any other name. referenceText("&lt;", 0, 4) is "<".

**attributesFrom**:
The rest of a tag from a position on: spaces, then /> or >, or an attribute and the rest after it; no tag when the line ends first or a quote isn't closed.

**namesContracts**:
Whether one of a list's first count entries names the given contracts: namesContracts([{contracts: "c", ...}], 1, "c") is true.

**locationAt**:
Whether a line range such as :18-27 or an anchor such as #L18-L27 starts at an index and runs to the end of the text. locationAt("src/a.c:3", 7) is true.

**testFolderAt**:
Whether a folder named test, tests, or tests with two underscores on each side, followed by /, starts at an index, at the path's start or after a /. testFolderAt("src/tests/a.ts", 4) is true.

**isTestName**:
Whether a file's name starts with test_, or has _test, .test or .spec right before its last . with something after it. isTestName("a.spec.ts") is true.

**lastNameStart**:
Where the last name of a path's first n characters starts: just after its last /, or 0. lastNameStart("src/a.ts", 8) is 4.

**mentionsFrom**:
Whether a text holds another at an index or after it, as JavaScript's includes finds it from that index; the empty text is held everywhere.

**folderKey**:
Whether a settings key, without the / at its end, is a non-empty folder that one of the paths is inside. folderKey("lib/", ["lib/a.c"]) is true.

**keyWidth**:
How long a key is without the / at its end, in UTF-16 code units, as JavaScript's length counts it. keyWidth("😀/") is 2.

**widthOf**:
How many UTF-16 code units a text's first n characters take: 1 for each character up to U+FFFF, 2 past it. unit-rules.spec.lean proves it is that sum.

**keyEnd**:
How long a key's first n characters are without the / at their end. keyEnd("lib//", 5) is 3.

**moduleWordsPrefix**:
The ASCII letters and digits of a name's first n characters, with the first of each run made a capital. moduleWordsPrefix("send a", 6) is SendA.

**isLocationDigit**:
Whether a one-character text is one of the digits 0 to 9.

**plainPrefix**:
The first n characters of an attribute's text as rustc reads their names: each r# that follows no word character and comes before an identifier's start is left out. plainPrefix("r#cfg", 5) is cfg.

**linkingNameAt**:
The linking attribute's name (no_mangle, export_name, link_section, global_allocator, panic_handler or used) that stands at an index as a whole word, or "". linkingNameAt("x(used)", 2) is used.

**pathFrom**:
Whether a text reads as an attribute's path: spaces, an optional ::, identifiers joined by ::, then the end or =, (, [ or {. pathFrom("doc = x", 0, 0) is true and pathFrom("$a", 0, 0) is false.

**appliedFrom**:
Whether a text is the linking attribute itself: the name, or unsafe( and the name, after spaces. appliedFrom("unsafe(used)", 0, 0, "used") is true.

**wordAt**:
Whether a name stands at an index of a text with no ASCII letter, digit or _ just before or after it. wordAt("unused", 2, "used") is false.

**depthAfter**:
How deep in brackets a text is after its first n characters. depthAfter("x(a, b)", 3) is 1.

**isBuiltinAttribute**:
Whether a path is one of rustc's own attributes that can drop an item, give a module another file, or change what it links as: cfg, path, test, no_mangle, repr and 21 more.

**buildOnlyOf**:
Whether an attribute's text is cfg_attr(not(verus_keep_ghost), <payload>), and the payload trimmed.

**attributePath**:
The path a payload starts with, its spaces and a prelude path such as ::core::prelude::v1:: left out, or "". attributePath("leptos :: component") is leptos::component.

**buildOnlyNames**:
The names a TRUSTED comment must mention: each trait a derive derives by its last segment, else the path's last segment.

**isSpaceChar**:
In attribute-rules.ts: Whether c, one character, is one JavaScript's \s matches: a space, \t, \n, \v, \f, \r, U+00A0, U+1680, U+2000 to U+200A, U+2028, U+2029, U+202F, U+205F, U+3000 or U+FEFF. isSpaceChar("\u2000") is true and isSpaceChar("x") false. In tlc-config-rules.ts: Whether c, one character, is a space, a tab, a carriage return, a line feed or a form feed, the white space TLC's configuration reader skips. isSpaceChar("\t") is true, and isSpaceChar("\u00a0") is false, unlike JavaScript's \s.

**isVirBlank**:
Whether a character is one Verus writes between tokens: a space, a newline, a tab or a carriage return. isVirBlank(" ") is true; a vertical tab is not one.

**endsAtom**:
Whether a character ends an atom: a parenthesis, a quote, or a character JavaScript's \s matches. endsAtom(")") is true, endsAtom("a") is false.

**isControl**:
Whether a character is a control character, U+0000 to U+001F or U+007F. isControl(U+0001) is true.

**isPrintable**:
Whether a text is one printable ASCII character, U+0020 to U+007E. isPrintable("a") is true, a newline is not printable.

**stringStop**:
Where reading a string stops, from a place on: at the first quote no backslash escapes, at the first character no backslash escapes that isn't printable, or at the text's end. For "a\"b" from 1 it is 5.

**digitRunEnd**:
Where the run of decimal digits that starts at a place ends. In vdis%12%helper from 5 it is 7.

**markOf**:
The mark a segment starts with: t%, tdis%, vdis%, ctor%, impl&%, foreign_mod%, opaque%, closure% or anon_const%, or "" for none. markOf("t%io") is "t%".

**isNumberedMark**:
Whether a mark is one of a segment with no name that ends in its number: impl&%, foreign_mod%, opaque%, closure% or anon_const%.

**hexDigit**:
The value of one hexadecimal digit, in either case, or 16 for any other character. hexDigit("A") is 10, hexDigit("}") is 16.

**hexRunEnd**:
Where the run of hexadecimal digits that starts at a place ends. In \u{4A} from 3 it is 5.

**hexValue**:
The value of the hexadecimal digits between two places, read from the left; once it passes U+10FFFF the digits after it are left unread. For 4A it is 74.

**escapesFrom**:
The pieces and codes a string's escapes read as, from a place on: \\ a backslash, \n a newline, \u{…} the code of its digits; any other escape refuses the string, with no pieces.

**segmentsFrom**:
A text cut at each :: from the left, as split("::") cuts it. For t%io::read_input it is [t%io, read_input]; for :b it is [:b].

**joinSegments**:
The first n segments joined by ::. For [t%io, read_input] and 2 it is t%io::read_input.

**brace-delimited text**:
The text from a { outside every other to the } that brings the count of braces back to zero, where a quote inside braces opens a string, a brace in a string doesn't count and a backslash in it escapes the next character. It isn't checked to be JSON: the caller parses it. In a{"x":1}b it is {"x":1}.

**diagnostic candidates**:
The lines the probe hands to JSON.parse; support.ts keeps one as a diagnostic only when it parses and has a message and a level. Of a, {x} and  {y} they are {x}.

**opening marker lines**:
Lines, each trimmed, of three kinds: one that starts with //!; one that starts with /*! and every line after it through the first that holds */; and one that starts with #![ and every line after it until the count of [ minus ] since it falls to zero or below. Of //! doc, #![allow( and x)], all three.

**plain comment lines**:
Lines, each trimmed, that are empty or start with // but with neither //! nor ///. // note is one; /// doc is not, and it stops the scan.

**objectTextsFrom**:
The reading of the output from one character on, as a recursion: the brace depth, whether it is inside a string, and where the current object began. For a{"x":1}b it is [{"x":1}].

**functionLinesFrom**:
One line for each function's verdict, from a given one on: "  verified " or "  FAILED   " and the name. For f not verified it is ["  FAILED   f"].

**reportLinesFrom**:
Each report's header numbered from 1, "result 1: " and the header, followed by its functions' lines. For one report h with g verified it is ["result 1: h", "  verified g"].

**numberText**:
A number written in decimal, as JavaScript's template literal writes it. For 1 it is "1".

**jsonLinesFrom**:
The lines of the output cut at each newline that start with {, from one character on. For a, {x} and  {y} it is [{x}].

**bracketsFrom**:
The bracket depth after a line's characters from one on: [ adds one and ] takes one away. For #![a(b)] from 0 it is 0.

**movedLinesFrom**:
For each trimmed line from one on, whether it goes before verus!: inside a /*! comment, inside an inner attribute's brackets, or between such items; the first other line ends the list. For //! doc and fn f() it is [true].

**unit**:
One UTF-16 code unit of the file's text, as a one-unit string; mutants.ts passes text.split(""). An astral character such as 😀 is two units.

**opensAt**:
Whether a comment, a string or a LemmaScript //@ opens at an offset: specLineAt, lineCommentAt, blockOpenAt, tripleAt or quoteAt.

**specLineAt**:
Whether a LemmaScript //@ starts at an offset, in TypeScript only.

**lineCommentAt**:
Whether the language's line comment opens at an offset: -- in Lean, \* in TLA+, # in Python, // otherwise.

**blockOpenAt**:
Whether the language's block comment opens at an offset: /- in Lean, (* in TLA+ and F*, /* in C-like languages.

**blockCloseAt**:
Whether the language's block comment closes at an offset: -/ in Lean, *) in TLA+ and F*, */ otherwise.

**nests**:
Whether the language's block comments nest: Lean, TLA+ and F*.

**tripleAt**:
Whether a Python triple-quoted string opens at an offset, with """ or '''.

**quoteAt**:
Whether a one-line or template string opens at an offset: " anywhere, a backtick in C-like languages, and ' in Python, TypeScript and JavaScript or where it opens a char literal such as 'a' or '\n'.

**unitIs**:
Whether the unit at an offset, inside the text, is a given unit.

**blockRule**:
Where a block comment ends, read one unit at a time from a scan offset and a nesting depth: just past the close that brings the depth to 0, or the end. For /-/--/-/ in Lean from offset 2 at depth 1 it is 8.

**backslashesBefore**:
How many backslashes come just before an offset, no further back than a bound; an odd count escapes the unit.

**stopsAt**:
Whether a unit stops the string opened at a quote: the same quote, or a line break where the quote isn't a backtick.

**regexLanguage**:
Whether the language reads regular expressions: TypeScript and JavaScript.

**regexRule**:
Where a regular expression's body stops, read one unit at a time from a scan offset, in a [...] class or not: at its own / outside a class, at a line break, or at the end; the / that opened it is a regex's only when that stop is a /. For /a[/]b/ from offset 1 it is 6.

**wordUnitAt**:
Whether a unit is at an offset and is part of a name, a keyword or a number: anything but white space and ASCII punctuation other than $ and _.

**templateRule**:
Where a TypeScript or JavaScript template literal's text stops, read from a scan offset inside it: at its closing backtick, at the $ of the ${ that opens its next code, or past the end; a backslash takes the unit after it with it, so \${ opens nothing.

**templateStop**:
Just past the template text that stops at an offset: past its closing backtick or its ${, or the end.

**specAttributeBefore**:
Whether a C# " follows a spec attribute's name and (, with a [ or a , before the name, within the 60 units before it, as in [Requires("x > 0")].

**startsNothing**:
That a code point holds no double quote, starts no comment (/ then / or *) and starts no char literal.

**newlinesBeforeText**:
How many newlines the first n characters of a text hold.

**bracketDepth**:
The count of opening brackets ( [ { minus closing brackets ) ] } of code from one offset up to another. Example: for (a[b] from 0 to 5 it is 1.

**closesBracket**:
That a character is ), ] or }.

**closeRule**:
Just past the first closing bracket at which the bracket depth from an opening offset is 0, or the code's end. Example: in (a[b])c from 0 it is 6.

**isAsciiWordChar**:
That a character is one ASCII letter, digit or underscore.

**verusOpenRule**:
The offset of the { of a verus! macro whose name starts at an offset (not right after an ASCII letter, digit or underscore; spaces allowed around the !), or 0 when none starts there. Example: in verus! { from 0 it is 7.

**standInFrom**:
The text from a code point on with each identifier of its code that is one of the names replaced by that name's stand-in. Example: let é; with é's stand-in p0 is let p0;.

**readBackFrom**:
A text with each whole stand-in, entry by entry, read back as its name. Example: p0 x with p0 standing for é is é x.

**identifierAt**:
Whether the identifier regex [\p{ID_Start}_][\p{ID_Continue}]*, reading the code from a point on, finds an identifier that starts at a given code point.

**partEnd**:
The first code point from a point on that continues no identifier in the code, or the text's end.

**entryFrom**:
The first of the names that is a given run of code points, or how many names there are.

**samePointsFrom**:
Whether two runs of code points are equally long and the same from a point on.

**occursFrom**:
Whether a word's code points sit in a text at a given point.

**identifierPointAt**:
Whether a text's code point at an offset is one that can continue an identifier.

**attributeOpenRule**:
The offset of the [ of an attribute whose # is at an offset (#[ or #![, spaces allowed after # and !), or 0 when none starts there. Example: in # ! [x] from 0 it is 4.

**spaceChars**:
The 25 white space characters isSpace reads, as one text: space, tab, newline, carriage return, vertical tab, form feed, U+00A0, U+1680, U+2000 to U+200A, U+2028, U+2029, U+202F, U+205F, U+3000 and U+FEFF.

**isConfigKeyword**:
Whether a token is one of the 18 keywords the pinned TLC's configuration reader takes, such as INVARIANT or CHECK_DEADLOCK; Safe isn't one.

**isNameStart**:
Whether a text is one ASCII letter or underscore: _ is, 1 isn't.

**lineEnd**:
Where the line that starts at a position ends: the next line feed, or the text's end.

**isTrimmed**:
Whether a string is one of the 25 code units String.prototype.trim removes: tab, the line terminators, the spaces and the byte order mark. isTrimmed("\t") is true; isTrimmed("a") is false.

**trimmed**:
A text without the isTrimmed characters at its start and end, as String.prototype.trim gives it: trimmed(" a b ") is "a b".

**isMarked**:
Whether a line, trimmed, begins with the marker: isMarked("  WARNING: x", "WARNING:") is true.

**markedText**:
The trimmed text after the marker in a trimmed line: markedText("  WARNING:  x ", "WARNING:") is "x".

**keptFrom / keptTo**:
Where the text trim keeps starts and ends: the first kept character from an index, and just after the last kept character before one.

**markedFrom**:
The marked lines' trimmed texts after the marker, in order, from the line at an index on: markedFrom(["x", "WARNING: a"], "WARNING:", 0) is ["a"]. markedTexts is it from 0.

**driftedFrom**:
The names of the generated files that drift, in order, from the file at an index on. driftedNames is it from 0.

**drifts**:
Whether one generated file drifts: the project lacks it, or holds it with other text.

**isDotDotAt**:
Whether a `..` part starts at position k of a name: two dots with a / or the name's end on each side. It holds at 4 in bin/../x.

**isPlainPart**:
Whether a part is a plain name: not empty, . or .., with no / or \. krml.h is one.

**lacksFrom**:
Whether a string holds no given character from position k on; lacksFrom("a/b", "/", 2) holds.

**keptFrom**:
The parts of a name, between /s, that name something, from position k on; keptFrom("./a//b/.", 0, "") is [a, b].

**leanOverrides**:
The variables Lake reads, at the pinned Lean, to pick a toolchain or a program: LAKE_OVERRIDE_LEAN, LEAN, LEAN_SYSROOT, LAKE_HOME, ELAN, LEAN_CC, LEAN_AR and CURL.

**replacedName**:
Whether a variable named this in upper case gets the pinned toolchain's own value instead: PATH, ELAN_HOME, ELAN_TOOLCHAIN and the leanOverrides. replacedName("LEAN_CC") holds; replacedName("HOME") doesn't.

**isReleaseNumber**:
The specification of a bare release number: three runs of ASCII digits joined by dots, optionally -rc and a fourth run. isReleaseNumber("4.20.0-rc2") holds; isReleaseNumber("v4.20.0") doesn't.

**releaseNumberOf**:
The rule the tag rule asks: whether a version is a bare release number, decided with digitsEndOf's loops and proved equal to isReleaseNumber.

**digitsEnd**:
The recursive specification of where the run of ASCII digits in a text from a position ends: the position itself when no digit starts there. digitsEnd("4.20", 2) is 4.

**digitsEndOf**:
Where the run of ASCII digits from a position ends, read with a loop and proved equal to the recursive specification digitsEnd, so a long run of digits takes no stack.

**deriveWordAt**:
Whether the word derive starts at an index, with no ASCII letter, digit or _ right before or after it. deriveWordAt("#[derive(A)]", 2) is true.

**spacesEnd**:
The first index from a given one that holds no character JavaScript's \s matches, or the text's length. spacesEnd("a  b", 1) is 3.

**withoutSpaces**:
The characters of a stretch of text that aren't spaces, in order. withoutSpaces(" a :: b ", 0, 8) is a::b.

**lastPieceFrom**:
Where the last piece of a path starts, splitting it at :: from the left as split does. In a:::b it is 3, so the piece is :b.

**firstNonSpace**:
The first index of a stretch that holds no space, or the stretch's end. In " a " from 0 to 3 it is 1.

**spacesStart**:
Where the spaces that end a stretch start: just past its last character that isn't a space. In " a " from 0 to 3 it is 2.

**derivedContextAt**:
The digits of the syntax context the word automatically_derived at an index names, as contextFrom reads what follows it, or the empty text.

**contextFrom**:
What follows the word automatically_derived, read as rustc's record writes it, spaces, /*, digits, #, the context's digits, */ and ], as a state machine over characters; the context's digits, or the empty text.

**allDigits**:
Whether a text is one or more of the digits 0 to 9. allDigits("22") is true, allDigits("") is false.

**isLineEnd**:
Whether a one-character text ends a line for a regular expression's dot: a line feed, a carriage return, U+2028 or U+2029.

**countAtOrBefore**:
How many of the first n starts are at or before an offset. For starts 0, 5, 8, 16 and offset 9 it is 3.

**lengthsBefore**:
The sum of the first k lengths. For lengths 2, 3, 1, 2 and k = 3 it is 6.

**digitOf**:
A one-character text's value as a decimal digit, or -1. digitOf("7") is 7, digitOf("#") is -1.

**isPlainName**:
Whether every character of a name is one isNameChar allows. verus is plain; a name with a tab, a quote or é is not.

**isMarkId**:
Whether a string is an install's id: one or more characters isIdChar allows. 4e5f-6a is one; an empty string is not.

**countIn**:
How many of the first n keys are a key. countIn(["a", "b", "a"], "a", 3) is 2.

**globOrRenameAt**:
Whether a name stands at an offset of a use with no word character before it, followed by ::* or by ` as ` and an identifier no :: follows. globOrRenameAt("use r as x;", 4, "r") is true.

**wordRunEnd**:
Where the run of ASCII letters, digits and _ that starts at an offset ends. wordRunEnd("ab::c", 0) is 2.

**leavesFrom**:
How many paths a use tree names from an offset: one for each nonempty name that ends at a comma, a closing brace or the tree's end, where a } with no brace open ends the tree. leavesFrom("a::{b,c}", 0, 0, "") is 2.

**holdsBraceOrComma**:
Whether a text holds a {, a } or a comma, so that it is more than one path. holdsBraceOrComma("a::b") is false.

**pathsFrom**:
The paths a use tree names from an offset, as useTreePaths reads it: the prefix each open brace starts its names with, and the name read so far. pathsFrom("a::{b}", 0, [""], "") is ["a::b"].

**headsFrom**:
The item heads of masked code from an offset, as itemHeads reads them. headsFrom("fn f(){}", 0) is [0].

**itemPlace**:
Whether an offset of masked code is an item's place: the last character before it that isn't a space is none, a ;, a brace or ]. itemPlace("a; fn", 3) is true.

**sameEntry**:
Whether two archive entries match in name, kind, permission bits and bytes (a file's SHA-256, or a link's target).

**isNativeModuleName**:
Whether a name is packages/natives/pdd-kit-natives.<platform>.node, with no / in the platform; packages/natives/pdd-kit-natives.linux-x64-gnu.node is one.

**isNativeModule**:
Whether an entry is a file under a native module's name.

**moduleCount**:
How many of an archive's first n entries are native modules.

**isShippableEntry**:
Whether an entry is a file or a link, and a file wherever it is named as a native module.

**baseNameOf**:
The text after a path's last /, its file's own name: baseNameOf("a/b/LICENSE", 11) is LICENSE.

**isReleaseVersion**:
Whether the text has three decimal numbers separated by dots, with no leading zeros and an optional prerelease suffix. The suffix starts with a dash, then the dot-separated letters and digits that **identifiersFrom** accepts, as in 0.2.0-rc.1.

**isReleaseTag**:
Whether the tag is a bare version that **isReleaseVersion** accepts, other than 0.0.0. The release workflow accepts 0.0.1 and 0.2.0-rc.1, but only the installers also accept older tags such as v0.1.0-alpha.3.

**releaseTagOf**:
The helper returns the version text unchanged in the examples. The release scripts call **isReleaseTag** directly and refuse 0.0.0.

**isPrerelease**:
Whether the text contains a dash, as in 0.2.0-rc.1. This check alone does not tell whether the version is valid.

**isVersionNumber**:
Whether a text is ASCII digits with no leading 0 but in 0 itself.

**allDigitsTo**:
Whether a text's first n characters are ASCII digits.

**identifiersFrom**:
Whether a text goes on as prerelease identifiers: ASCII letters and digits in runs separated by single dots, none empty.

**isJobName**:
Whether a name is Local\pdd-kit-install-, then two runs of lower-case hexadecimal digits each followed by -, then exactly 16 more, and nothing after them: Local\pdd-kit-install-ab-cd-0123456789abcdef is one.

**jobNameFrom**:
Whether the rest of a job name from a position ends it well, given the hexadecimal digits of its part read so far: the volume, the file id, then the 16 random digits.

**maxSession**:
The largest session number Windows gives, 4294967295.

**digitsValueFrom**:
The number a run of decimal digits writes: "07" is 7.

**disagreementsFrom**:
How many verdicts from a given one on aren't agrees, by recursion. For agrees, disagrees, error, agrees from 0 it is 2.

**trace-end invariant**:
The trace spec's invariant that the recorded trace is unfinished, TraceUnfinished in McpRoots: TLC reporting it violated means some behavior took every recorded step.

**runEndFrom**:
The first position from a start whose character isn't of a class, or the text's end; for example the digits of "12. Pay" run to 2.

**inClass**:
Whether one character is of a class: in subsection-rules.ts 0 a decimal digit, 1 white space as \s reads it, 2 any character but a line end; in commit-link-rules.ts 0 [^/\s], 1 a scheme's character, 2 a hex digit, 3 an ASCII letter, 4 white space.

**numbered**:
Whether a heading reads as ^(\d+)\.\s+(.*)$, as "2. Pay" does and "2.Pay" doesn't.

**decimalOf**:
The decimal value of a text's first n digits; "02" is 2.

**kindEnds**:
Whether a fold's title goes on from a position as s?(?:\s+of\s+\S.*)?$ reads it: "s of Cart" does.

**titleEnds**:
Whether a fold's title goes on from a position as (?:\s+of\s+\S.*)?$ reads it: nothing, or " of Cart".

**sameIgnoringCase**:
Whether a text holds a lowercase word at a position, ASCII letters in either case; "MAILTO:" holds "mailto:".

**startsWithScheme**:
Whether a link opens with a URL scheme and its colon, as ^[a-z][a-z0-9+.-]*: reads it in any case; "https:" does, "1a:" doesn't.

**azureGitLink**:
Whether a link's host is dev.azure.com or ends in .dev.azure.com or .visualstudio.com and its path holds /_git/.

**isCommitName**:
Whether a text is 7 to 40 hexadecimal digits in either case, as 6b4e8c6 is.

**linkRef**:
The ref ^https?:\/\/[^/\s]+\/(?:[^\s]*?\/)?(?:-\/)?(?:blob|src|tree|raw)\/([^/\s]+)\/ captures, or "": main in https://github.com/o/r/blob/main/a.rs.

**treeWord**:
Whether a path part is blob, tree or raw in any case.

**isWord**:
Whether a path part is a given lowercase word in any case; "SRC" is src.

**dashFrom**:
The first position from a start of a path part that is -, or the number of parts; GitLab's /g/p/-/blob/... has it at 3.

**units**:
The text as an ASCII string, a character per UTF-16 code unit: each ASCII unit as itself, each other unit that JavaScript's \s reads as white space as a space, and each other unit as ~. An astral character such as 𝐱 is two units, ~~.

**spliceAt**:
Whether an offset is part of a line splice: a backslash just before a newline, or before a CR and a newline, or that newline or CR.

**names**:
A string of 0s and 1s, one per unit: 1 where a name character starts, by Unicode's XID_Continue, as mutants.ts reads it. For x //y it is 10001.

**wides**:
A string of 0s and 1s, one per unit: 1 where the character there takes two units, an astral character.

**unitAt**:
The unit at an offset, or the empty string past the text's end.

**flagAt**:
Whether a table of 0s and 1s holds a 1 at an offset; false past its end.

**skipRule**:
The first offset from a point that isn't white space, or the text's end. For two spaces and x from 0 it is 2.

**kindAt**:
The kind of what the scanner reads at an offset that isn't white space: comment, literal, word or punct. For x //y at offset 2 it is comment.

**endAt**:
Where what the scanner reads at an offset that isn't white space ends, by its kind. For x //y, a newline and z, at offset 2 it is 5, the newline.

**spaceAt**:
Whether the unit at an offset is ASCII white space, as a regex's \s reads it: tab, newline, vertical tab, form feed, CR or space.

**pairAt**:
Whether the units at an offset and the one after it are two given units, as / and / for a // comment.

**lineRule**:
Where a // comment that has reached an offset ends: at the first newline from it, which it leaves out, or at the text's end.

**quoteRule**:
Where a string or char literal opened by the quote at one offset ends, read from another: just past the first unescaped matching quote or newline, or at the text's end; a backslash skips the unit after it.

**nameRule**:
Where a name that has reached an offset ends: past each name character from there, a wide one taking two units.

**punctLength**:
How many units the punctuation at an offset takes: 4 for <==>, 3 for ==>, === and !==, 2 for ->, =>, ::, ==, !=, <=, >=, && and ||, and 1 otherwise.

**nameAt**:
A table over the units, a string of 0s and 1s: 1 where a name's character (Unicode's XID_Continue) starts, as lexRust reads it from Unicode.

**startAt**:
A table over the units, a string of 0s and 1s: 1 where a name can start, a _ or a character Unicode's XID_Start holds.

**wide**:
A table over the units, a string of 0s and 1s: 1 where the character takes two units, the high half of a surrogate pair.

**charRule**:
Where a char or byte literal whose ' is at an offset ends: an escape to its first unescaped ' or past its first newline, or one character of one or two units and a '; else the literal's start, where none opened.

**integerRule**:
Where a number's digit run ends: after 0b or 0o, after 0x with hex digits, else from the unit after its first digit. For 0x1F; from 0 it is 4.

**fractionRule**:
Where a number ends before any suffix, from the end of its digit run: past a fraction when a . follows that starts neither a range nor a name, else past an exponent, else there. For 1.5; from 1 it is 3.

**isDigitRun**:
Whether a unit goes on a number's digit run: a digit or _, and with hex a letter from a to f or A to F.

**nameEndsBefore**:
Whether a name's character ends just before an offset: the two units before it when they are one wide character, else the unit before it.

**blockEndFrom**:
Just past the */ that brings a block comment's nesting depth to 0, reading from an offset, or the end; /* adds one. For /*/**/*/x from 2 at depth 1 it is 8.

**literalRule**:
Where the literal that starts at an offset ends, or the offset itself when none starts there or a name's character ends just before it.

**rawHashStart**:
Where a raw string's #s start after r, br or cr at an offset, or the offset itself when none of them is there.

**hashesFrom**:
How many #s follow one another from an offset on.

**allHashes**:
Whether the given number of units from an offset on are all #.

**rawCloseFrom**:
Just past the first quote and the given number of #s from an offset on, or the end.

**quoteWidth**:
How many units the quote that opens a string, byte or C string, or char or byte literal takes: 2 for b", c" and b', 1 for " and ', else 0.

**quotedEndFrom**:
Just past the first quote from an offset on that no backslash escapes, or, unless lines, just past the first newline; or the end. A backslash takes the next unit with it.

**lifetimeRule**:
Where the lifetime or label that starts at an offset ends: a ' and a run of name's characters, from 3 units on after r# and a name's character, else from 1; or the offset itself.

**nameEndFrom**:
Just past the run of name's characters from an offset, stepping two units over a wide one, or the offset itself when none is there.

**numberRule**:
Where the number that starts at an offset ends, or the offset itself when no digit is there: digit run, fraction, exponent, and a name after them as its suffix.

**exponentRule**:
Where an exponent whose e or E is at an offset ends: past a + or - if one follows, and the digits and _s after it.

**digitsEndFrom**:
The end of the run of units from an offset on that isDigitRun takes.

**trimmedOf**:
A text without the whitespace at its start and its end, as JavaScript's trim gives it: trimmedOf(" a b ") is "a b".

**spacesStartFrom**:
The position where the whitespace just before a given position starts: spacesStartFrom("ab  ", 4) is 2.

**ofKind**:
Whether a one-character text is of kind 0 (whitespace), 1 (any other character) or 2 (an ASCII letter, digit or underscore).

**isCapital**:
Whether a text is one ASCII capital letter.

**afterMarker**:
A trimmed comment's text after LemmaScript's prefix: afterMarker("//@ ensures x", "//@ ") is "ensures x".

**firstWord**:
A text up to its first whitespace character, or all of it: firstWord("ensures x") is "ensures".

**closingFrom**:
Where the text inside an open parenthesis ends: the position of the ) that closes it, counting nested pairs, or the text's end.

**macroCallAt**:
Whether a clause macro's call starts at a position: its name starts a word there, no dot is before it, and only whitespace comes between it and a (.

**palClausesFrom**:
The PAL clauses from a position on: the text inside the parentheses of each clause macro's call, in order.

**verbatimCloseFrom**:
Where a verbatim C# string's text ends: at the first quote no second quote follows, or else at the last pair of quotes; the text's length when neither comes.

**plainCloseFrom**:
Where a plain C# string's text ends: at the first quote no backslash escapes, or the text's length when it never ends or a backslash comes before a line end.

**csharpStringsFrom**:
The C# string literals from a position on, a verbatim string tried first at each position, each with its text as written: for @"a""b" the verbatim a""b.

**unpairedFrom**:
A verbatim string's text with each pair of quotes, taken from the left, read as one quote: a"""" becomes a"".

**attributeNameOf**:
An attribute's name without the whitespace around it, then without the namespace and a dot before it, then without Attribute at its end: PalLang.RequiresAttribute is Requires.

**isTypeNameOf**:
Whether a receiver, trimmed, is a type's name: a capital letter, then only word characters, as Specs is and s is not.

**boldFrom**:
The bold texts from a position on: each text between ** and ** with no * inside, as **g** gives g.

**codeFrom**:
The code spans from a position on: each text between backticks that holds at least one character.

**wordFrom**:
Whether a name is in a code span, at a position from a given one on, as a whole word: no word character just before it or after it, as len is in len(x) and not in length.

**anyWordFrom**:
Whether one of a list of code spans, from a given one on, holds a name as a whole word.

**explainedFrom**:
Whether one of the Glossary's terms, from a given one on, explains a name: shows it as a whole word in code, or is the name itself, trimmed.

**unexplainedFrom**:
The positions of the called names, from a given one on, of each name at its first call that no Glossary term explains: for f, g, f, h with the term `g`, 0 and 3.

**isCommandWord**:
Whether a word names one of pdd-kit's five commands, tool, mcp, setup, uninstall and help, exactly as written: isCommandWord("uninstall") is true and isCommandWord("Uninstall") is false.

**firstPlaces**:
A list's first n names with each name kept at its first place only, in order: firstPlaces of A, B, A, C at 4 is A, B, C. It reads only the first n names, and requires n to be at most the list's length.

**claim**:
kiroPending or ampPending in setup's record: saved before a Kiro CLI or Amp command runs and dropped when it returns, so a run stopped in between leaves an item no one can tell is setup's.

**named**:
Left in place by a run whose output gives the one command that removes it, such as `kiro-cli powers uninstall pdd-kit`.

**headerFrom**:
The index of the first line, from a given index on, that is the table's header once trimmed, or -1 when no such line is left: headerFrom(["[package]", " [dependencies] "], "dependencies", 0) is 1.

**tableEndFrom**:
The index of the first line, from a given index on, whose first character other than white space is [, or the number of lines when there is none: on ["[dependencies]", "vstd = ...", "  [lints]"] from 1 it is 2.

**lineHas**:
Whether one manifest line passes a test for a key, as the old regular expressions read it: sets the key ("vstd = {...}"), sets it to true, sets it to true with only white space after it, or holds it anywhere. lineHas("verify = true # on", "trueLine", "verify", "") is false.

**lineKind**:
How a trimmed Gherkin line reads: comment (it starts with #), tags (with @), feature (with Feature:), scenario (with a scenario keyword and no line break after it), or other. lineKind of "@a @test" is tags.

**trimmedStart**:
Where a stretch of text starts once its leading spaces are cut: the first place from from up to to that is not a space, or to. trimmedStart("  a", 0, 3) is 2.

**trimmedEnd**:
Where a stretch of text ends once its trailing spaces are cut. trimmedEnd("a  ", 0, 3) is 1.

**holdsAt**:
Whether a text holds a word at a place. `holdsAt("[a](x)", 2, "](")` is true.

**holdsWithin**:
Whether a line from at to end starts with a word that fits inside it. holdsWithin("Example:", 0, 8, "Example:") is true; with end 7 it is false.

**lineBreakAt**:
The first place from from up to to that holds a line break, or to. lineBreakAt("a\rb", 0, 3) is 1.

**scenarioKeyword**:
How long the scenario keyword and colon a line opens with are: 9 for Scenario:, 17 for Scenario Outline:, 18 for Scenario Template:, 8 for Example:, and 0 for none.

**titleOf**:
A scenario's title: what follows its keyword on the trimmed line, its leading spaces left out. The title of "Scenario:  keeps" is "keeps".

**tagsFrom**:
The tags of a tag line read one character at a time: each run of characters between spaces, less one leading @. The tags of "@a @b" are a and b.

**GherkinScenarios**:
A Gherkin block's scenarios as three lists, one place per scenario: the titles, all its tags (its Feature's, then its own), and its own tags.

**scenariosFrom**:
A Gherkin block's scenarios read line by line, carrying the last Feature's tags and the tags written since the last line that wasn't blank, a comment or a tag line.

**noScenarios**:
No scenario: three empty lists.

**isEvidenceTag**:
Whether a tag is one a scenario's evidence is written with: test, a status (proved, checked, refuted, planned, passed, failed), an empirical kind (unit, integration, property, differential) or a computer use tool (agent-browser, agent-desktop, herdr, tmux).

**namesFrom**:
A list of tags with the evidence tags left out, in order. namesFrom(["test", "x"], 0, []) is ["x"].

**endsTarget**:
Whether a character ends a link's target: a ), a # or a space.

**targetEnd**:
The first place from a place on that ends a link's target, or the text's end. targetEnd("x.ts#L1", 0) is 4.

**targetsFrom**:
The link targets of a text read from a place on: after each ](, the characters up to the first ), # or space, when there is at least one.

**settledOutcome**:
Whether an outcome is one a check gives the same way however many run beside it: killed, survived or unviable. The cache keeps only these, and only the others run again alone.

**last look**:
The run's signal.throwIfAborted() once its checks and alone-reruns have ended, before it writes its report: a cancel before it fails the run.

**published**:
A survivor's stop is published when record, after writing its outcome to the cache, moves stopAt to it and stops the later running mutants.

**isRustName**:
Whether a name ends in .rs: true for src/lib.rs and .rs, false for src/a.rsx and rs.

**isSkippedName**:
Whether a name is one the crate walk skips: .git, target, node_modules or .lake, exactly.

**rustFrom**:
The names that end in .rs among a list from an index on, in order with repeats: rustFrom(["a.rs", "b", "a.rs"], 0) is ["a.rs", "a.rs"].

**isTlaName**:
Whether an argument names a TLA+ module: it ends in .tla, as Spec.tla does and Spec.tlax doesn't.

**isOptionWord**:
Whether an argument is an option: it starts with --, as --out does.

**isOptionOrValue**:
Whether the argument at a position is the option, such as --config, or the value right after one, such as MC.cfg in --config MC.cfg.

**optionsFrom**:
The arguments from a position on that TLC gets, in order: each but the option, the value after one, and the spec. From -workers 4 --config MC.cfg Spec.tla, with the spec Spec.tla, it is -workers 4.

**configFolder**:
The folder right below a root that a path names, read from the text alone: models/tla/Handshake for models/tla/Handshake/MC.cfg under models/tla, and empty for models/tla/Spec.tla.

**foldersFrom**:
The list of folders a list grows to from a path on: each path's folder under the root, then under the legacy root, added when not empty and not in the list yet. From [] and the paths models/tla/B/B.tla, verified/tla/Old/X.tla, models/tla/B/MC.cfg, it is models/tla/B, verified/tla/Old.

**atLeastFrom**:
Whether one version is at least another, compared a dot-separated field at a time from field k: false at an unreadable field it reaches, else the first differing field decides, else true.

**fieldAt**:
Field k of a version as a number: 0 when there is no such field, -1 when it holds anything but digits; fieldAt("2.38", 1) is 38.

**fieldStart**:
Where field k of a version starts: just after its k-th dot, or past the end when it has fewer dots. fieldStart("2.38", 1) is 2.

**fieldEnd**:
Where the field that starts at an index ends: at the next dot, or at the end of the version. fieldEnd("2.38", 2) is 4.

**fieldFrom**:
The number the digits of a field make, read from an index to the field's end: -1 when it holds anything but digits. fieldFrom("2.38", 2, 0) is 38.

**digitValue**:
The value of one ASCII digit, 0 to 9, or -1 for any other character. digitValue("7") is 7.

**readField**:
The loop glibcAtLeast runs to read the field at an offset: equal to fieldFrom there, or 0 past the end, so readField("2.38", 2) is 38.

**nextStart**:
The loop glibcAtLeast runs to find where the next field starts: one past the end of the field at an offset, so nextStart("2.38", 0) is 2.

**isPortableChar**:
Whether one character may be in a portable name: a lowercase ASCII letter, a digit, ., _, - or +. isPortableChar("a") is true, and isPortableChar("A") is false.

**isDeviceStem**:
Whether the part of a name before its first dot is one of Windows' device names, in any case: CON, PRN, AUX, NUL, COM0 to COM9 or LPT0 to LPT9. isDeviceStem("nul") and isDeviceStem("COM1") are true, isDeviceStem("com10") is false.

**stemOf**:
The part of a name before its first dot, or all of it when it has none. stemOf("nul.txt") is nul.

**isLetter**:
Whether one character is a given letter in either case. isLetter("c", "C", "c") is true.

**piecesFrom**:
How JavaScript splits a text at each line feed: the pieces between them, in order. For a, LF, b it is a and b.

**withoutReturn**:
A piece without the one carriage return it ends with, or the piece itself.

**spaceFreeFrom**:
Whether a text from an offset on holds no character JavaScript's \s reads as a space.

**isJsSpace**:
Whether one character is one JavaScript's \s reads as a space: tab, line feed, vertical tab, form feed, carriage return, space, and the Unicode spaces \s lists.

**errorCount**:
How many errors a line says F* reported, in its own forms: 1, the count of N errors were, 0 for every condition discharged, and -1 for any other line.

**isManyErrorsLine**:
Whether a line is a count and then " errors were reported (see above)", the count being F*'s for 2 errors or more.

**isManyCount**:
Whether digits are a count F* writes as N errors were: 2 to 9, or 2 to 15 digits with no leading zero.

**digitsFrom**:
Whether a text from an offset on is all decimal digits.

**valueFrom**:
The number the decimal digits of a text make. For 15 it is 15.

**verifiedFrom**:
The report's lines for a list of verified modules and interfaces, in order.

**notesFrom**:
The report's lines for a list of issues, each issue's line in order, leaving out the issues that have none.

**verifiedLine**:
The report's line for one module or interface F* verified: F* says: Verified module: M, or i'face (or impl+i'face) for an interface.

**unreadNote**:
The report's line for how many lines F* printed that the reader couldn't read.

**unchecked mark**:
Something that leaves a run unproved even when TLC completed: a simulation or depth-first search, a timeout, an exit other than 0, temporal properties checked under symmetry, or a configuration that checks nothing.

**complete run**:
A run whose output has the completion line and a final count with 0 states left on its queue, and that has no unchecked mark.

**textAt**:
The text of the token at an index, or "" past the last token. textAt of annotate ( at 1 is "(".

**valueAt**:
The value at an index of the decoded string literals, or "" past their end.

**stringsFrom**:
The values of the string literals from an index on, adjacent ones joined as the compiler joins them. For "pal-" "ensures" it is pal-ensures.

**isPalValue**:
Whether an annotation's string is one PAL reads: it starts with pal-. isPalValue("pal-requires") is true, isPalValue("hot") false.

**palValue**:
The recursive statement of the PAL annotation at an index: its joined string, or "" when none is there.

**isAnchorWordChar**:
Whether a character may be in an anchor name's word: an ASCII letter, digit or underscore.

**isAnchorDigit**:
Whether a character is one of the ASCII digits 0 to 9.

**strippedFrom**:
The recursive statement of the stripping plan from an index on: each token outside every PAL annotation group and PAL statement, and each PAL statement's first index.

**statementEnd**:
Where the PAL statement ({ __attribute__((annotate("pal-assert" or "pal-ghost-stmt", ...))) {} }) starting at an index ends, at its last ), or 0 when none starts there.

**gnuGroupEnd**:
Where a GNU attribute group __attribute__((...)) starting at an index ends when its list holds only PAL annotations, or 0 otherwise.

**c23GroupEnd**:
Where a C23 attribute group [[clang::annotate(...)]] starting at an index ends when its list holds only PAL annotations, past the anchor function after it when one follows, or 0 otherwise.

**palListFrom**:
Whether an attribute list holds only PAL annotations, each item closed inside the list and separated by commas.

**closeFrom**:
The index of the bracket that closes the ones open at an index, counting every kind of bracket alike, or 0 when none does.

**anchorFollows**:
Whether pal.h's anchor function, void __pal_<word>_anchor_<digits> ( void ) { }, follows an index.

**entryOf**:
The plan entry for an index: the index itself.

**joinedTexts**:
The texts of the tokens in a stretch, joined by single spaces; "" for an empty stretch.

**isArchiveUrl**:
Whether a URL starts https:// or file://, as written: https://example.org/tool.zip is one, HTTPS://… and http://… aren't.

**isAsciiLetter**:
Whether a text is one ASCII letter: "C" and "c" are, "1" isn't, so C: names a drive and 1: doesn't.

**breaksAt**:
Whether the character at a place breaks the rule for a path inside a folder: a backslash, a slash that starts or ends the path or doubles another, or the first dot of a whole .. part. In opt/.. it holds at 4.

**isLastPart**:
Whether a name is the part of a full name after its last dot, or the whole full name when it has none. isLastPart("Loans.spot_renew", "spot_renew") is true.

**commentsAbove**:
The comment and attribute lines right above a line, read upward and joined: a block comment up to the line that opens it, line comments and attributes, stopping at the first other line. For ["fn other() {}", "// a", "// b"] it is "// b// a".

**holdsOne**:
Whether a text holds one of several marks anywhere in it. holdsOne("// pdd_spot: x", ["pdd_spot"]) is true.

**startsWithOne**:
Whether a text starts with one of several marks, such as a comment syntax's line starts. startsWithOne("// pdd_spot: renews", ["#[", "//"]) is true.

**endsWithOne**:
Whether a text ends with one of several marks, each no longer than the text, such as the ends of a block comment. endsWithOne("/", ["*/"]) is false: */ is longer than /.

**matchesPin**:
Whether a file is the pinned one: its SHA-256 could be read and is the pin exactly. matchesPin(true, "ab", "ab") is true; matchesPin(false, "", "") is false.

**verifiedDownloadLines**:
The four sh lines that download to a .part file, read its SHA-256, remove it and exit 1 unless it is the pin, and move it to the destination.

**pinnedInstallLines**:
set -eu, the four download lines, then the lines that follow, such as unpacking the download.

**cut output**:
Output a command printed that pdd-kit didn't keep: stdout past its limit, or stderr before its last 8000 characters.

**excerpt**:
What a failed command's trimmed stderr shows after its exit code: nothing, the whole stderr after ": ", or its last characters after a note saying how many, such as " (stderr cut to its last 500 characters): ...".

**escape names**:
The names whose every use in F* or Pulse is an escape hatch: admit, admitted, admit_termination, admit1, admit_all, admit_dump, admit_dump_t, tadmit, tadmit_t, magic, unsafe_coerce, _assume, assume, assume_, stt_admit and as_atomic.

**solver override names**:
check_with, set_vconfig, z3smtopt, z3cliopt and set_options: names that hand the solver options of their own from inside a module.

**solver tuning options**:
z3rlimit, z3rlimit_factor, z3seed, fuel, ifuel, initial_fuel, max_fuel, initial_ifuel, max_ifuel, z3refresh and split_queries: options that only tune the solver or unfolding and admit nothing.

**isHiddenChar**:
Whether a character makes a line read differently from how it renders: a bidirectional control such as U+202E, or white space outside ASCII such as the no-break space U+00A0; a vertical tab, ASCII white space, isn't one.

**marksFrom**:
The marks of the units from an offset on, as the steps from there read them: the step's marks, then marksFrom where the step ends. marksFrom from 0 is the whole text's marks.

**stepRule**:
One step of the reading from an offset: F*'s longest token there, a comment blanked to its close (nested ones included), a string's body blanked to its closing quote, or a token marked as code; and where the next step starts.

**bodyRule**:
Where a string's body, read from an offset, ends: at its closing quote, an escape and a backslash before a line break read whole, or at the limit.

**plain character**:
A character a shell reads as itself in an argument: an ASCII letter or digit, or one of _@%+=:,./-, such as - in a-b.

**readArgument**:
What a POSIX shell reads from one argument, as quote removal does: 'it'\''s' reads as it's, and $x fails.

**quotedBody**:
The inside of a word as shQuote writes it, each ' as '\'': for it's, it'\''s.

**word frame**:
A command, the top level or inside $(…) or (…), where the shell reads words, as opposed to quotes, a comment or an expansion.

**bytesBefore**:
Whether one name's UTF-8 bytes sort before another's from a byte on: at the first byte where they differ the first's is smaller, or it runs out first. [66] sorts before [97].

**staysInside**:
Whether a link's target, read a part at a time from the link's folder, never climbs above the root: a `..` at the root leaves it. From depth 1, ../b stays; from depth 0, ../b leaves.

**roots/list**:
The MCP request the server sends the client to learn the folders it may search; the client answers with its roots.

**fence**:
The real paths of the folders the latest roots/list answer listed; every search of a client with roots stays inside them.

**HasLatestAnswer**:
The client's first answer to the newest roots/list request came while that request's 5-second wait still ran.

**AtMostOneResponse**:
No call ever has two responses written, and a call whose cancellation the server read before it finished has none.

**EveryCallAnswered**:
Every call the server read eventually has a response written, or its cancellation read before it finished.

**StartsWithLatestAnswer**:
A search that starts for a client with roots names a target in the latest answer, on a path the admitting check read as inside or missing inside, and runs with exactly that answer's folders.

**PathKinds**:
The seven ways a path check can read a path named in a folder: inside, missingInside, outside (through a link that leaves the folders), missingUnderOutsideLink, danglingToOutside, danglingToInside (through a link whose target doesn't exist) and loop. Only inside and missingInside have a real path in the folder.

**admKind**:
The way the check that admitted a call read its path.

**FenceFollowsLatestAnswer**:
The fence and the workspace change only at initialize, when a new roots/list request empties the fence, or to the latest answer's folders and one of them (or the start folder) as workspace.

**workspace**:
The folder relative paths resolve from: the first usable folder of the latest roots/list answer, or the folder the server started in.

**LatestWorkspaces**:
The workspaces the latest answer allows: its folders, or the start folder when it lists none.

**cancelRead**:
The server read the call's notifications/cancelled while it still tracked the call, before the call finished.

**versionsFrom**:
The versions readelf's text names from index i on, in order: each `Name: GLIBC_` followed by a version that versionEnd reads; versionsFrom("Name: GLIBC_2.17", 0) is ["2.17"].

**versionEnd / versionEndFrom**:
Where the version after `GLIBC_` ends, read as the regular expression `[0-9]+(?:\.[0-9]+)+\b` reads it, or -1 when none is there.

**readableFrom**:
Whether every character of a string from index k on is an ASCII digit or a dot, so every field of it reads as a number; readableFrom("2.38", 0) is true.

**isDigit / isWordChar**:
One ASCII digit, and one character a regular expression's \b counts as part of a word (an ASCII letter, digit or _).

**fieldAt / fieldStart / fieldEnd / fieldFrom / digitValue**:
Field k of a version as a number (0 when absent, -1 when not digits), and the pieces it is made of; fieldAt("2.38", 1) is 38.

**machineOf**:
An ELF header's machine field from the bytes at offsets 18 and 19, big-endian when EI_DATA is 2 and little-endian otherwise; machineOf(1, 62, 0) is 62.

**u16**:
The 16-bit little-endian number at a place in an array of bytes, or 0 when the array doesn't hold both its bytes. u16([5, 1], 0) is 261.

**u32**:
The 32-bit little-endian number at a place in an array of bytes, or 0 when the array doesn't hold all four. The end record's signature reads as u32 101010256.

**u64**:
The 64-bit little-endian number at a place in an array of bytes: its low 32 bits, then its high 32 bits, each by u32.

**exact**:
Whether a 64-bit field is below 2^53, which Node holds exactly: its high 32 bits are below 2^21.

**endsAt**:
Whether an end record starts at a place in the file's last bytes: its signature PK\5\6 there, and its comment ending exactly at the end.

**lastEndFrom**:
Where the last end record starts, looking from a comment of some length upward; the tail's length when there is none.

**oneDisk**:
Whether an end record is for one disk: both its disk numbers 0, and its count on this disk the whole count.

**locatorBefore**:
Whether a ZIP64 locator's signature, PK\6\7, stands in the 20 bytes right before an end record.

**locatorOk**:
Whether the ZIP64 locator before an end record names the ZIP64 end record on disk 0 of 1, at an offset below 2^53.

**endSaturated**:
Whether an end record leaves its count (0xffff), its directory's size or its start (0xffffffff) to ZIP64.

**headerLength**:
How many bytes a central directory header takes: 46, then its name, its extra field and its comment.

**extraStart**:
Where a header's extra field starts: right after its name.

**extraEnd**:
Where a header's extra field ends.

**blockAfter**:
Where the extra-field block after one starts: past its 4 bytes of id and length, and the bytes its length counts. A block at 0 of length 16 is followed by one at 20.

**zip64BlockFrom**:
Where the first ZIP64 block (id 1) starts among an extra field's blocks, or the field's end when a block runs past it first or none is ZIP64.

**zip64BlockOf**:
Where a header's own ZIP64 block starts: zip64BlockFrom over its extra field.

**sizeSaturated**:
Whether a header leaves its size, at 0xffffffff, to ZIP64.

**compressedSaturated**:
Whether a header leaves its compressed size, at 0xffffffff, to ZIP64.

**localSaturated**:
Whether a header leaves its local header offset, at 0xffffffff, to ZIP64.

**zip64Needs**:
How many of its size, compressed size and offset a header leaves to ZIP64: 0 to 3.

**compressedSlot**:
Where a header's compressed size stands in its ZIP64 block: 4 bytes in, after the size when the size is there too.

**localSlot**:
Where a header's offset stands in its ZIP64 block: after the sizes there.

**headerOkWith**:
Whether a header is one this reader takes, with its ZIP64 block at a given place: its signature PK\1\2, lying in the directory whole, on disk 0, and with the block inside its extra field holding 8 bytes for each value it leaves at 0xffffffff, the compressed size and offset below 2^53.

**headerOk**:
Whether a header is one this reader takes, with its own ZIP64 block (headerOkWith at zip64BlockOf).

**compressedWith**:
A header's compressed size: from its ZIP64 block when it leaves it there, else its own field.

**localWith**:
A header's local header offset: from its ZIP64 block when it leaves it there, else its own field.

**headerEnd**:
Where the central directory header after one starts: past its 46 bytes, its name, its extra field and its comment.

**headerAt**:
Where the kth header starts, each one right after the one before it.

**headersFrom**:
Whether some number of headers this reader takes stand one after another from a place, the last ending exactly where the directory does.

**localHeaderAt**:
Whether the kth 30-byte local header starts with its signature, PK\3\4.

**dataStartOf**:
Where an entry's compressed bytes start: its offset, then 30 bytes of local header, then the name and extra field that header counts.

**spanEndOf**:
Where an entry's bytes end: its compressed size past where its data starts.

**endBefore**:
Where the entry before an entry ends, or 0 for the first: no entry's bytes start before it.

**entryFits**:
Whether an entry lies where it may: PK\3\4 at its local header, a compressed size of 0 or more, starting no earlier than the entry before it ends, and ending by the directory.

**code**:
Node's error.code of the failed link, such as "EPERM"; writeNewFile passes "" when the error has none.

**ridesFirst**:
Whether a file rides in part 1 outside the budget: pdd-kit-build.json, and every path under licenses/. ridesFirst("licenses/LICENSE") is true; ridesFirst("licenses") is false.

**partsFrom**:
The split's rule, file by file from one place on: a file that rides first goes in part 0; a file that would take a part holding a file past the budget starts the next part; any other joins the part. Sizes [3, 3, 3] at a budget of 6 give [0, 0, 1].

**partBytes**:
The bytes of one part: the sizes of the files that split by size and that the parts put in it. For [3, 3, 100] with a license last, all in part 0, part 0's bytes are 6.

**partFrom**:
One element of partsFrom, read behind a guard: the part the split's rule gives the file j places after the one at i, or 0 past the end. partFrom of [3, 3, 3] at a budget of 6, from 0, at 2 is 1.

**marked**:
Whether a module's flag is set, by its number; a number outside the flags is not. marked([false, true], 1) is true; marked([true], 1) is false.

**needsDone**:
Whether each need a module has on the library is checked. In the diamond, D's needs are B and C, so needsDone is true once A, B and C are checked.

**fileBefore**:
Whether any of the first n places printed a file: true for the first two of a.c:3 and a place with nothing printed.

**lastFile**:
The file the last of the first n places that printed one printed, "" when none did: a.c for the first two of a.c:3 and a place with nothing printed.

**lineBefore**:
Whether any of the first n places printed a line.

**lastLine**:
The line the last of the first n places that printed one printed, 0 when none did: 5 after line 5 and then b.h alone.

**samplePlaces**:
The four places the spots read: a.c:3 at 10, nothing at 20, line 5 at 30, b.h at 40.

**kinds**:
One number per line of the reading, as lineOf reads it: kinds are 0 blank, 1 not JSON, 2 a header, 3 a command, 4 the count, 5 an error, 6 any other JSON; any other number reads as 6.

**unread**:
The lines the reader can't place, by index; the LemmaScript trust account refuses a reading with any, rather than guess where a command starts or ends.

**positionRead**:
Whether a line and a character are a position palcs writes: both 0 or more, since palcs's positions are 0-based. positionRead(0, 0) is true; positionRead(0, -1) is false.

**entryRead**:
Whether an entry places a construct: its shape checks passed (shaped), and its range starts and ends at positions palcs writes. An entry ending at line -1 is not read.

**readBefore**:
How many of the first n entries place a construct. For the sample (read, not, not), it is 0, 1, 1, 1 for n from 0 to 3; it is a read entry's record slot and takes an unread entry k to its index slot k - readBefore(entries, k).

**JobSystem**:
The Windows calls of an install's jobs and sessions, one method each, with what is assumed of each call as its contract; the native module implements it.

**complete**:
Whether a read of a job's process list wrote every process the job had at that read: it succeeded and wrote at least NumberOfAssignedProcesses ids.

**more_room**:
The room the next read gets: twice the room, or room for every process the job has when that is more, e.g. 64 with 300 processes gives 300.

**limited**:
Whether a job has KILL_ON_JOB_CLOSE, so every process in it is killed once no handle of it is open.

**member**:
Whether a process handle names a process that is in a job, as Windows has it now. IsProcessInJob's answer true is assumed to mean it is, so ends takes a process to be ended only then.

**job_named**:
Whether a job of a name is there, as Windows has it now: some process holds a handle of it. OpenJobObjectW's ERROR_FILE_NOT_FOUND is assumed to mean it isn't.

**session_exists**:
Whether a Windows session has an id, as Windows has it now. WTSQuerySessionInformationW's ERROR_CTX_WINSTATION_NOT_FOUND is assumed to mean none has.

**opened_pids**:
The process ids OpenProcess has been called with, in order. end_each adds each id of the list it is given, once each, in the list's order: ids 4 and 9 make it end with 4, 9.

**CommandJobSystem**:
The Windows calls of the commands' jobs, one method each, with what is assumed of each call as its contract; the native module implements it.

**CommandJobs**:
The commands' jobs one Node process has open, by the id JavaScript holds: each job's handle, in U90's JobTable, and the handles of the processes kept beside it.

**kills_on_close**:
Whether a job has KILL_ON_JOB_CLOSE, so every process in it is ended once its last handle closes.

**holds**:
Whether a process is in a job, as Windows has it now.

**count**:
How many processes a job holds, as Windows has it now: QueryInformationJobObject's ActiveProcesses.

**runs**:
Whether a process handle names a process that still runs: a zero wait on it times out.

**ended**:
The process handles TerminateProcess has been called with, in order: ending job 7 with 51 and 52 kept beside it makes it end with 51, 52.

**kept**:
The handles of the processes kept beside each job open here, by its id: those the command started before its job held it, which Windows wouldn't put in the job.

**running_count**:
How many handles of a list name a process that still runs: 1 for 51 and 52 when only 52 runs.

**issued**:
The id the next job opened here gets; every id given so far is below it.

**wf**:
Whether the jobs are as their functions keep them: the table is, and each job open here, and no other, has its kept processes.

**valueIn**:
The value a manifest's [header] section gives key, as scanFrom reads the lines from the first: the last such section's last line setting it, or none. valueIn(["[a]", "x = \"1\"", "[a]", "x = \"2\""], "a", "x") is found, 2.

**scanFrom**:
valueIn's reading from line i on, given whether the lines before were in a [header] section and what that section set key to so far: a [header] line opens a section afresh, another header closes it, and a key line in it sets the value.

**renamedIn**:
The name the manifest gives a component: what the to line of its renames section, such as [renames.rustfmt], says, else the name itself. With [renames.rustfmt] to = "rustfmt-preview", renamedIn(lines, "rustfmt") is rustfmt-preview.

**sectionOf**:
The header of a component's section on a target: sectionOf("rustc", "x86_64-unknown-linux-gnu") is pkg.rustc.target.x86_64-unknown-linux-gnu.

**availableIn**:
Whether a section says available = true.

**urlIn**:
The URL a section gives its archive: its xz_url when it has one, else its url, else "".

**hashIn**:
The SHA-256 a section gives its archive: its xz_hash when it has one, else its hash, else "".

**listedIn**:
Whether a section lists its archive: available, with a URL that isn't empty and a SHA-256 of 64 lowercase hex digits.

**needName**:
The k-th component the toolchain needs, from 0: rustc, cargo, rust-std, rust-src, then rustfmt and clippy by the names the manifest renames them to.

**needTarget**:
The target the k-th component is needed for: "*", quoted as the manifest writes it, for rust-src (k = 3), else the platform's triple.

**headerOf**:
The header of a [header] line, at least one character, with spaces, tabs and a carriage return after the ] allowed; "" for any other line. headerOf("[pkg.a] ") is pkg.a.

**keyOf**:
The key a key = "value" or key = true|false line sets, of lowercase letters and _; "" for any other line. keyOf("url = \"u\"") is url.

**valueOf**:
The value a line keyOf takes sets its key to: the text between the quotes, or true or false. valueOf("url = \"u\"\r") is u.

**entriesFrom**:
The listing read from one character on, as the reader is held to read it. entriesFrom("a||b|", "|", 0, "", 0, [], []) gives records ["a", "b"], empties [2] and rest "".

**sdkListingFrom**:
A dotnet --list-sdks listing read from one character on, a line at each line feed and the last line at its end. On "8.0.100 [x]\n" from 0 it gives records ["8.0.100"] and nothing unread.

**withLine**:
A listing with one more line read: left out when it trims to nothing, else its version, or the trimmed line unread. withLine of an empty listing and " hi " gives unread ["hi"].

**sdkVersionSpec**:
The version a line names when it is <version> [<folder>], as /^(\S+) \[.+\]$/ reads it, else "". sdkVersionSpec("8.0.100 [x]") is "8.0.100".

**firstSpace**:
Where a line's first white space from a place on is, or its length. firstSpace("8.0 [x]", 0) is 3.

**noLineEnd**:
Whether no character between two places of a line ends a line. noLineEnd("a\rb", 0, 3) is false.

**firstKept**:
Where a text's first character from a place on that trim keeps is, or its length. firstKept("  a", 0) is 2.

**lastKept**:
Where a text's last character before a place that trim keeps ends, going no lower than a start. lastKept("a  ", 0, 3) is 1.

**isPinnedSha512**:
Whether a string is 128 lowercase hex digits, the shape of a pinned SHA-512: the .NET runtime's pinned SHA-512 is; one with a capital, or 129 digits, is not.

**FolderSystem**:
The file-system calls of a walk, one method each, with what is assumed of each as its contract; contained.rs implements it through cap-std and NtCreateFile.

**reached_by**:
The names a folder handle was opened by, each in the folder before it, from the bound folder: [a, b] for a/b.

**through_link**:
Whether a link was followed on the way to a folder; only the bound folder's own path may follow the person's link.

**made**:
How many folders the file-system calls have made: 2 once a walk with create has made a and b on the way to a/b/c.txt, and unchanged by a walk without create, a lookup or a file open.

**touched**:
Whether the file-system calls have had any call: false for a fresh system, still false after a walk to a/../c.txt, which is refused before it calls anything, and true after any open or lookup.

**key**:
A NuGet package's name as the packages folder spells it, `<id>/<version>`, such as `system.memory/4.5.5`.

**restore**:
The packages `dotnet restore` left in the build's NuGet packages folder, one folder per id and version.

**crateOf**:
The crate a path of Verus's log is in: its text before the first ::, or the whole path when it has none; crateOf("app::io") is "app".

**isToolchainCrate**:
Whether a crate is the standard library's or vstd's: std, core, alloc, vstd, verus_builtin, verus_builtin_macros or verus_state_machines_macros.

**trustFlagId**:
The id of the trust item a FunctionAttrs flag adds when Verus prints it true, such as external_body for is_external_body, or "" for a flag that isn't trust.

**isBenignAttribute**:
Whether a FunctionAttrs flag is proof strategy or Verus's modelling of the function, never trust, such as bit_vector or inline; no_cheating_trusted too.

**isStructuralAttribute**:
Whether a FunctionAttrs field isn't a flag: auto_ext_equal, autospec or rlimit.

**keyFrom**:
The words of a trust list line from a position on, without its comment (the first # to the next line end), joined by single spaces; keyFrom("a  b # c", 0, false, false, false, "") is "a b".

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.
_Avoid_: property, guarantee, promise

**Test**:
One concrete example of an **invariant**, with real values, checked against a **formal spec**, a **formal model**, or the running app.
_Avoid_: SPOT

**Formal spec**:
The contract written on the code itself and proved against it.

**Formal model**:
A description of the code's behavior in a modeling language, checked in place of the code.

**TCB (Trusted Computing Base)**:
What the proofs assume without checking it: the pieces in the Trusted Computing Base section.
_Avoid_: assumptions list

## Relationships

- An **installed copy** has one **record**, and the **record** lists many paths.
- A **removal plan** puts each entry of the **installed copy** in exactly one of its two lists.
- A **tools folder** holds many **pinned tools**, each with at most one **tool mark**.
- A **unit** has at most one **subject** and gets one **backend**, or becomes a **trusted boundary**.
- An MCP client lists many **roots**; each ast_grep call searches inside them.

## Flagged ambiguities

- "proved" meant both the decision rule a **unit**'s core states and the command that uses it. Settled: a proof covers the rule; the command's use of it is a separate **invariant** its integration **tests** check.
- "first word" of pdd-kit's command line meant both the first argument and the first positional word. Settled: it is the first positional word after option parsing, so a leading --help is an option, not a command.
- "the same file" meant both equal bytes and an equal SHA-256. Settled: the **removal plan** compares SHA-256 digests, and SHA-256 is trusted to resist second preimages.

## Trusted Computing Base

**lsc's translation** *(assumed)*:
LemmaScript's lsc 0.6.19 turns each proved TypeScript function into Lean with node's meaning, on the inputs each rule states. Its numbers are integers, and its strings count Lean characters, not UTF-16 code units, so a rule's proof says nothing about text outside the Basic Multilingual Plane or a non-integer number unless the rule excludes it. → [`pins.ts:3-11`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/pins.ts#L3-L11)

**The command around each proved rule** *(assumed)*:
Each entrypoint calls its proved rule with the values it reads from the file system, the command line or the client, and acts on the answer; lsc refuses each entrypoint's own file, so integration tests check that use. → [`uninstall.ts:234-407`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/uninstall.ts#L234-L407)

**Node's path functions** *(assumed)*:
path.relative, isAbsolute, dirname and parse(…).root return the text Node documents for the platform's separator. → [`server.ts:47-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/server.ts#L47-L51)

**realpath, lstat and readlink** *(assumed)*:
fs.realpath gives a path with no link in it, lstat tells a link from what it points to, and readlink gives a link's target. → [`installed-copy.ts:33-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/installed-copy.ts#L33-L51)

**SHA-256** *(assumed)*:
The removal plan compares SHA-256 digests; an equal digest stands for unchanged bytes because SHA-256 resists second preimages. → [`installed-copy.ts:24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/installed-copy.ts#L24-L24)

**process.kill** *(assumed)*:
process.kill(-pid, signal) signals the process group pid through libuv's uv_kill, and the rule's bounds keep pid inside a signed 32-bit pid_t. → [`process-group.ts:61-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-group.ts#L61-L66)


**resolveProjectRoot and git** *(assumed)*:
The project root a search or a plan check starts from is the folder git and the project's manifests name. → [`project-root.ts:14-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/project-root.ts#L14-L44)

**The napi conversion** *(assumed)*:
napi-rs passes ast_grep's offset, limit and the native result's numbers between TypeScript and Rust unchanged within u32. → [`ast-grep.ts:257-276`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep.ts#L257-L276)

**The native search's libraries** *(assumed)*:
dunce::canonicalize gives a file's real path, the ignore crate's walk lists each file under the paths once, and each tree-sitter grammar parses its language. → [`ast.rs:102-123`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L102-L123)



**the readings' value domain** *(assumed)*:
Strings are proved as Lean Strings, one Unicode character each, and run in Node one UTF-16 code unit at a time. Every comparison the rules and loops make is with ASCII text (slashes, stars, quotes, backslashes, ?, #, %, :, R, u, U, L, 8, digits, letters, $, @, backtick, space, tab, vertical tab, form feed, newline and carriage return), and the raw-string delimiter's printable ASCII bounds; so mapping each code unit of a JavaScript text to one character (ASCII to itself, any other to one non-ASCII stand-in) gives a Lean text of the same length on which every rule and loop answers as Node does. Lean's reading of the text itself differs where an astral character is two code units. Node's test masks astral characters and lone surrogates and keeps the length. → [`c-rules.ts:1372-1452`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L1372-L1452)

**the rules are C as gcc and clang lex it** *(assumed)*:
That each reading's rules are how ISO C, gcc and clang lex comments, literals, preprocessor lines, splices, trigraphs, raw strings and C23 numbers is tested, not proved: against clang's raw lexer in every dialect, and each forged form against gcc and clang (packages/core/test/trust-c-comments.test.ts). → [`c-rules.ts:28-518`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/c-rules.ts#L28-L518)

**maskSource's C branch** *(assumed)*:
sites.ts calls agreeReadings and commentLines on the text as written and turns starts, ends and lines into LineComment records; no decision is made there. → [`sites.ts:33-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/sites.ts#L33-L43)

**the import rules' value domain** *(assumed)*:
Strings are proved as Unicode characters (lsc's JSString) and checked in Node on UTF-16, characters outside the BMP and lone surrogates included (packages/core/test/lemmascript-import-rules.test.ts). Every separator, star, dot and suffix the rules test is ASCII and never part of a surrogate pair, so both readings split, slice and compare at the same places. Numbers are indexes and lengths of those strings. → [`import-rules.ts:1-149`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L1-L149)

**the separator** *(assumed)*:
Node's path.sep: / on POSIX, \ on Windows. It meets the requires of hasNodeModulesSegment and staysInRoot. → [`imports.ts:70-70`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/imports.ts#L70-L70)

**resolveImport's shell** *(assumed)*:
Node's path algebra (join, dirname, resolve, relative, isAbsolute), typeScriptFile's stat probes, and realPathWithin, which follows links. The rules decide which way a specifier resolves, which key and targets apply, which file names to probe and whether a found file counts; the shell joins, probes and follows links as before. → [`imports.ts:76-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/imports.ts#L76-L83)

**tsconfigAliases and parseJsonc** *(assumed)*:
Reading tsconfig.json, stripping its comments and trailing commas, and taking compilerOptions.paths and baseUrl, stays in the shell here; parseJsonc's two passes are the proved tsconfig rules of U-JSONC, and JSON.parse reads what they give. → [`imports.ts:31-38`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/imports.ts#L31-L38)

**insideFolder's contract, as an import** *(assumed)*:
Not trusted: packages/core/src/mcp/protocol-rules.ts proves it as the roots rule, and the unit is both files. lsc writes the imported contract as an axiom of the import rules' Lean, and of their examples'; the trust run over packages/core/src/backends/lemmascript/import-rules.ts, packages/core/src/mcp/protocol-rules.ts and the examples' file checks insideFolder.spec in the roots rule's own proof. → [`protocol-rules.ts:19-25`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/protocol-rules.ts#L19-L25)

**the tsconfig rules' value domain** *(assumed)*:
Strings are proved as Unicode characters (lsc's JSString) and checked in Node on UTF-16, characters outside the BMP and lone surrogates included (packages/core/test/lemmascript-jsonc-rules.test.ts). Every character the rules test (quote, backslash, slash, star, newline, comma, brackets and JSON whitespace) is ASCII and never part of a surrogate pair, so both readings keep and drop the same characters. → [`jsonc-rules.ts:1-300`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/jsonc-rules.ts#L1-L300)

**readFile and JSON.parse** *(assumed)*:
Node reads tsconfig.json as UTF-8, and JSON.parse reads the text the rules give, refusing what isn't JSON; parseJsonc gives nothing for a refusal or an unclosed block comment. → [`imports.ts:18-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/imports.ts#L18-L26)

**justified's value domain** *(assumed)*:
The rule only compares strings for equality and counts array lengths. Strings are proved as Unicode characters and tested in Node on UTF-16, names outside the BMP and lone surrogates included; counts are array lengths, whole numbers below 2^32. → [`ledger-rules.ts:136-140`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-rules.ts#L136-L140)

**Reading a reader's result into the ledger (records, readWhole, displayed)** *(assumed)*:
readWhole and records record each entry a tool-output reader couldn't read as unread, a line of its own, and give back the rest of the result without them; displayed shows an entry without the control characters a terminal acts on and at most 300 characters. What each record adds to the ledger is ledger-record-rules.ts's, which U99 proves. The class guard's TV-2 keeps every other module from building, writing or reading a ledger, and TV-3 makes every reader's result go through these two. → [`ledger.ts:107-122`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger.ts#L107-L122)

**The verdict's lines (verdict)** *(assumed)*:
verdict prints a line for a missing set of sources, each source not accounted for, each obligation no evidence covers and each piece of evidence that covers nothing, as the rules decide each, then the last line justified decides. → [`ledger.ts:143-154`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger.ts#L143-L154)

**The account's roster of sources** *(assumed)*:
An account records, with source, every input it was given (each file, run or crate), so a source left out of the roster can't be found unaccounted for. → [`ledger.ts:64-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger.ts#L64-L66)

**Each obligation source's reading** *(assumed)*:
A backend's obligation source reads its source whole or records it incomplete, and declares it empty only after reading it whole. A source with an obligation doesn't show it was read whole. TV-4 keeps obligation and nothingToCheck to the named obligation sources. → [`ledger.ts:73-78`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger.ts#L73-L78)

**Identity by kind and key** *(assumed)*:
Equal kind and key name the same obligation: each backend's keys must tell apart what it has to check (pulse-c's run, file and PAL declaration name, for example). where is only shown and never compared. → [`ledger-rules.ts:36-50`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger-rules.ts#L36-L50)

**progress-rules.ts** *(assumed)*:
It keeps the steps' TypeScript types and lists, the eight milestones and the caps, which render.ts reads, and asks step-rules.ts for each decision; the domain test checks that its lists, milestones and caps are the ones the rules decide by. Its tryRefusal refuses a count that isn't a whole number before asking the rule, with the same words as before. → [`progress-rules.ts:5-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/progress-rules.ts#L5-L68)

**progress-record.ts** *(assumed)*:
It reads and writes the record under its lock, checks the record's shape, finds the plan, trims a note, and passes the plan's step and tries to the rules. A claim's try is a whole number, as the CLI reads it (/^\d+$/ and a safe integer). → [`progress-record.ts:135-198`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/progress/progress-record.ts#L135-L198)

**evidence.ts and receipts.ts** *(assumed)*:
They run the plan check, resolve formal links, read the trust gates and receipts, and fingerprint files through Git before and after a proof and at claim time. A matching fingerprint assumes the tools saw the same files; matching samples cannot detect a change reversed between samples. The rules check fingerprint equality, target coverage and the lists of covered files and contributing backends. → [`evidence.ts`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/progress/evidence.ts#L40-L192), [`receipts.ts`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/progress/receipts.ts#L37-L241)

**tool-cli.ts and record-steps.ts** *(assumed)*:
The command adapters supply the exit status, normalized options, project identity, receipt and subject to the rules. They wait for every named plan to pass, re-read the checked plan without following links, reselect candidates under the progress lock, apply the same claim and evidence checks as manual recording, and keep progress errors separate from gate results. These I/O and sequencing claims are integration-tested, not Lean theorems. The pinned backend rejects the command files, including closures capturing module bindings in record-steps.ts. → [`tool-cli.ts`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/backends/tool-cli.ts#L119-L601), [`record-steps.ts`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/progress/record-steps.ts#L12-L57)

**tool-cli.ts checkedTargets and evidence.ts provedFiles** *(assumed)*:
The adapters resolve contained paths, read Verus's crate and file limits, find Cargo package boundaries, obtain the Lean module name, and enumerate the configurations directly inside each linked TLA+ model folder. A model's published configurations are assumed to check the intended model; no proof of its dependency graph is claimed. The rules check backend-specific source coverage, an individual TLC pair and completeness of the supplied lists. → [`tool-cli.ts`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/backends/tool-cli.ts#L119-L210), [`evidence.ts`](https://github.com/githubnext/pdd-kit/blob/9a1f69b8d1a80da985c1164e90a707fff5e99983/packages/core/src/progress/evidence.ts#L40-L147)

**String.prototype.trim** *(assumed)*:
The caller trims .git/HEAD with JavaScript's trim before the rule reads it; git writes HEAD as one line. → [`source.ts:91-93`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/source.ts#L91-L93)

**originUrl (regular expressions over .git/config)** *(assumed)*:
The origin URL is read from git's own config with two regular expressions; the proved rule then demands that it equal the pinned repository exactly, so a misread can only make a checkout not count. → [`source.ts:96-100`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/source.ts#L96-L100)

**checkoutCommands** *(assumed)*:
The git commands that make the checkout are not proved; install re-runs the proved rule after they finish and stops unless it holds, so a wrong command can only fail an install. → [`source.ts:72-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/source.ts#L72-L88)

**repositoryHost** *(assumed)*:
The WHATWG URL parser and a regular expression name the host in an install failure's message only; it decides nothing. → [`source.ts:52-58`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/source.ts#L52-L58)

**git ls-tree, git show** *(assumed)*:
pinnedText reads each file with git at the pinned commit (or HEAD when none is pinned) and follows a link only when isLinkEntry says the tree entry's mode is 120000. → [`source.ts:218-234`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/source.ts#L218-L234)

**maskText's value domain** *(assumed)*:
Strings are proved as Lean Strings, one Unicode character each, and run in Node one UTF-16 code unit at a time. Every comparison the rules and loops make is with ASCII text (slashes, stars, quotes, backticks, #, @, $, backslash, newline, carriage return, space, tab, digits), and no other character is compared with anything else; so mapping each code unit of a JavaScript text to one character (ASCII to itself, any other to one non-ASCII stand-in) gives a Lean text of the same length on which every rule and loop answers as Node does, and the theorems carry over. Lean's reading of the text itself differs where an astral character is two code units: '😀' between single quotes is one C character literal to Lean and four characters to Node. Node's test runs the masking against its rules on lone surrogates and astral characters. isWhite compares a character with the 25 white-space characters JavaScript's \s reads, all in the Basic Multilingual Plane, so it reads a UTF-16 code unit as Lean reads the character; Node's domain check matches it with \s on every code unit. → [`trust-mask-rules.ts:446-524`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L446-L524)

**literal contents in the code** *(assumed)*:
Which characters inside a string, character literal, raw or verbatim string, or preprocessor line the code blanks is tested against the earlier masking (packages/core/test/trust-mask-rules.test.ts), not proved; the contract bounds it to spaces for non-newlines and to a superset of the uncommented text's blanks. The trust gate reads comment-only lines and code from it. → [`trust-mask-rules.ts:446-524`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/trust-mask-rules.ts#L446-L524)

**the shell of maskSource and attributeOnlyLines** *(assumed)*:
sites.ts passes the language's two flags in, turns starts, ends and lines into LineComment records and white space into flags through isSpace; no decision is made there. → [`sites.ts:33-49`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/sites.ts#L33-L49)

**sh reader (readShFrom)** *(assumed)*:
A POSIX shell removes quotes as readShFrom models it: single quotes keep every character, a backslash outside quotes keeps the next one except a newline, : is itself and "$PATH" is PATH's value. The tests check it against sh, dash and bash on every word they build that it reads: evidence on exercised words, not a proof that it equals a shell's parser. → [`shell-words.ts:23-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L23-L41)

**PowerShell reader (readPowershellFrom)** *(assumed)*:
PowerShell reads a single-quoted string as readPowershellFrom models it: ' ‘ ’ ‚ ‛ all quote, and two in a row are the second of them; a + b concatenates. The tests check it against PowerShell 7.5.4 here, and against pwsh on CI where it runs, on every expression they build: evidence on exercised expressions, not a proof that it equals PowerShell's parser. → [`shell-words.ts:75-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L75-L96)

**lsc-translation** *(assumed)*:
lsc 0.6.19 translates shell-words.ts faithfully into Lean. The Lean strings are lists of Unicode characters where JavaScript's are UTF-16 code units: the quoting copies every unit that isn't one of the five BMP quote characters, which are never surrogates, so it agrees on every string. The tests compare it with the previous quoting, lone surrogates included. → [`shell-words.ts:156-232`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L156-L232)

**formatSessionEnvironment's variable lines** *(assumed)*:
session.ts writes export NAME= and $env:NAME = before each quoted value; the names are pdd-kit's own (VERUS_Z3_PATH), and the tool env tests run them. → [`session.ts:240-250`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session.ts#L240-L250)

**validateSkip** *(assumed)*:
undefined becomes 0; a value that isn't a finite number, or is above 4294967295, is refused before Math.floor runs; the skip rule is then asked of the floored skip, once it is a safe integer. → [`ast-grep.ts:343-356`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep.ts#L343-L356)

**formatResult's limit guard** *(assumed)*:
The limit line is pushed exactly when the native result's limitReached is true, with shown = matches.length and total = totalMatches. → [`ast-grep.ts:516-516`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep.ts#L516-L516)

**native result (the bounds nextPageSkip_taken_by_skip_rule assumes)** *(assumed)*:
page() (packages/natives/kernel/src/paging.rs, proved with Verus) returns limitReached exactly when matches remain after the page, so skip + shown < total; total <= 4294967295 holds while the real count fits a u32, since ast.rs casts it with as u32. → [`ast.rs:251-258`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L251-L258)

**napi u32 offset** *(assumed)*:
A JS number from 0 to 4294967295 reaches the native offset: Option<u32> unchanged. → [`ast.rs:26-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L26-L26)

**lsc-translation and template rendering** *(assumed)*:
number is Lean Int (number-is-int), and `${n}` of an integer below 1e21 in size is Lean toString n; JS renders -0 as "0". → [`ast-grep-paging.ts:18-21`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep-paging.ts#L18-L21)

**trust.ts's reading of PAL's output** *(assumed)*:
palTrust reads each module PAL wrote, refuses a line end other than a line feed, finds each assume and admit with F*'s scanner, takes a marker as PAL's only when palWrote says so, and lexes a module with blankFStar before definesBody reads it. Tested by trust-gate.test.ts, tool-cli-arguments.test.ts and the real-PAL corpus test. → [`trust.ts:1-1039`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/trust.ts#L1-L1039)

**ast_grep and the napi conversions** *(assumed)*:
napi passes options to search unchanged and returns search's result, or its error, as the promise. The offset arrives as a u32 and search widens it to usize; Rust's as u32 casts narrow the result's counts and byte offsets, which truncate above 4294967295 before napi sees them. → [`ast.rs:102-123`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L102-L123)

**search** *(assumed)*:
search reads each candidate file once, matches with ast-grep-core, sorts the matches by path, then byteStart, then byteEnd, counts the files with matches, and hands the sorted list to page. → [`ast.rs:153-261`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L153-L261)

**push_file with dunce::canonicalize and Path::starts_with** *(assumed)*:
canonicalize resolves every link in a path, and starts_with compares whole path components. → [`ast.rs:500-518`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L500-L518)

**pre_process_pattern's collect into a String** *(assumed)*:
Collecting translate's characters into a String keeps them and their order. → [`language.rs:27-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/language.rs#L27-L29)

**The compiler** *(assumed)*:
CI builds the shipped module with its stable rustc, while Verus checked the kernel with rustc 1.100.0. The proved functions use only integer, slice and Vec operations that mean the same in both, and CI runs the kernel's tests with 1.100.0. → [`Cargo.toml:1-7`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/Cargo.toml#L1-L7)

**cap-std 4.0.3's handle-relative opens, and NtCreateFile's on Windows** *(assumed)*:
Each method of contained.rs's FolderSystem impl (open_folder, open_file and kind_at, through the posix and windows names modules) names one entry relative to a folder handle already open, and follows no link: cap-std's create_dir and open_dir_nofollow, open_with without following a link, and symlink_metadata on Linux and macOS; NtCreateFile relative to the folder's handle with FILE_OPEN_REPARSE_POINT, refusing a name surrogate, on Windows. The kernel's walk (U96) makes every open through these methods. contained-writes.test.ts tests links, a folder swapped during an edit, a swapped bound folder and a racing swapper. → [`contained.rs:585-630`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/contained.rs#L585-L630)

**walk_to, the napi glue around the check** *(assumed)*:
walk_to ([`contained.rs:676-694`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/contained.rs#L676-L694)), which a write and an edit use, and walk_existing ([`contained.rs:713-723`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/contained.rs#L713-L723)), which containedRead and containedKind use, check the parts below the folder the walk already holds with first_not_one_name and cfg!(windows) before they make or open any of them, refuse with the part the check names, and then enter exactly those folders, in order, without following a link. containedKind reads the last part's kind with symlink_metadata and doesn't open the last part ([`contained.rs:726-746`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/contained.rs#L726-L746)); containedRead opens it without following a link ([`contained.rs:758-870`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/contained.rs#L758-L870)). cfg!(windows) is true exactly in the build for Windows. Two integration tests check the write preflight on six runners, and the lookups have tests of their own ([`contained-writes.test.ts:113-253`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/contained-writes.test.ts#L113-L253)). → [`contained.rs:679-694`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/contained.rs#L679-L694)

**PATH's name and value in the environment (absolutePathFolders)** *(assumed)*:
On Windows the value of the first environment key whose upper case is PATH, else the empty text; elsewhere env.PATH, else the empty text. Unchanged and tested with Path and PATH. → [`path-program.ts:21-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-program.ts#L21-L24)

**The file checks (programOnPath)** *(assumed)*:
Joins each folder the rule gives with the name, or the name with .exe on Windows, by node:path's win32 or posix join, and takes the first that is a regular file and, off Windows, executable. Unchanged and tested with planted programs. → [`path-program.ts:33-47`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-program.ts#L33-L47)

**The shell lines (absolutePathLines)** *(assumed)*:
The POSIX shell keeps PATH's entries that start with / in their order, as posixAbsoluteFolders does, and stops when none is left. Unchanged and tested by running the lines in sh. → [`path-program.ts:55-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-program.ts#L55-L67)

**JavaScript's trim set (isTrimSpace)** *(assumed)*:
isTrimSpace's characters are those String.prototype.trim takes off, ECMAScript's white space and line terminators. Its contract is the expression itself; a test compares trimmed with String.prototype.trim on every one of the 65,536 code units at either end, on the Node that runs it. → [`path-folders.ts:11-15`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L11-L15)

**The PATH rule's value domain** *(assumed)*:
Strings are proved as Unicode characters and run in Node as UTF-16 code units. Every character the rules look at (; " : / \ a drive letter and the trim spaces) is one code unit, so the folders come out the same either way; a committed test reads PATHs with characters outside the BMP and lone surrogates against the contracts. PATH comes from the environment, which on Windows can hold a lone surrogate, so the domain is every string, stated, not enforced. The only numbers are text positions. → [`path-folders.ts:1-8`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L1-L8)

**lsc 0.6.19's translation (lsc-translation)** *(assumed)*:
The Lean lsc generates says what the TypeScript does for this file's slice, indexOf, length, + of strings, string comparison, push, filter, map and join, and its while loops with break. → [`path-folders.ts:1-8`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L1-L8)

**posixLines** *(assumed)*:
It splits a listing at each newline, with or without a carriage return before it, skips blank lines, and reads each other line through readPosixLine, keeping a value only when nm printed one. Tested with what GNU and LLVM nm print for real objects. → [`nm.ts:71-81`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm.ts#L71-L81)

**the host's characters** *(assumed)*:
The proof counts a line's characters as Unicode scalars and Node counts UTF-16 code units. A line read as a symbol reads the same in both; a refused line's fields can differ. Tested on astral characters and lone surrogates. → [`nm-line.ts:72-86`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/nm-line.ts#L72-L86)

**readDepfile** *(assumed)*:
It joins a rule's continued lines, finds where each rule's targets end with a regular expression, and passes the first rule's prerequisites to ruleNames and each name to unescapeName. Tested with what GCC and clang write. → [`depfile.ts:23-42`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/depfile.ts#L23-L42)

**JSON.parse and the value shapes** *(assumed)*:
parseLeanAudit parses each line with JSON.parse, and fieldsOf gives an object's own keys (Object.keys), each value's shape (integer by Number.isInteger, strings for an array of strings only) and each string's text; anything not an object gives no keys. → [`audit-records.ts:35-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-records.ts#L35-L56)

**The gate's extern axioms** *(assumed)*:
lemmascriptTrust passes the names of the axioms lsc wrote for the externs it assumes (`<extern>_spec`), and whether a constant is one of them by its module and name, as it did before. → [`trust.ts:1234-1240`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/trust.ts#L1234-L1240)

**PddKitAudit.lean** *(assumed)*:
Lean's own audit program prints every constant of the asked-for modules with the axioms collectAxioms finds, sorryAx included. → [`PddKitAudit.lean:106-146`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/PddKitAudit.lean#L106-L146)

**leanMarkers** *(assumed)*:
It splits the source, the blanked source, the dot scan and the brace scan on newlines, reports each line's watched words, local instance, set_option, marked dot, brace in a string and hidden character in that order with the trimmed text cut to 160 characters, and gives the rules the watched table's names and the characters JavaScript's \s matches and the hidden ones. Tested against the regular expressions it replaced, on every UTF-16 code unit and on generated source. → [`markers.ts:28-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/markers.ts#L28-L44)

**number-is-int** *(assumed)*:
lsc gives number Lean's unbounded Int. The caller passes only integers (typeof and Number.isInteger), and the rule's bounds also refuse NaN, which a node test pins. → [`process-group.ts:49-54`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-group.ts#L49-L54)

**currentProcessGroupId** *(assumed)*:
On Linux it reads this process's group from /proc/self/stat with the proved stat reader, statGroupId: it takes the third field after the last closing parenthesis and returns 0, which parseLinuxStatPgrp reads as undefined, unless it is ASCII digits that spell a number from 1 to 2147483647. Off Linux or when the read fails it is undefined, and the rule then promises nothing about the own group. → [`process-group.ts:29-36`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-group.ts#L29-L36)

**process.pid** *(assumed)*:
Node's PID of this process, an integer. → [`process-group.ts:49-54`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-group.ts#L49-L54)

**backendFacts** *(assumed)*:
It reads each backend's layout into the facts the core decides on: the layout's defined places in the order model, env, specModule, spots, clients, trust, crosscheck; each claimed language once, with whether normalizeLanguage gives a key and that key; whether the root is a unit's own crate or package; and the expected model root, `<owner>/<Unit>.model`. Tested through registryProblems on the registry and on copied layouts. → [`registry-rules.ts:87-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-rules.ts#L87-L96)

**backendFolderProblems** *(assumed)*:
It lists the folders under the root with readdir, sorted, skips `.model` folders, keeps those isBackendFolder takes, and for each reads whether index.ts exists, imports it, and records whether its camelCase export is a ProofBackend, that backend's id, and whether the registry holds that very object. Tested on src/backends/ and the clean and broken fixtures. → [`registry-rules.ts:103-123`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-rules.ts#L103-L123)

**missingSkills** *(assumed)*:
It records, in order, each skill a backend names and whether <skillsRoot>/<skill>/SKILL.md can be accessed. Tested on the repository's skills folder. → [`registry-rules.ts:126-134`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-rules.ts#L126-L134)

**unitSubjectOf** *(assumed)*:
It trims and lowercases the plan's word and turns runs of spaces and underscores into one dash before subjectNamed decides. Tested on the words the intent stage writes. → [`registry-rules.ts:36-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-rules.ts#L36-L40)

**number-is-int (line counts, offsets and word counts)** *(assumed)*:
Line counts, offsets and word counts are whole numbers below 2^53 that the caller computes itself, so Lean's integers and Node's doubles agree on them; bestIndex's cross products stay exact for word counts below 2^26. → [`promise-rules.ts:68-73`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-rules.ts#L68-L73)

**promise-comments.ts shell** *(assumed)*:
readingOf's loop over lines (which lines it reads from, and which runs it tries), sentence, the word sets of closest, holds, and commentText's trim and slice are tested, not proved: the committed differentials compare them with the code they replaced, and holds is that code. → [`promise-comments.ts:1-1`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/promise-comments.ts#L1-L1)

**readdir with withFileTypes and encoding buffer** *(assumed)*:
Node lists each entry of a folder once, with its name as the bytes the file system holds and its kind. On Windows, a name that isn't well-formed UTF-16 comes back as WTF-8 (libuv's scandir calls uv_utf16_to_wtf8), which the decoder refuses. → [`sha256-tree.mjs:69-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/scripts/sha256-tree.mjs#L69-L69)

**TextDecoder (utf-8, fatal, ignoreBOM)** *(assumed)*:
It returns the text a name's bytes encode when they are UTF-8, keeping a leading U+FEFF, and throws otherwise, so two different names never decode to one string. → [`sha256-tree.mjs:35-35`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/scripts/sha256-tree.mjs#L35-L35)

**createHash and readFile** *(assumed)*:
createHash("sha256") gives the SHA-256 of a file's bytes, and of the tree text's UTF-8, as 64 lowercase hex digits; two texts with one digest are taken to be one text. → [`sha256-tree.mjs:72-79`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/scripts/sha256-tree.mjs#L72-L79)

**Buffer.compare over Buffer.from(path)** *(assumed)*:
It orders paths by their UTF-8 bytes, which is LC_ALL=C sort's order; the rule writes the entries in the order it is given, so the sort stays in the shell. → [`sha256-tree.mjs:77-77`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/scripts/sha256-tree.mjs#L77-L77)

**onMusl** *(assumed)*:
Node's process report names no glibcVersionRuntime exactly on a musl Linux; it is read once per process. musl-installs.test.ts checks it agrees with the sh line's reading. → [`system.ts:16-20`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/system.ts#L16-L20)

**hostPlatform's defaults** *(assumed)*:
process.platform, process.arch, and musl only when the platform is Linux and onMusl says so; the proved platformName joins them. → [`system.ts:26-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/system.ts#L26-L27)

**systemLineOf, systemLine and buildGuardLine** *(assumed)*:
sh lines, whose meaning is sh's: tested by running them in sh with stand-in uname, ldd and dynamic loaders. → [`system.ts:52-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/system.ts#L52-L83)

**systemPatterns** *(assumed)*:
The table of each platform's uname patterns, each Linux row doubled for musl, in the order they are tried. → [`system.ts:64-72`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/system.ts#L64-L72)

**buildHere, patternsOf and platformsText** *(assumed)*:
Glue over the proved rules: buildHere gives undefined when buildFor finds none; patternsOf keeps the rows rowFor lists, in the table's order; platformsText joins platformLabel's labels with ", ". → [`system.ts:75-102`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/system.ts#L75-L102)

**lsc 0.6.19's translation of strings** *(assumed)*:
The proof reads Unicode text and Node UTF-16 code units. packages/core/test/platform-rules-domain.test.ts checks every contract in Node on astral characters, unpaired surrogates and two spellings of é, and each rule against the code it replaced. → [`platform-rules-domain.test.ts:1-58`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/platform-rules-domain.test.ts#L1-L58)

**Path::file_name and OsStr::to_str** *(assumed)*:
from_path hands the kernel a file's name as UTF-8 text; a name that isn't UTF-8 has no language, as before. → [`language.rs:391-472`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/language.rs#L391-L472)

**the extension table** *(assumed)*:
Which language each extension means is data in language.rs, held by infers_special_filenames_and_extensions; the kernel only says where the extension starts. → [`language.rs:391-472`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/language.rs#L391-L472)

**for_source's replace_range** *(assumed)*:
for_source blanks the 11 pragma bytes at each offset the kernel returns, which start lines that hold the pragma. → [`language.rs:377-389`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/language.rs#L377-L389)

**userPinnedVerus** *(assumed)*:
It returns the pinned Verus folder under toolsHome(env) (PDD_KIT_TOOLS_HOME as given, else ~/.pdd-kit/tools), else under ~/.local/verus, when that folder holds the pinned release, and undefined otherwise. It doesn't look at the session's folder. That these roots are folders only the person writes is assumed, not checked: an explicit PDD_KIT_TOOLS_HOME is used as given. → [`bundle.ts:106-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/bundle.ts#L106-L109)

**existsSync and path.join** *(assumed)*:
Node joins the Verus folder with z3 (z3.exe on Windows) and reports whether that file exists. The caller reads VERUS_Z3_PATH only once the pinned Verus is found, and calls existsSync only when that variable is empty. → [`session.ts:219-221`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session.ts#L219-L221)

**pddKitBinDirectory** *(assumed)*:
This package's own bin folder, resolved from the module's URL, not from the session's folder. Where the package lies is assumed: in a source checkout it is the checkout's packages/core/bin, which is inside the session's folder when the session is that checkout. → [`session.ts:22-22`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session.ts#L22-L22)

**formatSessionEnvironment** *(assumed)*:
Glue over U1's proved shPathLine, shQuote, powershellPathLine and powershellQuote: the PATH line first, then one quoted line per variable. Its line shape is tested, not proved. → [`session.ts:240-250`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session.ts#L240-L250)

**pinnedLsc** *(assumed)*:
It takes the pinned lsc only from lemmascript/<version> under the tools folder (a full PDD_KIT_TOOLS_HOME, else ~/.pdd-kit/tools), through no link in the tools folder's path or inside the session's folder or its Git checkout, with neither folder inside them, and only when lscPackage's checks pass on that real folder. Tested, not proved; the caller passes hasLsc only when it returns an entry. → [`session.ts:154-190`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session.ts#L154-L190)

**pinnedLscDirectory** *(assumed)*:
This package's own bin/pinned-lsc folder, from the module's URL, not from the session's folder; it holds only PDD Kit's lsc launchers. → [`session.ts:29-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session.ts#L29-L29)

**readFileSync of /proc/self/stat** *(assumed)*:
On Linux, Node reads this process's /proc/self/stat as UTF-8 text, which has no unpaired surrogate; off Linux, or when the read fails, currentProcessGroupId gives undefined without asking the reader. → [`process-group.ts:29-36`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-group.ts#L29-L36)

**parseLinuxStatPgrp** *(assumed)*:
Glue over the proved statGroupId: its 0, no group, becomes undefined, and any other answer passes through. A test checks both. → [`process-group.ts:20-23`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/process-group.ts#L20-L23)

**random** *(assumed)*:
The seeded generator gives the same whole numbers in [0, 2^32) for the same seed, one per mutant. Which numbers it gives is not proved; the order's rules hold for any keys. → [`mutants.ts:879-889`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutants.ts#L879-L889)

**mutantOrder's sort** *(assumed)*:
None for correctness: Array.prototype.sort only makes the order fast. sortedByKey checks its result, and a wrong one goes to restByInsertion. → [`mutants.ts:904-909`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutants.ts#L904-L909)

**mutantOrder, sampleMutants and applyMutant** *(assumed)*:
Glue: each passes its mutants' operators, the generator's keys and sorted indices, a mutant's start, end and replacement, or a sample's max to the proved rule unchanged, and maps the indices it returns back to mutants. sampleMutants returns a list no longer than max as it is, which is sampledIndices' answer for it. → [`mutants.ts:875-919`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutants.ts#L875-L919)

**Buffer.toString("latin1")** *(assumed)*:
Reading bytes as latin1 gives one character per byte, of the same code, so a text of printable ASCII equals the bytes it came from character for character. A test checks all 256 bytes both ways. → [`install.ts:54-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L54-L57)

**randomUUID** *(assumed)*:
node's randomUUID returns lowercase hex and dashes, so the id an install writes is an install id. A test checks 1000 of them. → [`install.ts:277-277`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L277-L277)

**The report schema's count** *(assumed)*:
TypeBox's Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }) admits only whole numbers Node holds exactly, so every count from a report is in the rules' domain. → [`spec-quality.ts:75-75`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/spec-quality.ts#L75-L75)

**notFullRun's counts** *(assumed)*:
errors, timedOut and the mutant total are lengths of the report's list of mutants. → [`spec-quality.ts:199-204`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/spec-quality.ts#L199-L204)

**mutationScore's division** *(assumed)*:
killed divided by the proved count in floating point, 0 when the count is at most 0, at most 1. Tested. → [`spec-quality.ts:232-235`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/spec-quality.ts#L232-L235)

**requiredRuns' list** *(assumed)*:
The proved booleans become mutationKinds filtered by them, in the order spec, model, code; null is "none". Tested. → [`spec-quality.ts:258-261`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/spec-quality.ts#L258-L261)

**judgeSpecQuality's counts and messages** *(assumed)*:
claimed, judged, unviable and entries are lengths or differences of lengths of the distinct mutants; available is a sum of Set sizes; each message template around the rules is unchanged. → [`spec-quality.ts:740-763`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/spec-quality.ts#L740-L763)

**everyConfirms** *(assumed)*:
said.every(decision => decision.decision === "equivalent" && decision.evidence.some(isCited)), as on main. → [`spec-quality.ts:836-836`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/spec-quality.ts#L836-L836)

**str::trim** *(assumed)*:
collect_candidates trims each target with std's str::trim before the kernel reads it. → [`ast.rs:394-451`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L394-L451)

**Path::components and OsStr::to_string_lossy** *(assumed)*:
glob_base cuts the target into components and hands their names to glob_free_prefix, then joins the first ones as the base. → [`ast.rs:539-554`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L539-L554)

**globset, the walk and fs::metadata** *(assumed)*:
Which files a glob matches, the walk and whether a named path is a file or folder stay in ast.rs; the kernel decides none of them. → [`ast.rs:394-451`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L394-L451)

**hexCharacter** *(assumed)*:
String.fromCodePoint(parseInt(digits, 16)): the character of that code point. For D800 to DFFF that is a lone surrogate, which no Lean string holds, so the proof covers references to the other code points; above U+10FFFF it throws a RangeError, as the old decoder did. Opaque in the proof, with no contract. → [`outline-rules.ts:136-140`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L136-L140)

**decimalCharacter** *(assumed)*:
String.fromCodePoint(Number(digits)), likewise: a lone surrogate for 55296 to 57343, a RangeError above 1114111. → [`outline-rules.ts:142-146`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/outline-rules.ts#L142-L146)

**openingTag's attribute Map** *(assumed)*:
Map.set over the reading's names and values in order: a name written twice keeps its first place and its last value, as the old attributes.set did. Checked by the differential test. → [`plan-outline.ts:20-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-outline.ts#L20-L27)

**the agents' marketplace lists and JSON.parse** *(assumed)*:
Each agent's own list command reports the marketplaces it has, and jsonListing and codexListing read from it whether the list could be read, whether it names pdd-kit, and the folder it comes from. → [`agents.ts:97-113`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/agents.ts#L97-L113)

**samePath and realPath** *(assumed)*:
Two paths name the same folder when their real paths match, case-insensitively on Windows. → [`agents.ts:37-38`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/agents.ts#L37-L38)

**the agents' add, update and remove commands** *(assumed)*:
Each command does what the agent documents, and program.change reports whether it succeeded; removeAll runs every remove step even after one fails. → [`agents.ts:159-163`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/agents.ts#L159-L163)

**openCodeConfig, jsonLike and writeAtomically** *(assumed)*:
JSON.parse reads opencode.json, the spread keeps every other key, and jsonLike keeps its indentation, line endings and final newline; the file is replaced by a rename. → [`agents.ts:284-320`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/agents.ts#L284-L320)

**the caller's flag mapping** *(assumed)*:
Setup marks each plugin entry with plugin === entry and writes back keptPlugins(ours).map(at => plugins[at]); the domain test checks this against includes and filter on any JSON values in Node. → [`agents.ts:558-571`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/agents.ts#L558-L571)

**checkPlan's readers** *(assumed)*:
unexplainedContractNames, planShapeProblems and planTestProblems report what they found; this unit proves only the verdict and the merge over their results, and units I1-I6 take those readers. → [`plan-check.ts:36-49`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-check.ts#L36-L49)

**pdd-kit tool plan check's output** *(assumed)*:
tool-cli.ts prints the messages and sets the exit status from the verdict planVerdict gives; the printing is tested, not proved. → [`tool-cli.ts:440-445`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-cli.ts#L440-L445)

**Buffer.from, toString("utf8")** *(assumed)*:
Node gives a string's UTF-8 bytes and a view's own bytes, and decodes bytes back; an incomplete sequence decodes to U+FFFD, so blankBytes keeps the byte count only when each range starts and ends between characters, as the native search's matches do. → [`ast-grep.ts:112-144`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep.ts#L112-L144)

**Buffer.subarray, set, spread** *(assumed)*:
With bounds inside the buffer (byteWindow_inside_buffer, byteSpan_keeps_range), subarray(from, to) is exactly those bytes, [...piece] their values 0 to 255, and piece.set writes the result back in place. → [`ast-grep.ts:118-140`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep.ts#L118-L140)

**the piece loop in blankBytes** *(assumed)*:
It steps from span.from to span.to in 1 MiB pieces, so each byte of the span is in exactly one piece. Tested with a range longer than 1 MiB, overlapping ranges and ranges past the text. → [`ast-grep.ts:133-144`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep.ts#L133-L144)

**fileStart, bytesLater** *(assumed)*:
fileStart is byte 0; bytesLater(offset, count) is offset + BigInt(count), exact on bigints (BigInt throws on a non-integer count). → [`ast-grep.ts:106-122`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/tools/ast-grep.ts#L106-L122)

**isTestFile** *(assumed)*:
Glue: the test rule applied to pathOfFile's answer. → [`resolve.ts:38-38`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/resolve.ts#L38-L38)

**sourceOf** *(assumed)*:
Glue: a source with :: keeps everything from its first :: after the cut path; otherwise the first mentioned of the unit's cut files, else the cut source. Tested against the code it replaced. → [`resolve.ts:44-50`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/resolve.ts#L44-L50)

**unitSetting** *(assumed)*:
Glue: the candidates are the unit's name, source, source path and files, in that order; the exact rule's keys are the candidates the settings have as own keys (Object.hasOwn, as before), and the folder rule's keys are Object.keys of the settings; a found index is mapped back to its key and backend. Tested against the code it replaced. → [`resolve.ts:75-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/resolve.ts#L75-L83)

**languageOf, isUnitPackage, modelRoot, unitFiles, filesOnDisk** *(assumed)*:
Not extracted: a language name's case and spacing (toLowerCase, trim, regular expressions), one regular expression and template strings in the trust bundle's layout.ts, extname and a Set, and file system reads. Each stays tested. → [`resolve.ts:32-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/resolve.ts#L32-L32)

**attributes** *(assumed)*:
Glue in rusttext.ts: maps each attribute range the proved attributeRanges (rust-text-rules.ts) finds in masked code, #[ or #![ read to its closing bracket, to its offsets and its inner text. → [`rusttext.ts:29-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rusttext.ts#L29-L32)

**pastAttributes** *(assumed)*:
Glue: where the item after an attribute starts, past spaces and outer attributes, each read to its closing bracket with the proved closingBracket (rust-text-rules.ts). → [`justify.ts:178-185`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/justify.ts#L178-L185)

**buildOnlyAttributes, listedBuildOnlyAttributes, linkingAttributes** *(assumed)*:
Glue: each calls the rules on every attribute of a source, finds the item with a regular expression, its line with itemLine, and its TRUSTED comments with blockTop and trustedBetween. Verus's trigger for a quantifier inside verus! (quantifierTrigger) is no linking attribute. → [`justify.ts:199-287`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/justify.ts#L199-L287)

**unmatchedLinking** *(assumed)*:
Glue, tested: a glue binary's every linking attribute (found with firstLinkingName) is matched one to one with a TRUSTED one of its module files by attribute, inline-module path and item name; an unmatched, unplaced or cfg-guarded one is refused. → [`justify.ts:444-475`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/justify.ts#L444-L475)

**eachVirForm builds the nodes from the tokens** *(assumed)*:
vir.ts turns the tokens of a form readVirForm read with no problem into nodes, from the last token back, taking each off the lists: an atom is the text the token spans, a string's value is readVirEscapes' pieces joined with String.fromCodePoint, a ) starts a list's items and the ( that opens it ends them. The tokens' depths are proved to open and close by one and to end at zero, so the stack never runs out. → [`vir.ts:26-102`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir.ts#L26-L102)

**readVirPath builds a path from the parts** *(assumed)*:
vir.ts reads each segment with readVirSegment and turns its digits into a number with Number; the digits are proved to be decimal digits with no leading zero. → [`vir.ts:151-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/vir.ts#L151-L162)

**UTF-16 and Unicode characters** *(assumed)*:
Lean reads a text as Unicode characters and Node as UTF-16 code units. Every rule tests a character only against ASCII and a fixed list of BMP characters, so an astral character's halves, or a lone surrogate, read as the whole character does; positions count code units in Node. packages/core/test/vir-rules.test.ts runs the contract in Node on such texts. → [`vir-rules.test.ts:1-12`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/vir-rules.test.ts#L1-L12)

**JSON.parse in jsonObjects** *(assumed)*:
Each object text the proved reader takes is parsed with JavaScript's JSON.parse; a text that isn't valid JSON is left out, as before. → [`tools.ts:61-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/tools.ts#L61-L69)

**describeResults' header and order** *(assumed)*:
The header of each report is formatted from Verus's JSON fields, and the verdicts are sorted by name with localeCompare before the proved reader prints them; neither changes which functions are listed or their verdicts. → [`tools.ts:81-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/tools.ts#L81-L96)

**diagnostics' fields and primary span** *(assumed)*:
Each line the proved rule takes is parsed with JSON.parse; the message, level and code checks and the pick of the primary span stay in the caller, unchanged. → [`support.ts:139-150`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/support.ts#L139-L150)

**String.prototype.trim and split in innerAttributes** *(assumed)*:
The caller splits the source at each newline and trims each line with JavaScript's trim before the proved rule reads it, as the code it replaced did, and blanks each moved line so every other line keeps its number. → [`support.ts:160-169`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/support.ts#L160-L169)

**the walk (contents)** *(assumed)*:
It gives each name once, the later of two that decode to the same text winning, skips the record file, reads every regular file when there is no record, makes only the copy's top-level .git a git entry, and never reads a pipe. readdirSync, lstatSync and readlinkSync are trusted. → [`installed-copy.ts:25-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/installed-copy.ts#L25-L51)

**readRecord and JSON** *(assumed)*:
The record holds only strings, as the installer writes it; readRecord checks only that files is an object. A non-string value for a regular file makes the walk throw a TypeError, exactly as the base code did; for any other kind it never equals a string, so the entry is kept. Follow-up: read a record with a non-string value as no record. → [`installed-copy.ts:59-67`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/installed-copy.ts#L59-L67)

**removeCopy's deletion** *(assumed)*:
It plans with copyPlan, then reads the record from disk again as before and decides each file with that second record: none means nothing is removed, a changed SHA-256 keeps the file (both as before), and a file the second record no longer lists is kept (base threw a TypeError there). Folders on a file's way must be folders, not links; removable is applied to what the file holds now just before unlinkSync; the record and emptied folders go last. That cleanup is outside the proved plan. → [`installed-copy.ts:112-135`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/installed-copy.ts#L112-L135)

**lsc 0.6.19 translation** *(assumed)*:
The core only compares and joins strings, with no length, index or slice, so UTF-16 code units and Lean's scalar values agree; readdir never yields a lone surrogate. → [`copy-plan.ts:1-99`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L1-L99)

**masks() in mutants.ts** *(assumed)*:
Glue: for every language but Rust and C it hands text.split(""), the text's UTF-16 code units, to maskSpans and marks each offset of each returned span, hidden as not code and spec as spec. The domain test checks the masks it fills against the scanner it replaced. → [`mutants.ts:63-86`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutants.ts#L63-L86)

**Unicode identifier tables** *(assumed)*:
ascii.ts reads which code points start or continue an identifier from JavaScript's \p{ID_Start} and \p{ID_Continue}, and passes them in as tables. → [`ascii.ts:29-36`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii.ts#L29-L36)

**The name index** *(assumed)*:
toStandIns maps each key of the stand-in map to its place among the keys, so each name has its own place, as toStandInPoints requires: a Map's keys are distinct, and Array.from then join gives each key back. → [`ascii.ts:52-55`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/ascii.ts#L52-L55)

**Array.from on a string** *(assumed)*:
It splits the text into its code points, a lone surrogate as one, which the mask then maps back to UTF-16 offsets. → [`rusttext.ts:13-15`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/rusttext.ts#L13-L15)

**commentOnlyLine's value domain** *(assumed)*:
Strings are proved as Unicode characters (Lean's String) and run in Node on UTF-16 code units. Every character the rules look for (white space, /, TRUSTED:, quotes, backslash, newline) is one code unit, so each rule answers the same either way; Node's domain test runs the text rules on lone surrogates and astral characters against their contracts read one code unit at a time. Numbers are proved as integers; the gates pass line numbers, counts and indices, and Node's domain test runs the counting rules on non-integers. → [`site-rules.ts:41-46`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L41-L46)

**isTrustedText's value domain** *(assumed)*:
Strings are proved as Unicode characters (Lean's String) and run in Node on UTF-16 code units. Every character the rules look for (white space, /, TRUSTED:, quotes, backslash, newline) is one code unit, so each rule answers the same either way; Node's domain test runs the text rules on lone surrogates and astral characters against their contracts read one code unit at a time. Numbers are proved as integers; the gates pass line numbers, counts and indices, and Node's domain test runs the counting rules on non-integers. → [`site-rules.ts:48-60`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L48-L60)

**blockStart's value domain** *(assumed)*:
Strings are proved as Unicode characters (Lean's String) and run in Node on UTF-16 code units. Every character the rules look for (white space, /, TRUSTED:, quotes, backslash, newline) is one code unit, so each rule answers the same either way; Node's domain test runs the text rules on lone surrogates and astral characters against their contracts read one code unit at a time. Numbers are proved as integers; the gates pass line numbers, counts and indices, and Node's domain test runs the counting rules on non-integers. → [`site-rules.ts:62-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L62-L83)

**anchorIndex's value domain** *(assumed)*:
Strings are proved as Unicode characters (Lean's String) and run in Node on UTF-16 code units. Every character the rules look for (white space, /, TRUSTED:, quotes, backslash, newline) is one code unit, so each rule answers the same either way; Node's domain test runs the text rules on lone surrogates and astral characters against their contracts read one code unit at a time. Numbers are proved as integers; the gates pass line numbers, counts and indices, and Node's domain test runs the counting rules on non-integers. → [`site-rules.ts:85-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L85-L104)

**siteOrder's value domain** *(assumed)*:
Strings are proved as Unicode characters (Lean's String) and run in Node on UTF-16 code units. Every character the rules look for (white space, /, TRUSTED:, quotes, backslash, newline) is one code unit, so each rule answers the same either way; Node's domain test runs the text rules on lone surrogates and astral characters against their contracts read one code unit at a time. Numbers are proved as integers; the gates pass line numbers, counts and indices, and Node's domain test runs the counting rules on non-integers. → [`site-rules.ts:106-114`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L106-L114)

**siteStanding's value domain** *(assumed)*:
Strings are proved as Unicode characters (Lean's String) and run in Node on UTF-16 code units. Every character the rules look for (white space, /, TRUSTED:, quotes, backslash, newline) is one code unit, so each rule answers the same either way; Node's domain test runs the text rules on lone surrogates and astral characters against their contracts read one code unit at a time. Numbers are proved as integers; the gates pass line numbers, counts and indices, and Node's domain test runs the counting rules on non-integers. → [`site-rules.ts:116-128`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L116-L128)

**strayComments's value domain** *(assumed)*:
Strings are proved as Unicode characters (Lean's String) and run in Node on UTF-16 code units. Every character the rules look for (white space, /, TRUSTED:, quotes, backslash, newline) is one code unit, so each rule answers the same either way; Node's domain test runs the text rules on lone surrogates and astral characters against their contracts read one code unit at a time. Numbers are proved as integers; the gates pass line numbers, counts and indices, and Node's domain test runs the counting rules on non-integers. → [`site-rules.ts:130-136`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L130-L136)

**quotedEnd's value domain** *(assumed)*:
Strings are proved as Unicode characters (Lean's String) and run in Node on UTF-16 code units. Every character the rules look for (white space, /, TRUSTED:, quotes, backslash, newline) is one code unit, so each rule answers the same either way; Node's domain test runs the text rules on lone surrogates and astral characters against their contracts read one code unit at a time. Numbers are proved as integers; the gates pass line numbers, counts and indices, and Node's domain test runs the counting rules on non-integers. → [`site-rules.ts:145-169`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/site-rules.ts#L145-L169)

**the shell of matchTrusted** *(assumed)*:
matchTrusted groups sites by source path and block start in a Map, sorts each group with Array.prototype.sort under siteOrder as its comparator, claims comments in a Set and prints the lines; the decisions are the proved rules, and the loops that join them are trusted, with packages/core/test/trust-gate.test.ts running it on C and C# sources. → [`sites.ts:100-156`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/sites.ts#L100-L156)

**readSourceText and maskSource** *(assumed)*:
The masking lexer that blanks comments and literals, and the C# attribute-line reader, give the code and attribute lines the flags are read from. They stay unproved here, tested by packages/core/test/trust-gate.test.ts and packages/core/test/trust-c-comments.test.ts. → [`sites.ts:33-73`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/trust-kit/sites.ts#L33-L73)

**readTlcConfig's name lists** *(assumed)*:
readTlcConfig keeps the names the reader collects in order; the contracts promise whether each list is empty, and the comparison test pins the names and their order. → [`config.ts:92-101`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/config.ts#L92-L101)

**TLC** *(assumed)*:
The pinned TLC's configuration reader takes the 18 keywords isConfigKeyword lists, and reads names, never expressions. → [`config.ts:37-60`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/config.ts#L37-L60)

**lscWarnings and lscReason's line split** *(assumed)*:
They join standard error and standard output with a newline and split at each newline with String.prototype.split, then hand the lines to the proved readers; printedTail then writes each control character of a reported text as an escape, for printing. → [`lsc-gen.ts:27-35`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/lsc-gen.ts#L27-L35)

**driftOf** *(assumed)*:
It names each generated file by basename, marks whether the project held it and with what text, and sorts the drifted names with Array.prototype.sort. → [`lsc.ts:291-296`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/lsc.ts#L291-L296)

**generateLean** *(assumed)*:
generateLean runs lsc gen through generateLeanWith, which reads the Lean files beside the source as UTF-8 text before lsc runs, and takes each file lsc writes, as UTF-8 text, from a capture under Node.js's permission model, which lets lsc read and nothing else. Lean reads its sources only as UTF-8, so text is what a build sees. → [`lsc-gen.ts:199-256`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/lsc-gen.ts#L199-L256)

**the unpacker's checks as it writes** *(assumed)*:
That a file lands at the path its name gives rests on image-unpack.mjs's own checks, which image-unpack.test.ts tests: path.join of the folder and the plain parts, nothing unpacked through a link the archive made, nothing written over an earlier entry, and each link leading inside the folder. → [`image-unpack.mjs:275-275`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/scripts/image-unpack.mjs#L275-L275)

**Buffer.toString("utf8") of an entry's name** *(assumed)*:
It gives well-formed Unicode, replacing any byte that isn't UTF-8, so the rule sees no lone surrogate. → [`image-unpack.mjs:263-263`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/scripts/image-unpack.mjs#L263-L263)

**zip64Values's reading of the extra field** *(assumed)*:
It finds the field with id 1 and reads its 8-byte values in the order they stand, as many as its length and the extra field hold, up to three, each as Number reads a 64-bit integer. → [`image-unpack.mjs:151-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/scripts/image-unpack.mjs#L151-L162)

**Node's toUpperCase on variable names** *(assumed)*:
pinnedLeanChildEnvironment compares names in Node's upper case, as before; Node writes ı and ſ as I and S, so those spellings are dropped too. The domain test checks them. → [`elan.ts:252-259`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/elan.ts#L252-L259)

**pinnedLeanChildEnvironment's glue** *(assumed)*:
Object.entries keeps the environment's order; the variables keptVariables keeps and then pinnedSettings's go into Object.fromEntries in that order. The domain test checks the result equals the code before, key order included. → [`elan.ts:252-259`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/elan.ts#L252-L259)

**pinnedLeanLines' sh** *(assumed)*:
The sh line unsets every spelling of ELAN_TOOLCHAIN and of leanOverrides(), matching names in the C locale; tested by running it. → [`elan.ts:198-221`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/elan.ts#L198-L221)

**parseToolchain's trim and folder-name checks** *(assumed)*:
String trim, then isFolderName (proved in source-rules.ts, but not callable from the core: its contract names helpers lsc leaves unqualified in another module) on the owner, the name and the tag. → [`toolchain.ts:25-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/toolchain.ts#L25-L32)

**Number** *(assumed)*:
readSpan, the expansion reader and derivingExpansion read the digits the rules give with Number, as the regular expressions' callers did. → [`derives.ts:29-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derives.ts#L29-L33)

**closingBracket and the comma split** *(assumed)*:
deriveEntries finds a list's close with the proved Rust text rules' closingBracket and splits it at commas; each entry's offsets are then read by entryAt. → [`derives.ts:152-167`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derives.ts#L152-L167)

**aroundLookup's sort** *(assumed)*:
The places are sorted by start before furthestDiffering and aroundOf read them, which establishes aroundOf's requirement that starts never decrease. Tested on 2 000 random cases. → [`derives.ts:177-187`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derives.ts#L177-L187)

**readHygiene's line reading** *(assumed)*:
Not extracted: the record is read line by line by its indentation with indexOf and slices; it stays tested against rustc's printed record. → [`derives.ts:101-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/derives.ts#L101-L130)

**realPathAsStored** *(assumed)*:
It returns the path as the file system names it, with links resolved and no trailing separator but a root's, or throws. safeToRemove passes both the folder and the home folder through it, so the folder rule compares two real paths. → [`programs.ts:136-142`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/programs.ts#L136-L142)

**parse(target).root** *(assumed)*:
node:path's parse gives the root of target's own path: / on POSIX, the drive or UNC share root on Windows. The folder rule refuses exactly that string. → [`uninstall.ts:86-93`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/uninstall.ts#L86-L93)

**the separator per platform** *(assumed)*:
safeToRemove passes \ on win32 and / elsewhere to the folder rule, as before. A real path on that platform uses that separator. → [`uninstall.ts:95-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/uninstall.ts#L95-L96)

**readRegularFile and the latin1 decode** *(assumed)*:
readRegularFile returns the bytes of a regular file of its own, never through a link. Decoding as latin1 maps each byte b to the one character U+00bb, so the text equals markLine's printable-ASCII line exactly when the bytes are that line's bytes (tested over all 256 bytes). markedTool gives every tool and version to the rule, with no other check. → [`uninstall.ts:106-116`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/uninstall.ts#L106-L116)

**pinnedToolHome's refusal and its mark** *(assumed)*:
pinnedToolHome, the core's install of a pinned tool, refuses a tool or version that isn't plain (printable ASCII without " or \) before it makes a folder or writes a mark, and marks a folder it installed with markLine(tool, version, randomUUID()). The core's markLine and isMarkFor are the same text as this file's, which removal-rules.test.ts checks, and randomUUID gives lowercase hex and dashes. So the rule's 'the line an install writes' is the line the core's install writes, and a folder whose name isn't plain never has one. → [`install.ts:204-277`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L204-L277)

**the Verus install script's mark** *(assumed)*:
The install script verusInstallLines prints for Verus writes {"tool":"verus","version":"<version>","id":"<id>"} and a newline, with the pinned version and an id of od's lowercase hex, which is markLine's line for that tool, version and id. tests/tool-mark.test.ts checks that the script, the core's install and uninstall --purge take the same marks. → [`account.ts:2822-2828`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/account.ts#L2822-L2828)

**path.join and path.sep** *(assumed)*:
The data folder and every path --purge removes are made by this host's path.join from a data folder and readdir names, so each path is the data folder, this host's separator and names with no separator, empty name or trailing separator in them. That establishes foldersBetween's requires; the folders between are split at path.sep. → [`uninstall.ts:371-375`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/uninstall.ts#L371-L375)

**lstat and realFolder on each folder between** *(assumed)*:
The caller removes a path only when the data folder and every folder foldersBetween lists are real folders by lstat and the path is still the one listed. The proof covers which folders are listed, not the file system checks. → [`uninstall.ts:371-380`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/uninstall.ts#L371-L380)

**expansionDifferences** *(assumed)*:
Glue: it walks the two item trees, pairs impls and traits by their heads and modules by name, and gives matchedInOrder and compiledOutCounts the keys of the items that are neither. It reports an unmatched verifier item only when it isn't ghost, a ghost use or an erased leftover. → [`expand.ts:366-410`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand.ts#L366-L410)

**buildOnlyProblems** *(assumed)*:
Glue: a build-only module must not take the place of a sibling the verifier compiles, implement a trait, or carry a linking attribute, and globsOrRenames refuses each use that globs or renames it. → [`expand.ts:671-688`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand.ts#L671-L688)

**readUseTree, renames** *(assumed)*:
Glue: a use tree holding * or the whole word as (attribute-rules.ts's mentions) has no paths, and any other is read by useTreePaths. → [`expand.ts:262-267`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand.ts#L262-L267)

**isNameChar, isNameStart, isSpaceUnit** *(assumed)*:
attribute-rules.ts's character classes, written again so the proofs here can compute them; the domain test checks they agree with attribute-rules.ts's on every UTF-16 code unit. → [`expand-rules.ts:18-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/expand-rules.ts#L18-L40)

**entriesUnder** *(assumed)*:
It lists every entry under an unpacked archive's folder with lstat-typed readdir, one folder at a time, never following a link; names each by its path's bytes held one per character, once, since a folder lists a name once; reads a file's SHA-256 through the handle it opened with O_NOFOLLOW, and a link's target with readlink; and marks an entry that changed between listing and reading as changed. → [`release-archive.mjs:82-114`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/release-archive.mjs#L82-L114)

**archiveDifferences's messages (the script's)** *(assumed)*:
Each difference record the proved rule returns becomes one line naming its kind, its archive and its entry's bytes read as UTF-8. Node tests the records and the messages; the proof covers only whether the list is empty. → [`release-archive.mjs:126-141`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/release-archive.mjs#L126-L141)

**mentionedMarkers's binary test** *(assumed)*:
A file is binary, and names no marker, when a NUL byte is among its first 8000, as grep -I decides; otherwise its bytes, one per character, go to the proved marker rule. → [`release-archive.mjs:54-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/release-archive.mjs#L54-L57)

**git ls-files, the version files and their edits** *(assumed)*:
The proof checks the version and tag rules, not the files. release-version.mjs checks the tag with isReleaseTag. It finds PDD Kit's versions in tracked package and plugin manifests, workspace dependencies, the native crate and loader, and both lockfiles. Its --set option changes those versions, not registry packages, workspace links or test fixtures. → [`release-version.mjs:19-163`](https://github.com/githubnext/pdd-kit/blob/7e1a3ea79d79d4e7c0cb9ff457a195ca74a4dee9/scripts/release-version.mjs#L19-L163)

**uname -s and ldd** *(assumed)*:
uname -s names the system, and ldd --version mentions musl exactly on a musl C library; install.sh reads only these and the node's processor. → [`install.sh:198-215`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/install.sh#L198-L215)

**node -p process.arch** *(assumed)*:
The node (node.exe) that runs PDD Kit reports the processor whose native module loads into it. → [`install.sh:188-193`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/install.sh#L188-L193)

**napi-rs's generated loader** *(assumed)*:
index.js is napi-rs's generated loader; the test runs it with process.platform, process.arch and /usr/bin/ldd stubbed, and its musl check through Node's report and a child ldd isn't reached. → [`index.js:1-81`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/index.js#L1-L81)

**takeInstallLock** *(assumed)*:
It reads <version>.job with readRecord and hands its text to jobRecordOf, asks Windows whether a session is live only for a job of this lock file from another session, and does what takeover answers. The rest of it, the lock, the drains, a command's run and giving up, is what InstallLock models and the replay checks on POSIX. → [`install.ts:561-835`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L561-L835)

**flock on <version>.lock and <version>.running** *(assumed)*:
An exclusive flock belongs to the open file, so every process that keeps descriptor 3 holds <version>.running until it exits. Not on NFS, where Linux locks for the process alone. → [`install_lock.rs:31-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/install_lock.rs#L31-L43)

**KILL_ON_JOB_CLOSE** *(assumed)*:
Windows ends every process in an install's job once the job's last handle closes, and they write nothing after (KillOnClose TRUE); a write already begun may still land. → [`install_lock.rs:120-131`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/install_lock.rs#L120-L131)

**TLC and the trace spec** *(assumed)*:
TLC explores the trace spec, which runs the model's own actions constrained to the recorded log, and reports TraceUnfinished violated exactly when some behavior takes every recorded step; the trace spec is each model's own TLA+, checked by TLC. → [`TraceMcpRoots.tla:1-1`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/crosscheck/TraceMcpRoots.tla#L1-L1)

**verdict.mjs's reading of TLC's printed outcome** *(assumed)*:
The harness takes the first PASS, COUNTEREXAMPLE, UNCHECKED or ERROR line pdd-kit tool tla tlc printed, and the invariant a counterexample names; fixtures of real TLC output check it against the reading it replaced. → [`verdict.mjs:1-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/crosscheck/verdict.mjs#L1-L24)

**the harness's recording and tlc.ts's shell check** *(assumed)*:
Recording the real code's runs and running TLC stay trusted; CI's TLC step needs only Java and the jar. → [`replay.mjs:1-1`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/crosscheck/replay.mjs#L1-L1)

**the URL standard (URL.canParse, hostname, pathname, searchParams)** *(assumed)*:
pinsCommit and codePlace in plan-shape.ts read a link's host, path and version parameter with Node's URL, and codePlace rebuilds the link's place with it; the cores take those parts as plain strings. → [`plan-shape.ts:1-1`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-shape.ts#L1-L1)

**plan-shape.ts outline walk** *(assumed)*:
outlineOf's walk over the plan's blocks, the once-per-entrypoint report of misplaced invariant folds, and the problems' messages are tested by plan-shape.test.ts and plan-disclosures.test.ts, not proved. → [`plan-shape.ts:1-1`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-shape.ts#L1-L1)

**sh** *(assumed)*:
sh runs the lines as POSIX sh does, with system_program and system_run as system.ts's lines define them: system_program finds a program only in the folders getconf PATH names, the system's own, or fails, and exit 1 stops the install before anything is unpacked. The install tests run them. → [`unzip-rules.ts:10-19`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unzip-rules.ts#L10-L19)

**unzip and bsdtar** *(assumed)*:
unzip drops a path's .. and bsdtar refuses an entry with one, so no entry lands outside the folder. The Verus install test checks it on real zips. → [`unzip-rules.ts:30-34`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unzip-rules.ts#L30-L34)

**lexC() in mutants.ts** *(assumed)*:
Glue: hands the text's units to spliceOffsets, keeps the units it reads, and hands those to cSegments with the names and wides tables. It keeps every segment but a comment as a token, maps its offsets back through the splice offsets, and marks a word's or punctuation's offsets as code unless spliceAt marks them. The domain test checks it against the lexer it replaced. → [`mutants.ts:197-224`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutants.ts#L197-L224)

**cUnits() in mutants.ts** *(assumed)*:
Maps the text to units, a byte per UTF-16 code unit: each ASCII unit as itself, each other unit that JavaScript's \s reads as white space as a space, and each other unit as ~. → [`mutants.ts:230-237`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutants.ts#L230-L237)

**isNameChar and nameCharAt in mutants.ts** *(assumed)*:
Unicode's XID_Continue, as JavaScript's \p{XID_Continue} reads a code point, decides which units start a name character; cSegments takes the result as given. → [`mutants.ts:104-110`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutants.ts#L104-L110)

**the units and the Unicode tables in lexRust** *(assumed)*:
lexRust passes the text as an ASCII string, each UTF-16 unit that isn't ASCII as ~, and three strings of 0s and 1s over the same offsets: nameAt from isNameChar (\p{XID_Continue}) on the code point at each offset, startAt from nameStartAt (_ or \p{XID_Start}), and wide where the code point takes two units. LemmaScript's string model is JavaScript's on ASCII strings; what Unicode puts in the tables is the regular expressions'. → [`mutants.ts:159-183`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutants.ts#L159-L183)

**isNameChar and nameCharAt** *(assumed)*:
Node's \p{XID_Continue} gives the characters that go on a Rust name, read at each code point's first unit. → [`mutants.ts:104-107`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutants.ts#L104-L107)

**nameStartAt** *(assumed)*:
Node's \p{XID_Start}, with _, gives the characters a Rust name can start with. → [`mutants.ts:186-186`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutants.ts#L186-L186)

**tokenize** *(assumed)*:
Shared with C's lexer and unchanged: it reads a comment, then a literal, then a lifetime, then a number at each token's start, and maps each reader's own `at` to undefined. → [`mutants.ts:122-150`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/mutants.ts#L122-L150)

**ast_grep and its tree-sitter grammars (nodesOfKinds, structuralMatches)** *(assumed)*:
The comments, attributes, declarations and calls the shell passes the rules are the nodes each grammar parses, as tree-sitter defines them. → [`contract-names.ts:241-249`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-names.ts#L241-L249)

**JSON.parse for a plain C# string** *(assumed)*:
A plain string's escapes are read as JSON's, as before; a C# escape JSON lacks throws, as it threw before. → [`contract-names.ts:227-228`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-names.ts#L227-L228)

**callOf (a regular expression over a callee)** *(assumed)*:
Each call's name and receiver are read from its callee's text by one regular expression, unproved; the proved rules then decide what that call reaches. → [`contract-names.ts:452-459`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-names.ts#L452-L459)

**lemmaScriptClause's value domain** *(assumed)*:
Each comment is a comment node ast_grep reads from a plan's code block, any JS string, characters outside the Basic Multilingual Plane and lone surrogates included; the prefix and keywords come from lsc's pinned source. The rule cuts a text only beside whitespace, which Lean and node read alike; contract-name-rules.test.ts checks node on every code unit and on lone surrogates. → [`contract-names.ts:241-249`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-names.ts#L241-L249)

**palClauses's value domain** *(assumed)*:
The text is one item of a PAL C code block with its comments blanked, any JS string; the macros come from PAL's pinned source. The rule cuts only beside ASCII characters, so Lean and node give the same clauses on well-formed text; lone surrogates are checked in node. → [`contract-names.ts:264-266`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-names.ts#L264-L266)

**csharpStrings's value domain** *(assumed)*:
The text is an attribute's arguments after its name, any JS string, and a plain string's text is then read by JSON.parse in the caller. The rule cuts only at quotes and @, so Lean and node agree on well-formed text. → [`contract-names.ts:252-259`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-names.ts#L252-L259)

**unexplained's value domain** *(assumed)*:
The names are the calls callOf reads, each a word of ASCII letters, digits and underscores, in plan order; the terms are the Glossary's bold texts. The rule answers with positions in the list of names, the same in Lean and node. → [`contract-names.ts:658-678`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/contract-names.ts#L658-L678)

**parseArgs (node:util)** *(assumed)*:
Strict, with positionals allowed and boolean help (-h) and version (-v): positionals are the words that aren't options, in order, and an unknown option or a value given to --help or --version throws ERR_PARSE_ARGS_UNKNOWN_OPTION or ERR_PARSE_ARGS_INVALID_OPTION_VALUE, which cli.ts turns into its usage error. → [`cli.ts:89-101`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli.ts#L89-L101)

**parseCommandLine's adapters** *(assumed)*:
The tool, setup and uninstall routes are returned as the rule writes them, and parse goes to parseArgs. Help with no topic, which the rule writes with topic undefined, becomes { command: "help" }, the request's shape before the rule moved. → [`cli.ts:84-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli.ts#L84-L104)

**runCli and bin/pdd-kit.mjs** *(assumed)*:
runCli returns 2 for a usage error, and bin/pdd-kit.mjs sets process.exitCode to it. → [`cli.ts:110-122`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/cli.ts#L110-L122)

**the launchers' inline rule** *(assumed)*:
pdd-kit.mjs and session-env.mjs are plain JavaScript copies that run without packages/core, so each keeps the rule inline as find(Boolean); the proof doesn't cover them, and tests/plugins.test.ts checks them against firstSet at run time. → [`pdd-kit.mjs:7-7`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/claude-code-plugin/.plugin-root/scripts/pdd-kit.mjs#L7-L7)

**process.env** *(assumed)*:
Node gives each variable's value as a string, or undefined when it is unset; the launchers read undefined and the empty string alike as unset. → [`pdd-kit.mjs:7-7`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/claude-code-plugin/.plugin-root/scripts/pdd-kit.mjs#L7-L7)

**The agents' CLIs** *(assumed)*:
`kiro-cli powers install` copies the power's folder, `amp mcp add pldb <url>` writes exactly the URL as the entry, and each command that returns success did what it says. The replay's fake CLIs stand in for them. → [`agents.ts:499-546`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/agents.ts#L499-L546)

**writeState** *(assumed)*:
Saving setup's record replaces the file in one step, so a run killed while saving leaves the old record or the new one, never half of it. → [`machine.ts:94-101`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/machine.ts#L94-L101)

**A killed process** *(assumed)*:
A run killed between two steps writes nothing more; what it held in memory is lost and what it wrote stays (the model's Kill). → [`SetupProtocol.tla:155-158`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SetupProtocol/SetupProtocol.tla#L155-L158)

**The crate's files and cargo verus new** *(assumed)*:
containedWrites reads and writes the crate's files through folder handles, and cargo verus new writes the vstd line scaffold copies. Tested by the scaffold tests. → [`scaffold.ts:129-223`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold.ts#L129-L223)

**maskRust and closingBracket** *(assumed)*:
They find where the root's doc comments and inner attributes end, in UTF-16 code units; withDeclaration gets that index. → [`scaffold.ts:98-112`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold.ts#L98-L112)

**The text edits** *(assumed)*:
addToTable's insert and append, trimEnd and the final newline, and the package-name check, as before. Tested. → [`scaffold.ts:47-91`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold.ts#L47-L91)

**scenariosOf builds plan-shape.ts's Scenario records** *(assumed)*:
scenariosOf pairs each title readScenarios reads with the tags and own tags at the same place. readScenarios proves the three lists are as long as each other, so each place holds all three. → [`plan-shape.ts:401-404`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-shape.ts#L401-L404)

**plan-shape.ts's blocks** *(assumed)*:
plan-shape.ts finds an invariant's gherkin code blocks and its text blocks as before, and passes each one's text to readScenarios or linkTargetsOf; testNames passes a scenario's own tags to testNamesOf. → [`plan-shape.ts:410-732`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-shape.ts#L410-L732)

**runProcess** *(assumed)*:
A check runs in a process group of its own; a signal kills the group, and the call settles only once the group's leader has exited. A process that leaves the group outlives it, outside the model. → [`processes.ts:101-105`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/processes.ts#L101-L105)

**Node's event loop** *(assumed)*:
Code between two awaits runs whole, and a signal's handler runs between callbacks, so each model step is atomic; a rerun alone is RerunBegin, then the step that settles it, with the budget's timer or the cancel between them. → [`SpecQualityJobs.tla:27-36`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/SpecQualityJobs.tla#L27-L36)

**File writes** *(assumed)*:
Each tree copy, cache write and report write succeeds; one that fails rejects the run, which the model leaves out. → [`spec-quality-tools.ts:203-207`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/spec-quality-tools.ts#L203-L207)

**The mutants' order** *(assumed)*:
The replay maps each started mutant to its position with mutants.ts's runMutants and mutantOrder, the same functions mutate uses. → [`replay.mjs:73-73`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/SpecQualityJobs/crosscheck/replay.mjs#L73-L73)

**The crate walk's I/O** *(assumed)*:
readdirSync, statSync and readFileSync list, stat and read the crate's entries as the system has them; the walk acts on each only as entryStep and linkStep say. Tested by the check-step tests. → [`index.ts:75-114`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/index.ts#L75-L114)

**cargo, Verus and refuteRuns** *(assumed)*:
cargoPackages and refuteRuns run cargo and Verus and judge each refuted test from their JSON; the verdict's exit status comes from exitOf. Tested by the check-step tests. → [`index.ts:143-170`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/index.ts#L143-L170)

**exitOf** *(assumed)*:
Maps each verdict to the exit status the step returned before: 0, 1, 125, or none when stopped. Checked by the domain test. → [`index.ts:117-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/index.ts#L117-L117)

**The prove script** *(assumed)*:
verusProveFor places the trust line between the scope lines and the CI gate line. Tested by the runner-commands test. → [`index.ts:183-211`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/index.ts#L183-L211)

**Placing the unit's files** *(assumed)*:
unitFiles places each Rust file in the crate through inProject and drops repeats with a Set, as before. Tested by the runner-commands test. → [`index.ts:369-377`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/index.ts#L369-L377)

**the caller's path spelling** *(assumed)*:
The TLA+ selector normalizes Windows separators and selects the owning model directory. The shell command quotes the directory before expanding `*.cfg`. The linked revision used the earlier layout. → [`index.ts:40-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/index.ts#L40-L43)

**resolve, readFile and TLC** *(assumed)*:
tools.ts resolves the spec and configuration paths, reads the configuration and runs TLC with the options the rules pick; the run itself and its output are checked by U44's and the outcome reader's tests. → [`tools.ts:48-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tools.ts#L48-L57)

**sources.ts and terms.ts** *(assumed)*:
Data: the backend's source checkout and its glossary, trusted and tested. → [`sources.ts:1-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/sources.ts#L1-L41)

**hostGlibc** *(assumed)*:
Node's report, or the system's ldd, names this machine's glibc. Tested by the glibc floor test. → [`install.ts:159-165`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L159-L165)

**artifactInstall's floor message** *(assumed)*:
It names the highest floor of the parts, by reduce over the proved comparison; the decision itself is glibcAllows. → [`install.ts:172-192`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L172-L192)

**pinnedToolHome's folder and lock** *(assumed)*:
join builds <tools home>/<tool>/<version> from names the rules took; the lock, the record, the commands and the move into place are as before. Tested by the install tests. → [`install.ts:204-291`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L204-L291)

**installRemedy's wrapper** *(assumed)*:
Passes the tool's hosts, its remedy (or none) and whether the platform is win32 to the proved rule. Tested by the Windows remedy test. → [`install.ts:142-144`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/install.ts#L142-L144)

**allowedHosts** *(assumed)*:
The hosts pdd-kit downloads pins from: GitHub and its raw content, static.rust-lang.org, ftp.gnu.org, builds.dotnet.microsoft.com, opam.ocaml.org and dot.net. Adding one is a reviewed change to this list. → [`pin-tables.test.ts:23-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/pin-tables.test.ts#L23-L31)

**issueOf and JSON.parse** *(assumed)*:
A line that starts with { is an issue exactly when JSON.parse reads it and its fields are F*'s json_of_issue shape at the pinned F*; the shape check is tested against the corpus and its variants. → [`fstar.ts:34-53`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar.ts#L34-L53)

**readFStarOutput** *(assumed)*:
The loop that turns each line the rules read into a record: blank skipped, an issue when issueOf reads one, verified and errors as the rule gives them, every other line unread. → [`fstar.ts:60-73`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/fstar.ts#L60-L73)

**describeFStarOutput and issueFacts** *(assumed)*:
They pass the reader's records to describeReport: each verified record as its name and interface flag, each issue with whether it has a number and a file. → [`report.ts:36-47`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/report.ts#L36-L47)

**path.relative and path.isAbsolute** *(assumed)*:
On two absolute paths of one platform, relative(from, to) is empty when they name the same folder, a path whose first segment is .. when to is outside from on the same root, absolute or parent-relative when they sit on different roots (a drive or UNC share), and to's segments below from otherwise. path.win32 folds case, so a Windows directory that is case-sensitive is compared case-insensitively; the filesystem's case semantics are assumed to match path.relative's. relative writes .. segments only at the start, as many as it takes to go up (../../x), and writes / on POSIX and \ on Windows, so the first segment, up to the first / or \, decides. → [`server.ts:48-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/server.ts#L48-L51)

**realpath and realPathOf** *(assumed)*:
realpath resolves every link of a path that exists. For a path that doesn't, realPathOf walks up with lstat to the nearest entry that exists, a link counting as one, reads that entry's real path, and appends the rest; when that real path can't be read (a dangling link, a loop, a folder it can't read), the path is refused. path.resolve collapses .. lexically first. This is the pure predicate at admission, not an I/O sandbox. → [`server.ts:86-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/server.ts#L86-L109)

**Reading the lines (output.ts)** *(assumed)*:
parseTlcOutput splits TLC's output into lines, trims their ends, and reads the facts the rule decides on: the violation patterns, the error lines, the final count's numbers by regular expression, and the configuration by readTlcConfig. packages/core/test/tla-backend.test.ts covers each against recorded and real TLC output. → [`output.ts:179-214`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/output.ts#L179-L214)

**TLC's output** *(assumed)*:
The pinned TLC prints the completion line, the final count and the mode lines exactly as the rule reads them; the real-TLC tests run the pinned jar. → [`pins.ts:12-18`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/pins.ts#L12-L18)

**leftOnQueue's value domain** *(assumed)*:
leftOnQueue is the whole number TLC printed, read by Number from digits, so never negative and never fractional. → [`tlc-outcome-rules.ts:82-87`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L82-L87)

**preprocessed.ts's literal values** *(assumed)*:
literalValues decodes the string literals right after each annotate ( or __annotate__ (, as the code before did, and gives "" at every other index. → [`preprocessed.ts:281-289`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/preprocessed.ts#L281-L289)

**withoutPalAnnotations puts the plan back** *(assumed)*:
It keeps the very tokens the plan names, in order, and at a PAL statement's index puts ((void)0) at that statement's file and line. → [`preprocessed.ts:317-325`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/preprocessed.ts#L317-L325)

**palAnnotations reads every list** *(assumed)*:
It asks palAnnotationAt at each token of the file and of each #pragma line, and keeps each non-empty answer with its token. → [`preprocessed.ts:294-306`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/preprocessed.ts#L294-L306)

**strippedPlan's and palAnnotationAt's value domain** *(assumed)*:
Lean reads text as Unicode characters and Node as UTF-16 code units; the rules compare whole texts and read tokens by index, so the answers agree, as pal-annotation-rules.test.ts checks. → [`pal-annotation-rules.test.ts:1-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/pal-annotation-rules.test.ts#L1-L43)

**artifact-install.mjs's destinationOf** *(assumed)*:
It asks lstat about each folder on the way from <folder> to <into>, hands wayStep what lstat found, makes a folder where wayStep answers make, and stops where it names a link or a file. → [`artifact-install.mjs:62-72`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/scripts/artifact-install.mjs#L62-L72)

**artifact-install.mjs's moveInto** *(assumed)*:
It asks lstat what is at each entry's name in the destination, and at the archive's own entry only when a folder is there, hands moveStep the answers, and renames or copies an entry only where moveStep answers move. The rename and copy can race another process that writes the same folder; install.ts's lock keeps a second install of the same tool out. → [`artifact-install.mjs:142-161`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/scripts/artifact-install.mjs#L142-L161)

**plan-tests.ts's reading of the repository** *(assumed)*:
repositoryFiles lists the repository's files, declarationsOf reads each file's declarations with ast_grep (TLA+ line by line) and trims its lines, and linkedFile resolves a relative link; the rules get what they found. Tested by plan-shape.test.ts. → [`plan-tests.ts:82-252`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-tests.ts#L82-L252)

**testName and the scenarios** *(assumed)*:
A test's own name is plan-verdict-rules.ts's proved isTestNameText, and the scenarios, their tags and test names come from scenario-rules.ts's proved rules through plan-shape.ts's planTests. → [`plan-tests.ts:36-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/plans/plan-tests.ts#L36-L37)

**runTool's switch** *(assumed)*:
tool-cli.ts prints each step's message and runs what the step names: the switch maps each of toolStep's answers to one message or one run, and backendIds and toolNames are the registry's ids and the named backend's tool keys. → [`tool-cli.ts:254-314`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-cli.ts#L254-L314)

**readOptions** *(assumed)*:
A plan check's options are read before planCall sees its words, as tool-help.ts reads every tool's options. → [`tool-help.ts:54-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tool-help.ts#L54-L64)

**shellQuote** *(assumed)*:
tla/pins.ts quotes the download's file, its .part and its address with shellQuote, which leaves a word of [A-Za-z0-9_@%+=:,./-] as it is and quotes any other with the proved shQuote, so sh reads each as exactly its text. → [`shell-lines.ts:305-308`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-lines.ts#L305-L308)

**sh, curl, sha256sum and shasum** *(assumed)*:
sh stops at the first failing line under set -eu; curl -f fails on an HTTP error; sha256sum, or shasum -a 256 where it is missing, prints the file's SHA-256 in lowercase hex first. The TLA+ backend's install tests run the lines, including one whose download isn't the pinned file. → [`pins.ts:70-75`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/pins.ts#L70-L75)

**fileSha256** *(assumed)*:
It hashes the installed jar with node:crypto's SHA-256 and gives undefined when the file can't be read, which tlaToolsTool passes on to matchesPin as not read. → [`pins.ts:78-87`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/pins.ts#L78-L87)

**The pins' SHA-256 values** *(assumed)*:
Each pin's sha256 is a constant of 64 lowercase hex digits written in tla/pins.ts, a word sh reads as it is; the rule puts it in the check line unquoted. → [`pins.ts:12-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/pins.ts#L12-L33)

**rustup.ts's own verified download** *(assumed)*:
rustupInstallLines keeps its own lines, not the rule's: it downloads rustup-init into a folder mktemp makes and a trap removes, with the system's own curl (Windows' own curl.exe under Git for Windows) limited to https and file and to TLS 1.2 or later, gives curl the address on its standard input so no argument holds a mirror's token, hashes with the system's own sha256sum or shasum, and stops before it runs rustup-init unless the SHA-256 is the pin. rustup-pinned.test.ts runs it against a rustup-init that is the pin and one that isn't. → [`rustup.ts:56-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/rustup.ts#L56-L66)

**The Verus install's own verified download** *(assumed)*:
verusInstallLines (verus/account.ts) keeps its own lines, not the rule's: it downloads the bundle's zip into a folder mktemp makes and a trap removes, with the system's own curl limited to https and file and to TLS 1.2 or later, hashes with the system's own sha256sum or shasum, and unpacks nothing, and touches no tools folder, unless the SHA-256 is the pin. verus-environment.test.ts runs it against a zip that is the pin and one that isn't. → [`account.ts:2812-2819`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/account.ts#L2812-L2819)

**processes.ts's truncationNote and processFailure** *(assumed)*:
They read the result's flags, trim the stderr only when the exit code isn't 0, spell the timeout and the exit code ("by signal" for none) with a template, pass the kept count 8000, and turn the rules' empty answer into undefined. LemmaScript refuses processes.ts itself, whose closures capture module bindings (line 78), so this stays trusted; the domain test runs it against the inline code on 120,000 results. → [`processes.ts:351-364`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/processes.ts#L351-L364)

**Strings as UTF-16 units** *(assumed)*:
Lean reads a string as Unicode characters and Node as UTF-16 units, so length and slice differ on an astral character or a lone surrogate. Each contract uses the code's own length and slice, so in Node the contract reads what the code computes; the domain test checks this on 120,000 values. → [`process-result-rules.ts:23-30`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/process-result-rules.ts#L23-L30)

**stderrKept's value domain** *(assumed)*:
The kept count is the constant 8000, a whole number, which Lean and Node spell alike. → [`process-result-rules.ts:10-17`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/workflows/lib/process-result-rules.ts#L10-L17)

**lex, namesOf and lineStarts in fstar-lexer.ts, the trusted layer around the proved lexer rules** *(assumed)*:
It reads the text into the units and Unicode tables that fstar-lexer-rules.ts's proved fstarMarks reads, and turns the marks fstarMarks gives back into the blanked text, the tokens and the pragmas, as U77b's fragment describes. → [`fstar-lexer.ts:1-307`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-lexer.ts#L1-L307)

**scanMarks in report.ts** *(assumed)*:
Puts the lexer's tokens, pragmas and blanked lines through the proved rules and groups the marks by line, in the order the code before did; held by fstar-lexer.test.ts's scanMarks tests. → [`report.ts:83-116`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/report.ts#L83-L116)

**unitsOf in fstar-lexer.ts** *(assumed)*:
It writes each UTF-16 unit of the text that is ASCII as itself and any other as U+007F, and sets each table at a code point's first unit from F*'s Unicode tables (fstar-unicode.ts), which the pinned-F* test in fstar-lexer.test.ts holds to F*. → [`fstar-lexer.ts:201-226`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-lexer.ts#L201-L226)

**lex in fstar-lexer.ts** *(assumed)*:
It turns the marks back into the text with each unit marked # or * blanked to a space, a line feed kept, the tokens as the runs of a letter and its - marks, and each option pragma's options as the value of the string marked v after it, which stringLiteral decodes. → [`fstar-lexer.ts:229-262`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/fstar-kit/fstar-lexer.ts#L229-L262)

**shell-lines.ts's reader frames and the template** *(assumed)*:
ShellReader tracks which frame each character is read in (command, quotes, backticks, comment, expansions, escape) and the word's started, quoted, literal and redirect state; sh joins pieces and quoted words and records each insertion's offset. LemmaScript refuses shell-lines.ts (a get accessor, Object.assign); the reader asks the rules for every decision, and shell-lines.test.ts runs its lines in real shells. → [`shell-lines.ts:59-108`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-lines.ts#L59-L108)

**shQuote's word** *(assumed)*:
shellQuote passes shQuote(word) as quoted; shell-words.ts proves shQuote's result is ' + shQuotedPrefix(word, word.length) + ', whose definition quotedBody repeats, so shellQuoteWord's requires holds. → [`shell-words.ts:156-164`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L156-L164)

**readArgument as a POSIX shell** *(assumed)*:
readArgument models quote removal of one argument: '…', \c and plain characters, failing on anything a shell might expand, split or read as syntax. A plain character ([A-Za-z0-9_@%+=:,./-]) has no special meaning in an argument; shell-quote.test.ts reads shellQuote's words back through sh, dash and bash. → [`shell-line-rules.ts:31-48`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L31-L48)

**Buffer.from** *(assumed)*:
A name's bytes are its UTF-8 bytes; a lone surrogate becomes EF BF BD. The domain test checks the order and the flag against Buffer.compare and the ASCII regex. → [`pack-zip.mjs:109-110`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/pack-zip.mjs#L109-L110)

**Array.prototype.sort** *(assumed)*:
Sorting with entryBefore as the comparator gives entryBefore's order; names are unique, so no two entries tie. → [`pack-zip.mjs:110-110`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/pack-zip.mjs#L110-L110)

**The file system: readdirSync, lstatSync, readlinkSync, realpathSync.native** *(assumed)*:
They report each entry's name, kind, mode bits and link target as they are; realpath decides where a link lands past the links on its way. → [`pack-zip.mjs:76-100`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/pack-zip.mjs#L76-L100)

**Compression and CRC-32 (zlib)** *(assumed)*:
deflate, zstd and crc32 are Node's; an entry is stored when they don't make it smaller. → [`pack-zip.mjs:46-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/pack-zip.mjs#L46-L59)

**The archive's byte layout** *(assumed)*:
pack-zip.mjs writes the headers, the directory, the ZIP64 end record of size 44 with its locator naming disk 0 of 1, and the end record, back to back from offset 0, with no comment; the round-trip test unpacks it. → [`pack-zip.mjs:171-301`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/pack-zip.mjs#L171-L301)

**runAstGrep (the search)** *(assumed)*:
A search that starts ends: it returns or throws, also when aborted, and it searches only inside the roots it is given. The model's weak fairness on SearchEnds rests on the first; the second rests on the native search's own roots check and on the proved roots rule, insideFolder. → [`server.ts:246-247`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/server.ts#L246-L247)

**lstat, realpath, fileURLToPath, realPathOf and pathOutside** *(assumed)*:
Resolving the listed roots and the call's paths returns or fails. realPathOf gives a path's real path when it exists, its nearest existing entry's real path with the rest appended when it doesn't, and undefined through a link whose target doesn't exist or that loops; pathOutside refuses a path whose real path is undefined or outside every root (the roots rule it uses, insideFolder, is proved). The model abstracts a call's path to the folder it is named in and one of seven ways it resolves (PathKinds, RealPathOf), and containment to membership. The trace replay checks the seven ways against real links on Linux. → [`server.ts:87-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/server.ts#L87-L117)

**Node's event loop and readline** *(assumed)*:
Lines are read one at a time, in order, and a handler runs without interruption until its next await. Each model action is one such piece. → [`server.ts:334-340`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/server.ts#L334-L340)

**setTimeout (the 5-second wait)** *(assumed)*:
A timer that is set fires, unless its answer cleared it first (weak fairness on Expire). → [`server.ts:169-176`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/server.ts#L169-L176)

**output.write (stdout)** *(assumed)*:
"Writes" is the server's act; delivery and flushing are the transport's. Node drains stdout before the process exits. → [`server.ts:146-146`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/server.ts#L146-L146)

**The client** *(assumed)*:
It follows the MCP lifecycle: initialize before any other message, its own id for each call, cancellations only for its calls, and answers only to requests the server sent. Tool calls before initialize are outside the model. → [`McpRoots.tla:28-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/McpRoots.tla#L28-L31)

**The model's fidelity** *(assumed)*:
McpRoots is a translation of runMcpServer, tagged line by line, within the model's bounds on clients, requests and answers; the server's own steps and its 5-second timer are fair. The trace replay shows that the message traces of 127 recorded runs, the lines read and written, are traces of the model; it does not cover the folders handed to the native search, and it does not prove that every behavior of the code is one of the model's. → [`replay.mjs:1-5`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/models/tla/McpRoots/crosscheck/replay.mjs#L1-L5)

**readelf -V -W** *(assumed)*:
readelf lists every symbol version an ELF file needs as `Name: GLIBC_x.y` in its version-needed section; its text is read by the proved rules, and a failed run stops the script. → [`glibc-floor.mjs:79-80`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/glibc-floor.mjs#L79-L80)

**the folder walk and the jar reads** *(assumed)*:
Every regular ELF file over 64 bytes, and every Linux .so in a jar (zip-read.mjs), is read; links are not followed. → [`glibc-floor.mjs:30-61`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/glibc-floor.mjs#L30-L61)

**the ELF header read** *(assumed)*:
Bytes 5, 18 and 19 of the file are its EI_DATA byte and machine field; a shorter file reads as zeros, as before. → [`glibc-floor.mjs:63-72`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/glibc-floor.mjs#L63-L72)

**pdd-kit-build.json** *(assumed)*:
The floors are written sorted by platform into the folder's existing JSON, as before. → [`glibc-floor.mjs:94-102`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/glibc-floor.mjs#L94-L102)

**Reading the bytes** *(assumed)*:
bytesAt reads up to the bytes asked for, fewer when the file ends, and zip-read hands the rules the bytes it read as an array of their values, 0 to 255. A short read only leaves the rules fewer bytes, which they refuse. → [`zip-read.mjs:16-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/zip-read.mjs#L16-L26)

**Offset order** *(assumed)*:
zip-read sorts the entries by local header offset before entrySpans checks them one after another. entrySpans refuses entries out of that order, so a wrong sort refuses an archive, never reads an overlapping one. → [`zip-read.mjs:47-50`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/zip-read.mjs#L47-L50)

**directoryFits** *(assumed)*:
The directory is read whole only up to 64 MiB and what its count of headers can take, by U47's proved rule in unpack-rules.ts, which the installer applies too. → [`zip-read.mjs:43-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/zip-read.mjs#L43-L43)

**Names, inflate and zstd** *(assumed)*:
A name is its bytes decoded as UTF-8 by Buffer; an entry's bytes are stored, or inflated by node:zlib's inflateRawSync or zstdDecompressSync, and any other method is refused. → [`zip-read.mjs:67-81`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/zip-read.mjs#L67-L81)

**writeNewFile** *(assumed)*:
Writes the file in a folder of its own under a random name and gives it its name with a hard link; it asks the link rule what a failed link's code says and fails on every answer. The folder, the names, the link call and the cleanup stay trusted, and test/new-file.test.ts and the domain test exercise them. → [`new-file.ts:18-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/new-file.ts#L18-L40)

**scripts/image-unpack.mjs's noHardLink** *(assumed)*:
The image unpacker keeps its own copy of the same six codes for an unpacked file's link; it doesn't ask the rule yet. → [`image-unpack.mjs:139-142`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/scripts/image-unpack.mjs#L139-L142)

**split.mjs's walk, sort, sizes and placing** *(assumed)*:
The script lists every regular file of the folder and refuses anything else, sorts the paths bytewise, passes each file's size from statSync (0 for a file that rides first, which isn't read), and places each file in the part partsOf gives it, then licenses and manifests in part 1. Tested end to end by tools-lean-split.test.ts. → [`split.mjs:1-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/lean/split.mjs#L1-L76)

**check-fstar-lib.mjs's reading and running** *(assumed)*:
fstar.exe --dep full writes the library's rules; the script reads them from .depend, numbers the modules in F*'s order, passes each need on another library module as a pair of numbers, and marks a module running from its start to F*'s end and checked when F* succeeds. Tested by tools-check-fstar-lib.test.ts. → [`check-fstar-lib.mjs:1-124`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/check-fstar-lib.mjs#L1-L124)

**JSON.parse and the walk (clang-ast.ts)** *(assumed)*:
readClangAst parses with JSON.parse and walks the tree depth first, objects' keys in the order JSON.parse keeps them, so the places it collects are in the order clang printed them. A place is an object with numeric offset, col and tokLen; located takes a macro's expansion or spelling place. LemmaScript refuses clang-ast.ts (located reads location[which] by a run-time key); readers-clang-ast.test.ts reads clang's output shapes through it. → [`clang-ast.ts:65-85`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/clang-ast.ts#L65-L85)

**clang's JSON AST** *(assumed)*:
clang (LLVM 20's JSONNodeDumper) prints a place's file only when it differs from the place before it and its line only when the file or line does, as the rule reads them. → [`trust.ts:450-459`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pulse-c/trust.ts#L450-L459)

**line and offset's value domain** *(assumed)*:
They are the numbers clang printed, whole numbers; the rule only carries them. → [`clang-ast-rules.ts:61-94`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/clang-ast-rules.ts#L61-L94)

**lineOf** *(assumed)*:
Reads one line's kind by its JSON's shape alone: JSON.parse, then the exact keys and each field's type, the header's end a safe integer of at least 0, each range a pair of safe integers in order. JSON.parse and the shape check stay trusted; the domain test reads a near miss of each line. → [`lean-commands.ts:46-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/lean-commands.ts#L46-L62)

**readLeanCommands** *(assumed)*:
Splits the output at each newline, reads each line's kind, and builds the result from placeLines's indices: the entries at the header's, each command's, the count's and the error's, and the text of each unread line. Building it is glue the domain test reads whole. → [`lean-commands.ts:65-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/lean-commands.ts#L65-L83)

**JSON.parse and the array check (palcs-ranges.ts)** *(assumed)*:
readSourceRanges parses source_range_info.json with JSON.parse and reads an array's entries in order; text that isn't JSON, or isn't a list, is one unread line before any entry is read. → [`palcs-ranges.ts:35-47`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges.ts#L35-L47)

**The shape checks (palcs-ranges.ts)** *(assumed)*:
entryOf marks an entry shaped only when it has exactly palcs's keys, text where text belongs, and each position exactly a line and a character that are safe integers; it hands the fields to the rules as they are. Whether a position is 0 or more is the rules' decision. → [`palcs-ranges.ts:18-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges.ts#L18-L32)

**choose's inputs** *(assumed)*:
The has-flags and strings choose passes are the plan's override, unitSetting's match, the first language setting whose key normalizes to the unit's language, and defaultBackend's id; a missing one passes false and "". The subject is unit.subject or "none". choose reads the unit's setting only with no plan backend, the unit's subject (once) only when neither the plan nor the unit's setting chose, passing "none" otherwise, and the language setting and default only when languageApplies holds (the default only when no language setting matched): the order the code before the rule read them in. Passing false and "" for an unread one leaves the route unchanged, which firstRoute's iff clauses imply and the node cross-check confirms on every input. → [`resolve.ts:121-129`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/resolve.ts#L121-L129)

**choose's wording and registered()** *(assumed)*:
choose maps each route.via to its chosenBy and why text, and registered() maps an id to the first registered backend with that id, throwing a BackendResolutionStop for an unregistered one. The language-default route uses defaultBackend's own object. → [`resolve.ts:134-144`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/resolve.ts#L134-L144)

**resolveBackend's loop** *(assumed)*:
Each answer is backend.supports(); the loop returns on ok, calls afterAnswer with support.ok, first, whether support.fallback is set and tried, and acts on the action: stop throws, trusted returns backend null, repeat throws, model and fallback ask the next backend. first is true only for the route's own backend, which matches the old object-identity test because registered ids are unique (registryProblems checks it) and every later backend's id is outside tried, which holds the first's. Aborts and registration failures are tested, not proved. → [`resolve.ts:193-218`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/resolve.ts#L193-L218)

**subjectRule and the subject tables** *(assumed)*:
subjectRule returns subjectModel's model ("" as undefined) and inPlaceFirst for a subject, and subjectBackends and inPlaceFirstSubjects are built from the same two functions. → [`registry-rules.ts:22-50`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-rules.ts#L22-L50)

**The native module's JobSystem implementation** *(assumed)*:
Each method makes the Windows call its TRUSTED reason names, and Windows behaves as that call's contract in the kernel says: ERROR_FILE_NOT_FOUND only when no job has the name, ERROR_CTX_WINSTATION_NOT_FOUND only when no session has the id, IsProcessInJob true only for a member. tests/natives-install-lock-trust.test.ts holds every method to a reason. → [`install_lock.rs:107-237`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/install_lock.rs#L107-L237)

**File::try_lock** *(assumed)*:
std's try_lock takes flock or LockFileEx's exclusive lock and answers WouldBlock only when another open file holds it. → [`install_lock.rs:31-43`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/install_lock.rs#L31-L43)

**The job table's mutex** *(assumed)*:
One Mutex guards the table of the Node process's jobs, so each call sees and changes it whole. → [`install_lock.rs:241-313`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/install_lock.rs#L241-L313)

**The native module's CommandJobSystem implementation, with adopt's search** *(assumed)*:
Each method makes the Windows call its TRUSTED reason names, and Windows behaves as that call's contract in the kernel says: SetInformationJobObject sets KILL_ON_JOB_CLOSE exactly as asked and moves no process; AssignProcessToJobObject leaves the process in the job; adopt (#543's search by parent links) changes no limit and takes no process out of a job; QueryInformationJobObject counts the job's processes; a zero WaitForSingleObject times out exactly while a process runs; OpenProcess and CloseHandle change no limit and no process's job; only TerminateProcess is recorded as an end. → [`process_job.rs:41-248`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/process_job.rs#L41-L248)

**manifest.mjs's folder, archives and files** *(assumed)*:
The script lists the folder, reads each archive's pdd-kit-build.json through zip-read.mjs and the inventory as JSON, adds the alias rows, builds each row's key as its tool, version and platform with spaces between, hashes each file with SHA-256, and writes SHA256SUMS before tools-manifest.json; the rules decide which names it reports and lists. → [`manifest.mjs:1-127`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/manifest.mjs#L1-L127)

**release.ts's pins** *(assumed)*:
pins.mjs reads the Verus, Rust, rustup and Z3 pins from release.ts and checks each is there. Run on all six platforms, its output is byte-identical to the one before. → [`pins.mjs:22-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/verus/pins.mjs#L22-L32)

**reading and hashing the manifest** *(assumed)*:
readFileSync reads the manifest file, and Node's SHA-256 hashes its bytes. The rules read nothing until that hash is the pinned one. → [`pins.mjs:58-59`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/verus/pins.mjs#L58-L59)

**splitting the manifest into lines** *(assumed)*:
The manifest's bytes are decoded as UTF-8 and split at each line feed, as pins.mjs did before the rules. → [`pins.mjs:60-60`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/verus/pins.mjs#L60-L60)

**the JSON pins.mjs prints** *(assumed)*:
It holds the rules' triple, bundle and archives as they give them. build.sh's downloads check each archive against the SHA-256 the JSON names. → [`pins.mjs:36-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/verus/pins.mjs#L36-L66)

**git-list.ts's decoding and words** *(assumed)*:
readNulList decodes git's bytes as UTF-8 and refuses a listing that isn't, passes the NUL as the separator, and words a rest that isn't empty and each empty entry as unread. Tested by readers-git-list.test.ts and the domain test. → [`git-list.ts:1-28`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/git-list.ts#L1-L28)

**dotnet-sdks.ts's words** *(assumed)*:
readDotnetSdks keeps the proved reader's versions and words each unread line through printedText. Tested by pulse-csharp-dotnet.test.ts, readers-controls.test.ts and the domain test. → [`dotnet-sdks.ts:1-15`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/dotnet-sdks.ts#L1-L15)

**imported contracts** *(assumed)*:
isPinnedSha256 and isLowerHexDigit are artifact-rules.ts's (U72), whose contracts lsc makes axioms here; the trust account over both units proves them. → [`artifact-rules.ts:10-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/artifact-rules.ts#L10-L33)

**fetch.mjs's transfer, hashing and disk** *(assumed)*:
Node's fetch follows the URL, createHash computes the SHA-256 and SHA-512 of the bytes written, and rmSync removes the file at out; the script removes any file at out once it takes its arguments, removes what it wrote when the transfer fails or a digest is wrong, and keeps it otherwise. Tested by tools-palcs-fetch.test.ts. → [`fetch.mjs:1-39`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/palcs/fetch.mjs#L1-L39)

**contained.rs's FolderSystem implementation** *(assumed)*:
open_folder, open_file and kind_at make the calls their TRUSTED reasons name (cap-std's no-follow opens on Linux and macOS, NtCreateFile with FILE_OPEN_REPARSE_POINT on Windows): a folder opened by its name in a folder is that child, through no link; nothing is made without create; a file is opened as asked. → [`contained.rs:585-630`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/contained.rs#L585-L630)

**Reading the restore (nuget.mjs)** *(assumed)*:
nuget.mjs lists the packages folder, hashes each .nupkg with node:crypto, finds the license and notice files by name and the license a .nuspec names, and does the copies after the rule allows. Its success path was compared byte for byte with the earlier script's on the 18 pinned packages. → [`nuget.mjs:19-30`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/palcs/nuget.mjs#L19-L30)

**dotnet restore --locked-mode** *(assumed)*:
The restore checks each package's SHA-512 against the committed lock files and extracts the folder's files from that package, so the license files read are the package's. → [`build.sh:113-114`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/scripts/tools/palcs/build.sh#L113-L114)

**matchesPin** *(assumed)*:
Proved in pinned-download-rules.ts (#492); lsc reads it here as an opaque function whose contract is an axiom, which the trust account checks against that proof. → [`pinned-download-rules.ts:23-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/pinned-download-rules.ts#L23-L29)

**isListSpace and endsComment** *(assumed)*:
These two have no contract: lsc reads no \u escape in a contract. Each is one expression, and a committed test compares it with /\s/ and with /./ on every one of the 65536 UTF-16 code units. → [`trust-list-rules.ts:140-149`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L140-L149)

**lineKey's value domain** *(assumed)*:
Strings are proved as Unicode characters and run in Node on UTF-16 code units, for this rule and every other here, and no number crosses into them. Every character the rules look for (::, #, white space, line ends, ASCII letters and digits) is one code unit, so each rule answers the same either way; the committed domain test runs every contract read as JavaScript on lone surrogates and astral characters. → [`trust-list-rules.ts:157-204`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L157-L204)

**piecesInOrder's set of identities** *(assumed)*:
piecesInOrder tracks the identities it has offered in a JavaScript Set, which lsc writes as Lean's Std.HashSet String: has is contains and add is insert. A Set of strings compares them as === does, which is Lean's String equality, so the two answer alike. → [`trust-list-rules.ts:226-278`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust-list-rules.ts#L226-L278)

**friendlyName and the log reading in trust.ts** *(assumed)*:
trustItems and compareTrust read Verus's log and print the lines; the rules decide. friendlyName (vir.ts) turns a path of the log into its Rust name, which the rules take as given; the repository's Verus tests cover it. → [`trust.ts:61-113`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust.ts#L61-L113)

**compareTrust's counts and set difference** *(assumed)*:
Which listed keys are left over, and which pieces find no line, is still counted in compareTrust, unproved here: the trust ledger's proved two-way match takes that over when the Verus account moves onto it. → [`trust.ts:135-164`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/trust.ts#L135-L164)

**TrustLedger** *(assumed)*:
The class keeps one ledger, replaced by each record's result (this.#facts = withX(...)), so the ledger verdict() reads is exactly what was recorded; its readWhole, records and displayed() and every line's text are trusted, and verdict() decides with ledger-rules' proved justified. → [`ledger.ts:57-155`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/trust/ledger.ts#L57-L155)

</details>
