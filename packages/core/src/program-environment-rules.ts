/**
 * The decisions program-launch.ts makes about the environment every program pdd-kit starts gets, kept apart from the
 * environment object and the spawn calls so that they are proved: which variable is a shell's startup state, which of
 * PATH's spellings a program gets, and which variables a started program keeps as they are.
 * program-launch.ts and path-program.ts read the environment's names, spell each as the platform compares it (upper
 * case on Windows, as JavaScript's toUpperCase writes it, and as it is elsewhere), and build the child's environment
 * from these answers, each variable they keep with its value untouched. What a started program's PATH becomes is
 * path-folders.ts's proved absolutePathText.
 *
 * Value domain: any strings. The rules compare strings whole, test single characters against fixed text, and order
 * only names spelled PATH, which are ASCII, so Lean's characters and Node's UTF-16 code units give the same answers;
 * test/program-environment-rules-domain.test.ts holds them to the code they replace.
 */

/** Whether `c` ends a line where a regular expression's `.` stops: a line feed, a carriage return, U+2028 or U+2029. */
export function isLineEnd(c: string): boolean {
  // Note: a call is the rule itself, this one expression, which a test compares with what a regular expression's . stops at on every code unit.
  //@ ensures \result === isLineEnd(c)
  return c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029";
}

/** Whether no character of `name` from `i` up to `end` ends a line: what `.+` matches there. */
//@ pure
export function noLineEndFrom(name: string, i: number, end: number): boolean {
  //@ type i nat
  //@ type end nat
  //@ decreases end - i
  if (i >= end) return true;
  if (isLineEnd(name.slice(i, i + 1))) return false;
  return noLineEndFrom(name, i + 1, end);
}

/** A shell's startup state as `/^BASH_FUNC_.+(%%|\(\))$/` and the three names read it: the rule shellState is held to. */
//@ pure
export function startupState(name: string): boolean {
  return name === "BASH_ENV" || name === "SHELLOPTS" || name === "BASHOPTS" || (name.length >= 13 && name.slice(0, 10) === "BASH_FUNC_" && (name.slice(name.length - 2, name.length) === "%%" || name.slice(name.length - 2, name.length) === "()") && noLineEndFrom(name, 10, name.length - 2));
}

/**
 * Whether the variable `name` is state bash reads when it starts, whatever it was started to run: BASH_ENV, a file it
 * runs first; SHELLOPTS and BASHOPTS, options it turns on; and an exported function (`BASH_FUNC_git%%`, or
 * `BASH_FUNC_git()` from older bash), which runs in place of the program of that name. bash started as sh reads the
 * functions too. It reads `name` a character at a time where program-launch.ts matched `/^BASH_FUNC_.+(%%|\(\))$/`.
 */
export function shellState(name: string): boolean {
  //@ type i nat
  // A shell's startup state is exactly BASH_ENV, SHELLOPTS, BASHOPTS and each exported function: BASH_FUNC_, then a name with no line end, then %% or ()
  //@ ensures \result === startupState(name)
  if (name === "BASH_ENV" || name === "SHELLOPTS" || name === "BASHOPTS") return true;
  if (name.length < 13 || name.slice(0, 10) !== "BASH_FUNC_") return false;
  const last = name.length - 2;
  const end = name.slice(last, name.length);
  if (end !== "%%" && end !== "()") return false;
  let i = 10;
  while (i < last) {
    //@ invariant i <= last
    //@ invariant noLineEndFrom(name, i, last) === noLineEndFrom(name, 10, last)
    //@ done_with i === last || isLineEnd(name.slice(i, i + 1))
    //@ decreases last - i
    if (isLineEnd(name.slice(i, i + 1))) break;
    i = i + 1;
  }
  return i === last;
}

/**
 * Which of an environment's variables is PATH, from `names` and `spelled`, each name as the platform compares it: of
 * those spelled PATH, the first in sort order of their names, the one Node hands a child and a program is looked up
 * in; -1 when none is.
 */
