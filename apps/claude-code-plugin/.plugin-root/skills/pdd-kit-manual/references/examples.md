# Example prompt interpretations

These map typical prompts to the next action. They are not results.

| User prompt | Interpretation and next action |
| --- | --- |
| "Build a verified refund calculator from scratch." | Start with `pdd-plan`. Draw the request, limit check and both results. Recommend Lean by default. Show which rules can be proved and what the balance store must guarantee. |
| "What would a fast, accessible editor look like? Just propose the design." | Give the [architecture proposal](../../pdd-plan/references/architecture.md) in chat. Compare the same edit on the viable stacks, including proof effort and remaining trust. Don't scaffold. |
| "Port our Rust workspace into a new Lean library." | Follow the [Lake package layout](../../lean4/SKILL.md#package-layout). Map the old APIs to Lean modules, not one folder per Rust crate. |
| "Port the Python refund calculator into a new project and prove it preserves the refund limit." | Use Lean for the new target. Use Python as the behavior reference. Map the APIs and compare results on shared cases. |
| "Migrate the calculator into our existing Rust service." | Keep the target service in Rust. Follow its modules and check the code with Verus. |
| "Start a new verified TypeScript library." | Honor the explicit target. Use TypeScript and LemmaScript. |
| "help verify this codebase" | Formal verification of the implementation. Read the source and its behavior, set up what it needs, plan with `pdd-plan`, then use `pdd-prove` when the person asks to prove the ready plan. |
| "verify src/queue.rs, keep its behavior" | Prove the queue against its intended contracts, keeping its behavior, errors and state changes as they are. Clarify a conflict instead of redesigning the code to ease the proof. |
| "verify our Python billing service" | No backend proves Python in place. Plan a TLA+ model beside each state machine or protocol in the billing source, tied to the code by trace replay; the rest stays a trusted boundary with tests. Say plainly what is only tested. |
| "can our Go rate limiter be verified where it is, or do we need a model?" | A which-tool question: answer inline from `pdd-kit tool backend internal/limiter/limiter.go`, never from memory, and say what each route would prove and leave to tests. |
| "prove src/queue.rs against the contracts I approved" | Use `pdd-prove`. If the plan is missing, document the unchanged contracts with `create-plan-artifact`. Check the plan and get independent review before proving. |
| "does `clamp` ever return a value above `hi`?" | One pure function: answer inline with the backend's skill by checking the property or hunting for a counterexample. Report the check and its result, not a reviewed proof. |
| "write the contract for `parseSize`, and also how the upload queue retries it" | Starts with one function, but the queue adds stateful, async behavior: plan the whole request with `pdd-plan`, and say why it isn't inline. |
| "quickly: what does this precondition rule out?" | Explain inline from the contract and source with `create-plan-artifact`. |
| "verify every API route and the web app" | One pair per entrypoint in `plans/` and `research/` under the owning module, even when several share state. Plan one at a time, the riskiest first. Say the order before starting. |
| "verify the checkout page" | A frontend screen: plan it as a state machine (states, user actions, server replies, failures), proven in place on its component, state handling included, when its backend takes that code, and modelled otherwise. Never call UI out of scope. |
| "verify this repo by running tests only" | Run the tests and report them as empirical evidence, with no formal claim and no setup. |
| "plan only: how would we verify this codebase?" | Plan documentation only: paired plans and research with module indexes. No formal source edits, setup or proving. |
| "explain only: what does the current proof guarantee?" | Explain existing guarantees and trust limits from `create-plan-artifact` and the source, changing nothing. Use a one-line diagram to locate the checked step. |
