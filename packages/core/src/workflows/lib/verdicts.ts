import { Type, type Static } from "typebox";

/**
 * What an evidence entry's command is: the literal string that ran, so a reviewer can rerun it and find it in the
 * transcript. A Pulse plan's verifier once cited paraphrases ("<backend check script verbatim: …>", "same commands") for
 * runs it really made (P8).
 */
export const literalCommand = "the literal command string exactly as it was passed to bash, copied character for character, never a summary or description of it, a placeholder such as `<scratch>` or `<...>` in place of a real path or argument, an ellipsis, or \"same as above\". A command too long to cite whole goes in a script file in the scratch directory first, and the evidence cites running it: `sh <its path>`.";

/**
 * The evidence an equivalence review cites and the review the spec-quality gate reads (`--review`): each decision on a
 * claimed-equivalent mutant, backed by the commands the reviewer ran. No code here judges a spec or a proof.
 */
const strict = { additionalProperties: false } as const;

/** A string enum: a union of constants, which strict sampling accepts, typed as the union of its values. */
const oneOf = <const Values extends readonly string[]>(values: Values, description: string) =>
    Type.Unsafe<Values[number]>(Type.Union(values.map(value => Type.Literal(value)), { description }));

/** The attestations a piece of evidence can support. */
export const evidenceChecks = [
    "build", "soundness", "completeness", "non-vacuity", "reachability", "spot", "faithfulness", "cheats", "citation",
    "statements", "negation", "witness", "goal-shape", "mutation", "security", "integration",
] as const;

/** One machine-checked fact the verifier produced itself: the command it ran, its real exit code and output, and the file it ran on. */
export const evidenceSchema = Type.Object({
    check: oneOf(evidenceChecks,
        "The attestation this run supports: build (the checker passes on the current files), soundness (the spec accepts every test in T), completeness (it rejects the mutated outputs), non-vacuity, reachability, spot (a SPOT proven or refuted), faithfulness (the model matches the code), cheats (a cheat-catalogue hunt), citation (a resolved question's source supports its answer), statements (proven statements against the published ones), negation (the negated goal), witness (a violating input installed as a precondition), goal-shape, mutation, security (an exploit attempt), integration (host build, integration test or CI gate)."),
    unit: Type.String({ description: "The unit this run is about, by its name; empty when it covers the whole build." }),
    claim: Type.String({ description: "What this run shows, in one sentence." }),
    command: Type.String({ description: `The command that was run, with its working directory when it matters: ${literalCommand} Copy it as it was run; never a command nobody ran.` }),
    exit_code: Type.Integer({ description: "That command's real exit code." }),
    output: Type.String({ description: "The lines of its output that carry the result, copied, not paraphrased." }),
    artifact: Type.String({ description: "The path of the proof, refutation, SPOT or checked file the command ran on." }),
}, strict);
export type Evidence = Static<typeof evidenceSchema>;

/** Whether a piece of evidence names what a person needs to replay it: the command, its output and the file it ran on. */
export const isCited = (evidence: Pick<Evidence, "command" | "output" | "artifact">) =>
    evidence.command.trim() !== "" && evidence.output.trim() !== "" && evidence.artifact.trim() !== "";

/** What a mutation run mutated: the spec, the model of the code, or the code (or annotated source) itself. */
export const mutationKinds = ["spec", "model", "code"] as const;
export type MutationKind = (typeof mutationKinds)[number];

/** An equivalence reviewer's answer for one claim. */
const equivalenceDecisionSchema = Type.Object({
    key: Type.String({ description: "The claim's key, exactly as given." }),
    decision: Type.Union([Type.Literal("equivalent"), Type.Literal("distinguishable"), Type.Literal("unsure")], {
        description: "equivalent: no input can tell the mutant from the original, which the evidence shows (a proof of equality in the backend, or the two compared on the generated inputs and every edge case, together with a reading of why no other input differs). distinguishable: an input makes them differ, given in input. unsure: the reviewer could not settle it, which counts as not equivalent.",
    }),
    input: Type.String({ description: "For distinguishable, the input and both outputs; empty otherwise." }),
    reason: Type.String({ description: "Why, in a sentence or two." }),
    evidence: Type.Array(evidenceSchema, { description: "Each command the reviewer ran to decide it, with its exit code, output and file." }),
}, strict);

export const equivalenceReviewSchema = Type.Object({
    decisions: Type.Array(equivalenceDecisionSchema, { description: "One decision per claim the reviewer was given." }),
}, strict);
export type EquivalenceReview = Static<typeof equivalenceReviewSchema>;
