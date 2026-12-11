/** One entry of a tool folder pack-zip packs: its name with `/`, what it is, its path on disk, its Unix mode and size. */
export interface PackEntry {
  name: string;
  kind: "folder" | "file" | "link";
  path: string;
  mode: number;
  size: number;
  target?: string;
}
/** Every entry under `root` for an archive of `platform`, sorted bytewise; it throws on a link that leaves `root`. */
export declare function collect(root: string, platform: string): PackEntry[];
/** Packs `folder` into the zip archive `out` for `platform`; returns what pack-zip.mjs prints. */
export declare function pack(folder: string, out: string, platform: string): Promise<{ file: string; platform: string; sha256: string; size: number; entries: number; zip64: boolean }>;
