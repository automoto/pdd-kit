/**
 * One SHA-256 over a folder's files: each entry's path, whether it is a regular file, and a regular file's bytes. It
 * refuses a folder holding a name that isn't UTF-8 or holds an LF (`\n`). For a folder of only folders and regular files,
 * with no backslash or carriage return in a name, it is what
 * `find . -type f -print0 | LC_ALL=C sort -z | xargs -0r sha256sum | sha256sum` writes on Linux.
 */
export function sha256Tree(folder: string): Promise<string>;
