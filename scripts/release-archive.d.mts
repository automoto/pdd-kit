/** The pathspecs `git archive` packs a release with. */
export declare const archivePathspecs: readonly string[];
/** Whether a file the pathspecs pack, as a path from the repository's root with `/`, stays in the archive. */
export declare const shipped: (path: string) => boolean;
/** What no shipped file may mention. */
export declare const forbiddenMarkers: readonly string[];
/** The markers `bytes` mentions, or none when it is binary. */
export declare function mentionedMarkers(bytes: Buffer): string[];
/** Why one unpacked archive doesn't hold what its sibling holds, but its own native module; none when it does. */
export declare function archiveDifferences(sibling: string, folder: string): string[];
