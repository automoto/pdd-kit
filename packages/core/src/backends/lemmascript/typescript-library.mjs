/**
 * Whether a declaration is TypeScript's own library, decided by where its file is and never by what the file says about
 * itself. Every check of lsc's TypeScript (faithful.mjs, accessors.mjs, mutations.mjs and union-fields.mjs) asks this
 * one function, and a class guard refuses any other way of asking.
 *
 * The compiler's own test, `program.isSourceFileDefaultLibrary`, holds for any declaration file whose
 * `/// <reference no-default-lib="true"/>` directive sets `hasNoDefaultLib`, so a project's own `.d.ts` can say it is
 * the library. lsc's ts-morph serves TypeScript's library files from memory, at the folder `typescriptLibraryFolder`
 * names (@ts-morph/common's `libFolderInMemoryPath`), and reads nothing on disk there. A file is the library only when
 * it is one of those: a declaration file directly in that folder, which on Windows sits on the current drive.
 *
 * It fails closed. A compiler that loads its library from a real path has no library file here, so every check takes
 * nothing of it for a built-in and refuses more, never less. A test pins the folder to the pinned ts-morph's own.
 */

/** The folder lsc's ts-morph serves TypeScript's library files from, as the pinned @ts-morph/common names it. */
export const typescriptLibraryFolder = "/node_modules/typescript/lib";

// Every character a pattern reads as syntax is escaped, so the folder's name matches as written.
const inLibraryFolder = new RegExp(`^(?:[A-Za-z]:)?${typescriptLibraryFolder.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")}/[^/\\\\]+\\.d\\.ts$`);

/** Whether `file`, a TypeScript source file, is one of TypeScript's own library files, by where it is. */
export function isTypeScriptLibrary(file) {
  return file !== undefined && file.isDeclarationFile === true && inLibraryFolder.test(file.fileName);
}

/** Whether `declaration`, a TypeScript node, is declared in one of TypeScript's own library files. */
export function declaredInTypeScriptLibrary(declaration) {
  return isTypeScriptLibrary(declaration.getSourceFile());
}
