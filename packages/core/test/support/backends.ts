import { modelRoot } from "../../src/backends/layout.ts";
import type { ArtifactRelation, BackendId, ProofBackend, Support, Unit } from "../../src/backends/types.ts";

const noop = { argv: ["true"] } as const;

export const inPlace: ArtifactRelation = { kind: "in-place", erasure: noop };
export const model: ArtifactRelation = { kind: "model", differential: noop };
export const extraction: ArtifactRelation = { kind: "extraction", extractor: noop, reference: noop };

export const accepts = (relation: ArtifactRelation) => async (): Promise<Support> => ({ ok: true, relation });
export const refuses = (reasons: readonly string[], fallback?: BackendId) => async (): Promise<Support> =>
    fallback === undefined ? { ok: false, reasons } : { ok: false, reasons, fallback };

/** A backend that does nothing, shaped like a real one, with `overrides` on top. */
export function fakeBackend(overrides: Partial<ProofBackend> & Pick<ProofBackend, "id">): ProofBackend {
    return {
        title: overrides.id,
        languages: [],
        supports: accepts(inPlace),
        setup: {
            pins: [],
            layout: { root: modelRoot(overrides.id), spec: `${modelRoot(overrides.id)}/Spec`, spots: `${modelRoot(overrides.id)}/Spots`, clients: `${modelRoot(overrides.id)}/Clients`, crosscheck: `${modelRoot(overrides.id)}/crosscheck` },
            install: [],
            ready: noop,
        },
        translators: [],
        commands: { check: () => noop, prove: () => noop },
        ci: { install: [], steps: [] },
        skills: [],
        tools: {},
        terms: { trustedBase: [overrides.id], names: [] },
        ...overrides,
    };
}
