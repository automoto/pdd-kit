/** Types for typescript-library.mjs, which the checks of lsc's TypeScript and their tests import. */

/** The folder lsc's ts-morph serves TypeScript's library files from, as the pinned @ts-morph/common names it. */
export declare const typescriptLibraryFolder: string;

/** Whether `file`, a TypeScript source file, is one of TypeScript's own library files, by where it is. */
export declare function isTypeScriptLibrary(file: { isDeclarationFile: boolean; fileName: string } | undefined): boolean;

/** Whether `declaration`, a TypeScript node, is declared in one of TypeScript's own library files. */
export declare function declaredInTypeScriptLibrary(declaration: { getSourceFile(): { isDeclarationFile: boolean; fileName: string } }): boolean;
