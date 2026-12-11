/** Types for secret.mjs. */

import type { inspect } from "node:util";

/** What a credential shows wherever it is printed, logged, serialized or coerced to text. */
export const shownSecret: "***";

export type SecretOptions = {
  /**
   * The only origin `headerFor` sends the credential to, such as `https://api.github.com`: an origin alone, https or plain
   * http to this machine's loopback, as {@link Secret.boundTo} takes it. Any other origin throws.
   */
  origin?: string;
};

export type RedactOptions = {
  /** What a credential becomes in the text; `***` unless named. */
  mask?: string;
  /** Credential text held outside a {@link Secret}, redacted along with every live one. */
  also?: readonly (string | undefined)[];
};

/**
 * A credential, such as a GitHub token or install auth. It prints, logs, serializes and coerces as `***`.
 * Its bytes leave only through `envFor` (a child's environment), `stdin` (a child's standard input) and `headerFor` (an
 * HTTP header to the origin it is bound to), and `redactSecrets` removes them from any text while it is live.
 */
export class Secret {
  private constructor();
  /** The credential `value` holds, trimmed; undefined when it is empty. */
  static of(value: string | undefined, options?: SecretOptions): Secret | undefined;
  /** The credential the environment variable `name` holds, trimmed; undefined when it is unset or empty. */
  static fromEnv(env: NodeJS.ProcessEnv, name: string, options?: SecretOptions): Secret | undefined;
  /** The credential the file at `path` holds, trimmed; undefined when it can't be read or is empty. */
  static fromFile(path: string, options?: SecretOptions & { read?: (path: string) => string }): Secret | undefined;
  /** Text with every live credential, every one `options.also` names, and every credential-shaped string masked. */
  static redact(text: string, options?: RedactOptions): string;
  /**
   * The same credential bound to `origin`, for the one place that decides it may go there, with `origin`
   * from configuration the person set, never from a server's answer, a redirect, a document or a plan. `origin` is an
   * origin alone, https, or plain http to this machine's loopback. Only a credential with no origin of its own is
   * bound: a token read once for several destinations is read without one, and each destination binds its own copy.
   */
  boundTo(origin: string): Secret;
  /** `{ [name]: credential }`, for a child process's environment. */
  envFor(name: string): Record<string, string>;
  /** The credential, for writing to a child process's standard input. */
  stdin(): string;
  /**
   * Whether `other` holds the same credential, whatever origin each is bound to: their whole texts compared in constant
   * time, so the time taken says nothing of where they differ. Neither one's bytes leave; an object that isn't a Secret
   * is never the same.
   */
  sameAs(other: Secret): boolean;
  /**
   * `Bearer <credential>`, the `authorization` header value that carries the credential to `url`: only when `url`'s
   * origin, with ws(s) taken as http(s), is exactly the one it is bound to, so a host spelled with a trailing dot is
   * another origin; in plain http only straight to this machine's loopback, with neither HTTP_PROXY nor http_proxy set in
   * `env`; never for a credential holding a control character such as CR or LF. A refusal names neither origin, the URL
   * nor the credential.
   */
  headerFor(url: string, env?: NodeJS.ProcessEnv): string;
  /** Stops redactSecrets from looking for this credential, once nothing will print it again. */
  dispose(): void;
  toString(): "***";
  toJSON(): "***";
  [Symbol.toPrimitive](): "***";
  [inspect.custom](): "***";
}

/**
 * Text with every live {@link Secret}, every credential `options.also` names, and every credential-shaped string masked:
 * GitHub, OpenAI and Anthropic tokens, JWTs, authorization header values, URL passwords, and every shape
 * {@link addCredentialShapes} added. Each is found in the text as given, and each run of them is masked once.
 */
export function redactSecrets(text: string, options?: RedactOptions): string;

/**
 * A credential's shape: a pattern with the `d` and `g` flags, the group of a match that is the credential (0 for all of it),
 * and the matches that are none. A match whose group is empty masks nothing.
 */
export type CredentialShape = {
  pattern: RegExp;
  group: number;
  none?: (match: RegExpExecArray) => boolean;
};

/** Adds credential shapes redactSecrets masks from now on; none is ever taken away, so what it masks only grows. */
export function addCredentialShapes(shapes: readonly CredentialShape[]): void;
