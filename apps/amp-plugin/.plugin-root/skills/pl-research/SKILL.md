---
name: pl-research
description: >
  Find and cite programming-languages and verification papers through pdd-kit's pldb server to ground a
  spec, model, proof, attack or review in invariants, spec shapes and pitfalls others found. Use whenever
  someone asks for related work, prior art, papers, citations or precedent for code being verified, or how
  widely used projects build the same component. Compare similar products when proposing architecture and features.
license: MIT
---

# Find and cite programming languages research

Use this guide to find and cite research while you specify, model, or verify code. PLDB indexes titles,
abstracts, citations, and digital object identifiers (DOIs), not full text.
pdd-kit connects your agent to the read-only `pldb` Model Context Protocol (MCP) server
(`https://pldb.kirancodes.me/mcp`) where the agent takes MCP servers. You don't need to sign in.
Skip the search when the code, the person, or a settled decision already answers the question.

## Use the search tools

The following table lists the available tools:

| Tool | Use it for |
|---|---|
| `search_papers` | Find papers by `query`, with optional `venues`, `from_year`, `to_year`, `awards_only`, `sort`, `limit` (at most 50), `offset`, `cites`, and `cited_by`. Use an empty query to browse by filters. |
| `get_paper` | Fetch one paper's full record by `key` from `search_papers` or by `doi`. |
| `get_citations` | Find papers related to a `key` from `search_papers`. Choose `direction`: `cites`, `cited_by`, `together`, or `same_references`. |
| `list_venues` | List the venue IDs, paper counts, and year ranges. |

Your agent lists these tools under the server's name, `pldb`; many agents show them with a prefix, such as
`mcp__pldb__search_papers`. For example, to find the five most cited papers with `linearizability` in the
title, call `search_papers` with these arguments:

```json
{ "query": "title:linearizability", "sort": "cited", "limit": 5 }
```

The result lists the papers in `results` and the number of matches in `total`. Copy a paper's `key` from that
list to fetch its full record or its citations. An error result holds the server's message.

If your agent has no `pldb` tools, continue without PLDB and say in your result that no literature check ran.

## Start from related work

The unit is some kind of component that someone has probably specified or verified before. Find that
work first and build on it:

1. **Name the component** in the words a paper would use: a lock-free queue, a URL parser, an
   access-control check, a B-tree, a rate limiter, a session state machine, a decimal formatter.
2. **Search for it.** Two or three good papers are enough.
3. **Follow the best hit** with `get_citations` (`direction: "together"` first).
4. **Take their building blocks**: the invariant each maintains, the abstraction function or refinement
   layers, the spec's shape (pre/post, state machine, linearizability, noninterference), how the proof
   splits into lemmas, and the bugs or spec gaps it reports.
5. **Combine them** when no paper covers the whole unit (a queue's invariant with a parser's
   well-formedness predicate, say).
6. **Name what is new**: say which part of the design no paper covers, so it gets the most review.
7. **Turn their choices into questions or calls.** Each choice the papers had to make (linearizable or
   sequentially consistent, stable or unstable, which rounding mode, which malformed inputs are
   rejected) is a question for the person only when it changes what the code must do and the code and
   the request don't settle it; ask it as the invariant it decides. Make every other choice yourself,
   with the paper as its precedent, and record it as an assumed decision the person can override.
8. **Keep the proof modular**, as the related work did: small invariants with their own lemmas, one
   abstraction per layer, ghost state only where a paper needed it. A lemma that would fit another unit
   of the same kind is the right size.

What to look for depends on the stage:

| Stage | Look for |
|---|---|
| Gathering intent | established specifications and known pitfalls of the domain (linearizability, sort stability, URL parsing, decimal rounding), and the choices related work had to make |
| Modeling source code | the language's semantics papers and tools (JSCert, KJS, and ESMeta for JavaScript), to decide which behaviors the model keeps and which probes matter |
| Drafting and triaging specs | the invariants, abstraction functions, and spec idioms similar components used, and their known spec gaps |
| Proving | the invariants, ghost state, and lemma decomposition used for the data structure or algorithm |
| Attacking | known attacks on this kind of code and bugs found in similar verified components |
| Reviewing | a plan's claims about guarantees and limits, against the literature |

