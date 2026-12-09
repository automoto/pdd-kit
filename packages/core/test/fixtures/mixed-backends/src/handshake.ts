export type Phase = "idle" | "challenged" | "granted" | "denied";
export type ServerState = { phase: Phase; nonce: number; answer: number };

export const initial: ServerState = { phase: "idle", nonce: 0, answer: 0 };

export function challenge(state: ServerState, nonce: number): ServerState {
  if (state.phase !== "idle") return state;
  return { phase: "challenged", nonce, answer: 0 };
}

export function respond(state: ServerState, answer: number): ServerState {
  if (state.phase !== "challenged") return state;
  return { phase: answer === state.nonce ? "granted" : "denied", nonce: state.nonce, answer };
}
