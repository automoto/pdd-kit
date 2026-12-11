/** One entry of a zip archive as zipEntries reads it. */
export interface ZipEntry {
  /** Its name, decoded as UTF-8. */
  name: string;
  /** Its compression method: 0 stored, 8 deflated, 93 zstd. */
  method: number;
  /** How many bytes it takes in the archive. */
  compressed: number;
  /** Where its local header starts. */
  local: number;
  /** Where its compressed bytes start. */
  data: number;
}
/** Each entry of the zip archive `file`, in its central directory's order; it throws on an archive the rules refuse. */
export declare function zipEntries(file: string): ZipEntry[];
/** The bytes of `entry` (one of zipEntries(file)) in the zip archive `file`. */
export declare function readZipEntry(file: string, entry: ZipEntry): Buffer;
/** The bytes of the entry named `name` in the zip archive `file`. */
export declare function zipEntry(file: string, name: string): Buffer;
