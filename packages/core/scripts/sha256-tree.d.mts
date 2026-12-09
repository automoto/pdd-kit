/** One SHA-256 over a folder's files, as `find . -type f | LC_ALL=C sort | sha256sum | sha256sum` writes it on Linux. */
export function sha256Tree(folder: string): Promise<string>;
