// A credential's bytes leave pdd-kit only through a child's environment, a child's standard input, or an HTTP header to the
// origin the credential is bound to; everywhere else it shows as `***`. Plain JavaScript, so a bare `node` running one of
// pdd-kit's scripts from node_modules loads it too. secret.d.mts types it.

import { Buffer } from "node:buffer";
import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { inspect } from "node:util";

export const shownSecret = "***";

const live = new Set();
const collected = new FinalizationRegistry(ref => live.delete(ref));

/** `value` as encodeURIComponent gives it; undefined for text it refuses, such as a lone surrogate. */
const uriEncoded = value => {
  try {
    return encodeURIComponent(value);
  } catch {
    return undefined;
  }
};

const webScheme = protocol => protocol === "ws:" ? "http:" : protocol === "wss:" ? "https:" : protocol;
/** Text that names an origin and nothing more: a scheme, `//`, an authority with no user, space or control character, and at most a `/` after it. */
const originAlone = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^/?#\\@\s\0-\x1f\x7f]+\/?$/;
/** Whether `hostname`, as a URL gives it, is this machine's loopback as the plaintext bearer rule takes it: localhost, 127.0.0.0/8 or [::1]. */
const onLoopback = hostname => hostname === "localhost" || hostname === "[::1]" || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname);

/**
 * `origin` as the URL parser writes it, such as `https://api.github.com`, when it is an origin alone, https or plain http
 * to this machine's loopback; it throws otherwise. Every bound credential's origin is made here, once, as a string.
 */
function boundOrigin(origin) {
  if (typeof origin !== "string" || !originAlone.test(origin)) {
    throw new Error("Refused to bind a credential to anything but an origin alone: a scheme and a host, with no user, password, path, query or fragment.");
  }
  let target;
  try {
    target = new URL(origin);
  } catch {
    throw new Error("Refused to bind a credential to a destination that isn't a URL.");
  }
  if (target.username || target.password || target.pathname !== "/" || target.search || target.hash) {
    throw new Error("Refused to bind a credential to anything but an origin alone: a scheme and a host, with no user, password, path, query or fragment.");
  }
  if (target.protocol !== "https:" && !(target.protocol === "http:" && onLoopback(target.hostname))) {
    throw new Error("Refused to bind a credential to an origin it would reach unencrypted: only https, or plain http to this machine's loopback.");
  }
  return target.origin;
}

/** The origin a request to `url` goes to, with ws(s) taken as http(s), and its host as given; undefined when `url` isn't a URL. */
const requestOrigin = url => {
  try {
    const target = new URL(url);
    return { protocol: webScheme(target.protocol), hostname: target.hostname, origin: `${webScheme(target.protocol)}//${target.host}` };
  } catch {
    return undefined;
  }
};

export class Secret {
  #value;
  #origin;
  #ref;

