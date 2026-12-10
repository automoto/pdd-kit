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