## Compare user experiences

When advising the person directly, [show the system](../pdd-voice/SKILL.md#show-the-system) and mark
where the comparison changes a decision. Lead with the implication, not a bibliography.

For a new system or migration, find widely used projects that solve the same user problem, not just
projects written in the same language. Prefer two with different approaches when available. Check the
specific task in first-party documentation, source, release notes or a reproducible example. Product
behavior needs product evidence, not a paper title or a popularity claim.

- Link each observation to the source you checked. Distinguish visible behavior from guesses about internals.
- Explain what problem the practice solves, where it fits poorly, and what to adopt, adapt or defer here.
  Include failure recovery and accessibility, not just the happy path.
- Translate the idea into a candidate correctness or security property and a case that would distinguish it.
  Record the source and limitations in research. A precedent is not a requirement or a proof.
- If sources are unavailable, say what you couldn't verify. Offer clearly labeled design hypotheses
  without invented examples, links, benchmarks or claims about another product.

## Nudge toward proven practice

Compare the unit with how popular, long-maintained projects build the same component: the Rust, Go, or
Java standard libraries, SQLite, PostgreSQL, the Linux kernel, Chromium, LLVM, OpenSSL, or BoringSSL, and
verified ones such as seL4, CompCert, HACL*, Iris, or the Verus and Dafny standard libraries. PLDB finds
the papers written about many of them.

When the code falls short of their practice in a way that matters (an unchecked overflow, a missing
bound, a memory ordering weaker than the data needs, a lock held across I/O, a parser that accepts what
the standard rejects, an API easy to misuse), suggest the change:

- Name the project and the practice, and say what it buys in one sentence. Keep to the few that matter
  most; taste alone is no reason.
- A suggestion is the person's to take. Record it in the operation's research or in your result. It becomes a
  question only when it changes what the code must do, asked as the invariant it decides. Spec and code stay as they are until the person takes it.
- Name only a project and a practice you know well or checked here. An invented one, or an invented
  link, misleads the person you are advising.

## Write a query

- Words are ANDed and stemmed: `separation logic concurrent` needs all three.
- `"exact phrase"` keeps words together; `-word` drops papers that mention it.
- `author:Reynolds`, `title:linearizability`, and `abstract:refinement` search one field.
- Narrow with `venues: ["popl", "cav"]` and a year range such as `from_year: 2010`; `sort: "cited"` puts
  the most cited first.
- Start broad, then narrow. Two or three queries usually find the paper; more seldom do.

## Follow a paper

- `direction: "together"` lists the papers most often cited alongside it: the quickest way to find what
  to read next.
- `direction: "same_references"` finds papers that build on the same work.
- `cites` lists earlier work the paper cites. `cited_by` lists later work that cites the paper.
- Citations count only between papers in PLDB, so a missing link is no evidence of anything.

## Read the full paper

PLDB holds abstracts, not full text. If a record has an `open_access_url`, try it first. Otherwise,
use the DOI link. A full paper costs far more time and context than
its abstract, so read in full only the two or three papers the result rests on, and in each only the part
you take from it (the spec, the invariant, the lemma split, the bugs it reports): get its text once and
search it for those parts rather than paging through it. The abstract is enough to choose a paper and to
cite its main claim. Say which of the two you read for each source: an abstract or the paper.

## Rules

- Keep to a few requests per second. The server is shared.
- Cite each paper the plan relies on in the [corresponding research](../create-plan-artifact/references/layout.md#write-the-pair),
  or once at the nearest common owner for shared evidence. Link to the finding from the plan. Use the paper's
  record: `Source: <Title>. <Venue> <Year>. DOI <doi>. <The finding and the invariant that relies on it>.`
  Outside a plan, use the same line wherever the person asked for the results.
- An abstract is not proof. A paper's claim never raises a requirement's evidence tier; only a check
  that ran on this code does.
- Literature informs judgment. It never overrides the user's intent or a settled decision. When a paper
  disagrees with either, say so and leave the decision with the person.
- If PLDB is unreachable or returns errors, continue without it and note in your result that no
  literature check ran. A paper you name from memory then is unchecked: say so beside it, and give no DOI
  you didn't read from a record.