  constructor(value, origin, key) {
    if (key !== constructing) throw new TypeError("A Secret is made by Secret.of, Secret.fromEnv or Secret.fromFile.");
    this.#value = value;
    this.#origin = origin;
    this.#ref = new WeakRef(this);
    live.add(this.#ref);
    collected.register(this, this.#ref, this.#ref);
  }

  static of(value, options = {}) {
    const origin = options.origin === undefined ? undefined : boundOrigin(options.origin);
    const trimmed = value?.trim();
    return trimmed ? new Secret(trimmed, origin, constructing) : undefined;
  }

  static fromEnv(env, name, options = {}) {
    return Secret.of(env[name], options);
  }

  static fromFile(path, options = {}) {
    const read = options.read ?? (file => readFileSync(file, "utf8"));
    let text;
    try {
      text = read(path);
    } catch {
      return undefined;
    }
    return Secret.of(text, options);
  }

  static redact(text, options = {}) {
    const mask = options.mask ?? shownSecret;
    const values = new Set();
    for (const ref of live) {
      const secret = ref.deref();
      if (secret) values.add(secret.#value);
    }
    for (const value of options.also ?? []) if (value) values.add(value);
    return masked(text, credentialSpans(text, values), mask);
  }

  boundTo(origin) {
    if (this.#origin !== undefined) throw new Error("Refused to bind a credential that already has an origin of its own.");
    return new Secret(this.#value, boundOrigin(origin), constructing);
  }

  envFor(name) {
    return { [name]: this.#value };
  }

  stdin() {
    return this.#value;
  }

  sameAs(other) {
    if (typeof other !== "object" || other === null || !(#value in other)) return false;
    // UTF-16 code units, as JavaScript compares text, so lone surrogates stay apart. Both are padded to the longer one's
    // length, so the time taken says nothing of where they differ; it grows with that length alone.
    const mine = Buffer.from(this.#value, "utf16le");
    const theirs = Buffer.from(other.#value, "utf16le");
    const length = Math.max(mine.length, theirs.length);
    const left = Buffer.alloc(length);
    const right = Buffer.alloc(length);
    mine.copy(left);
    theirs.copy(right);
    const sameBytes = timingSafeEqual(left, right);
    const sameLength = mine.length === theirs.length;
    return sameBytes && sameLength;
  }

  headerFor(url, env = process.env) {
    if (this.#origin === undefined) throw new Error("Refused to send a credential that has no origin of its own.");
    const target = requestOrigin(url);
    if (!target) throw new Error("Refused to send a credential to a destination that isn't a URL.");
    if (target.origin !== this.#origin) throw new Error("Refused to send a credential to an origin other than its own.");
    if (target.protocol !== "https:" && !(target.protocol === "http:" && onLoopback(target.hostname))) {
      throw new Error("Refused to send a credential unencrypted: only https, or plain http straight to this machine's loopback.");
    }
    if (target.protocol === "http:" && (env.HTTP_PROXY || env.http_proxy)) {
      throw new Error("Refused to send a credential unencrypted through an HTTP proxy: unset HTTP_PROXY and http_proxy, or use https.");
    }
    if (/[\0-\x1f\x7f]/.test(this.#value)) throw new Error("Refused to send a credential that holds a control character, which no header may carry.");
    return `Bearer ${this.#value}`;
  }

  dispose() {
    live.delete(this.#ref);
    collected.unregister(this.#ref);
  }

  toString() {
    return shownSecret;
  }

  toJSON() {
    return shownSecret;
  }

  [Symbol.toPrimitive]() {
    return shownSecret;
  }

  [inspect.custom]() {
    return shownSecret;
  }
}

const constructing = Symbol("Secret");

export const redactSecrets = (text, options) => Secret.redact(text, options);

/**
 * Each credential shape: its pattern, the group of a match that is the credential (0 for all of it), and the matches
 * that are none. A deployment adds its own with addCredentialShapes; none is ever taken away.
 */
const shapes = [
  { pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{12,}\b/dg, group: 0 },
  { pattern: /\bgithub_pat_[A-Za-z0-9_]{12,}\b/dg, group: 0 },
  { pattern: /\bsk-(?:proj-|ant-[a-z0-9-]+-)?[A-Za-z0-9_-]{20,}\b/dg, group: 0 },
  { pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/dg, group: 0 },
  { pattern: /\b(?:Bearer|Basic|Token)\s+([A-Za-z0-9._~+/=-]{12,})/dgi, group: 1 },
  { pattern: /https?:\/\/[^/\s:@]+:([^/\s@]+)@/dgi, group: 1 },
];

/**
 * Adds credential shapes redactSecrets masks from now on, alongside the ones above: each a pattern with the `d` and `g`
 * flags, the group of a match that is the credential, and optionally the matches that are none. Shapes are only ever
 * added, so what redactSecrets masks only grows.
 */
export function addCredentialShapes(more) {
  for (const { pattern, group, none } of more) {
    if (!pattern.global || !pattern.hasIndices) throw new TypeError("A credential shape's pattern needs the d and g flags.");
    shapes.push({ pattern: new RegExp(pattern.source, pattern.flags), group, none });
  }
}

/**
 * Where in `text` a credential is: every occurrence of each of `values`, as it is and URL-encoded, and every
 * credential shape, all found in `text` as given, so that masking one can neither hide nor make another.
 */
function credentialSpans(text, values) {
  const spans = [];
  for (const value of values) {
    for (const form of new Set([value, uriEncoded(value)])) {
      if (!form) continue;
      for (let at = text.indexOf(form); at !== -1; at = text.indexOf(form, at + 1)) spans.push([at, at + form.length]);
    }
  }
  for (const { pattern, group, none } of shapes) {
    for (const match of text.matchAll(pattern)) {
      const span = match.indices[group];
      if (span && !none?.(match)) spans.push(span);
    }
  }
  return spans;
}

/** `text` with each run of overlapping or touching `spans` replaced by one `mask`. */
function masked(text, spans, mask) {
  let out = "";
  let at = 0;
  let run;
  for (const [start, end] of [...spans].sort((a, b) => a[0] - b[0])) {
    if (run && start <= run[1]) {
      run[1] = Math.max(run[1], end);
      continue;
    }
    if (run) out += `${text.slice(at, run[0])}${mask}`, at = run[1];
    run = [start, end];
  }
  if (run) out += `${text.slice(at, run[0])}${mask}`, at = run[1];
  return out + text.slice(at);
}
