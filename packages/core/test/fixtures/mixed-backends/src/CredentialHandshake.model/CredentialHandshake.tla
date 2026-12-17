---- MODULE CredentialHandshake ----
\* The server side of src/handshake.ts. Idealization: a nonce and an answer are numbers in Nonces.
EXTENDS Naturals
CONSTANT Nonces
VARIABLES phase, nonce, answer
vars == <<phase, nonce, answer>> \* synth: every variable, for stuttering and fairness

Init == \* src: export const initial: ServerState = { phase: "idle", nonce: 0, answer: 0 };
    /\ phase = "idle"
    /\ nonce = 0
    /\ answer = 0

Challenge(n) == \* src: export function challenge(state: ServerState, nonce: number): ServerState {
    /\ phase = "idle" \* src: if (state.phase !== "idle") return state;
    /\ phase' = "challenged" \* src: return { phase: "challenged", nonce, answer: 0 };
    /\ nonce' = n
    /\ UNCHANGED answer

Respond(a) == \* src: export function respond(state: ServerState, answer: number): ServerState {
    /\ phase = "challenged" \* src: if (state.phase !== "challenged") return state;
    /\ phase' = IF a = nonce THEN "granted" ELSE "denied" \* src: return { phase: answer === state.nonce ? "granted" : "denied", nonce: state.nonce, answer };
    /\ answer' = a
    /\ UNCHANGED nonce

Next == \* synth: any message the server can take
    \/ \E n \in Nonces : Challenge(n)
    \/ \E a \in Nonces : Respond(a)

Spec == Init /\ [][Next]_vars /\ WF_vars(Next) \* synth: the server takes every message it can
====