export function pathIndex(names: string[], spelled: string[]): number {
  //@ type i nat
  //@ requires names.length === spelled.length
  // Of PATH's spellings a program gets exactly one, the first in sort order, and when the environment spells none it gets no PATH from it
  //@ ensures \result === -1 <==> forall(k: nat, k < spelled.length ==> spelled[k] !== "PATH")
  //@ ensures \result >= 0 ==> (\result < spelled.length && spelled[\result] === "PATH" && forall(k: nat, k < names.length && spelled[k] === "PATH" ==> names[\result] <= names[k]))
  // Note: of names spelled PATH that sort alike, the first place; an environment's names never repeat, so this decides nothing there.
  //@ ensures \result >= 0 && \result < names.length ==> forall(k: nat, k < \result && k < names.length && spelled[k] === "PATH" ==> names[\result] < names[k])
  //@ ensures \result >= -1
  let at = -1;
  let first = "";
  let i = 0;
  while (i < names.length) {
    //@ invariant i <= names.length
    //@ invariant at >= -1 && at < i
    //@ invariant at === -1 <==> forall(k: nat, k < i ==> spelled[k] !== "PATH")
    //@ invariant at >= 0 ==> (spelled[at] === "PATH" && first === names[at] && forall(k: nat, k < i && spelled[k] === "PATH" ==> first <= names[k]))
    //@ invariant at >= 0 ==> forall(k: nat, k < at && spelled[k] === "PATH" ==> first < names[k])
    //@ decreases names.length - i
    const name = names[i]!;
    if (spelled[i] === "PATH" && (at === -1 || name < first)) {
      at = i;
      first = name;
    }
    i = i + 1;
  }
  return at;
}

/** Whether a program pdd-kit starts keeps the variable spelled `spelled` as it is. */
export function programKeeps(spelled: string): boolean {
  // A program pdd-kit starts keeps every variable as it is but PATH, which it gets rewritten, and a shell's startup state, which it never gets
  //@ ensures \result <==> (spelled !== "PATH" && !startupState(spelled))
  return spelled !== "PATH" && !shellState(spelled);
}

/** Whether a program pdd-kit starts on Windows keeps the variable spelled `spelled`, in upper case, as it is. */
export function childKeeps(spelled: string): boolean {
  // On Windows a child keeps every variable as it is but PATH and NoDefaultCurrentDirectoryInExePath, which it gets once each, in any case
  //@ ensures \result <==> (spelled !== "PATH" && spelled !== "NODEFAULTCURRENTDIRECTORYINEXEPATH")
  return spelled !== "PATH" && spelled !== "NODEFAULTCURRENTDIRECTORYINEXEPATH";
}

// The spot functions of the rules whose contracts name startupState, each proved from the contracts above alone and
// run by program-environment-rules.test.ts. They sit here: lsc writes an imported function's contract into another
// module with its helpers unqualified and without their module, so such a spot in program-environment-rules.test.ts
// can't build. The refuted spots there call these.

// pdd_spot: an exported function, as bash 4.4 and later write it, is a shell's startup state.
//@ ensures \result === true
export function spotShellStateFunction(): boolean {
  return shellState("BASH_FUNC_git%%");
}

// pdd_spot: an exported function, as older bash writes it, is a shell's startup state too.
//@ ensures \result === true
export function spotShellStateOlderFunction(): boolean {
  return shellState("BASH_FUNC_git()");
}

// pdd_spot: BASH_ENV, a file bash runs first, is a shell's startup state.
//@ ensures \result === true
export function spotShellStateEnv(): boolean {
  return shellState("BASH_ENV");
}

// pdd_spot: SHELLOPTS, options bash turns on, is a shell's startup state.
//@ ensures \result === true
export function spotShellStateShellOptions(): boolean {
  return shellState("SHELLOPTS");
}

// pdd_spot: BASHOPTS, options bash turns on, is a shell's startup state.
//@ ensures \result === true
export function spotShellStateBashOptions(): boolean {
  return shellState("BASHOPTS");
}

// pdd_spot: an exported function needs a name.
//@ ensures \result === false
export function spotShellStateNoName(): boolean {
  return shellState("BASH_FUNC_%%");
}

// pdd_spot: a name with a line feed in it is no exported function.
//@ ensures \result === false
export function spotShellStateLineFeed(): boolean {
  return shellState("BASH_FUNC_a\nb%%");
}

// pdd_spot: a name with a carriage return in it is no exported function either.
//@ ensures \result === false
export function spotShellStateReturn(): boolean {
  return shellState("BASH_FUNC_a\rb()");
}

// pdd_spot: a name without the ending is no exported function.
//@ ensures \result === false
export function spotShellStateNoEnding(): boolean {
  return shellState("BASH_FUNC_git");
}

// pdd_spot: a name that only starts like BASH_ENV is no shell state.
//@ ensures \result === false
export function spotShellStateLonger(): boolean {
  return shellState("BASH_ENVX");
}

// pdd_spot: HOME is no shell state.
//@ ensures \result === false
export function spotShellStateHome(): boolean {
  return shellState("HOME");
}

// pdd_spot: a started program keeps HOME as it is.
//@ ensures \result === true
export function spotProgramKeepsHome(): boolean {
  return programKeeps("HOME");
}

// pdd_spot: a started program never keeps PATH as it is.
//@ ensures \result === false
export function spotProgramDropsPath(): boolean {
  return programKeeps("PATH");
}

// pdd_spot: a started program never gets an exported function.
//@ ensures \result === false
export function spotProgramDropsFunction(): boolean {
  return programKeeps("BASH_FUNC_ls%%");
}
