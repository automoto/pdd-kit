/** Unpacks a zstd-compressed tar archive into `folder` with the system's tar, stripping `strip` leading folders. */
export function untarZstd(archive: string, folder: string, strip?: number): Promise<void>;

/** Unpacks a whole zip archive into `folder`, keeping each file's Unix mode and each link, one entry at a time. */
export function unzip(archive: string, folder: string): Promise<void>;
