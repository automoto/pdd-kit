import «tlc-outcome-rules.def»

set_option velvet.semantics.termination "total"

/-! The lengths of the line prefixes the TLC rule checks for, as Lean counts them. -/
theorem errorPrefixLength : "Error: ".length = 7 := by decide
theorem simulationPrefixLength : "Running Random Simulation".length = 25 := by decide
theorem depthFirstPrefixLength : "Running depth-first search".length = 26 := by decide
theorem symmetryWarningLength : "Warning: Declaring symmetry during liveness checking is dangerous".length = 65 := by decide

prove_correct isCompletionLine by
  velvet_vcgen [isCompletionLine] with finish [Pure.isCompletionLine]

prove_correct startsWithText by
  velvet_vcgen [startsWithText] with finish [Pure.startsWithText]

prove_correct isTraceHeader by
  velvet_vcgen [isTraceHeader] with finish [Pure.isTraceHeader]

prove_correct isErrorLine by
  velvet_vcgen [isErrorLine] with (expose_names; try finish)
  all_goals (simp only [Pure.isErrorLine, Pure.startsWithText, Pure.isTraceHeader, errorPrefixLength] at *; grind)

prove_correct isSimulationLine by
  velvet_vcgen [isSimulationLine] with (expose_names; try finish)
  all_goals (simp only [Pure.isSimulationLine, Pure.startsWithText, simulationPrefixLength] at *; grind)

prove_correct isDepthFirstLine by
  velvet_vcgen [isDepthFirstLine] with (expose_names; try finish)
  all_goals (simp only [Pure.isDepthFirstLine, Pure.startsWithText, depthFirstPrefixLength] at *; grind)

prove_correct isSymmetryLivenessWarning by
  velvet_vcgen [isSymmetryLivenessWarning] with (expose_names; try finish)
  all_goals (simp only [Pure.isSymmetryLivenessWarning, Pure.startsWithText, symmetryWarningLength] at *; grind)

prove_correct completeRun by
  velvet_vcgen [completeRun] with finish [Pure.completeRun]

prove_correct tlcVerdict by
  velvet_vcgen [tlcVerdict] with (expose_names; try finish)
  all_goals (simp only [Pure.tlcVerdict, Pure.completeRun] at *; grind)

namespace TlcOutcomeRules

/-- Whether a text is in an array chosen by a condition: in the array the condition chose. -/
theorem memIte {c : Prop} [Decidable c] (a b : Array String) (x : String) :
    x ∈ (if c then a else b) ↔ (c ∧ x ∈ a) ∨ (¬c ∧ x ∈ b) := by
  split <;> simp_all

/-- Whether an array chosen by a condition is empty: the array the condition chose is. -/
theorem iteEqEmpty {c : Prop} [Decidable c] (a b : Array String) :
    (if c then a else b) = #[] ↔ (c ∧ a = #[]) ∨ (¬c ∧ b = #[]) := by
  split <;> simp_all

/-- A property of every member of an array holds at each of its indexes. -/
theorem forallIndex (a : Array String) (P : String → Prop) (h : ∀ x ∈ a, P x) : ∀ k < a.size, P a[k]! := by
  intro k hk
  rw [getElem!_pos a k hk]
  exact h _ (Array.getElem_mem hk)

/-- Every reason the rule names is one of its nine codes. -/
theorem reasonsClosed (seen : TlcSeen) : ∀ x ∈ Pure.uncheckedReasons seen,
    x = "timeout" ∨ x = "simulation" ∨ x = "depth-first" ∨ x = "not-completed" ∨ x = "not-counted" ∨
      x = "left-on-queue" ∨ x = "liveness-under-symmetry" ∨ x = "checks-nothing" ∨ x = "failed-exit" := by
  intro x hx
  simp only [Pure.uncheckedReasons, Array.mem_append, memIte] at hx
  simp at hx
  grind

end TlcOutcomeRules

prove_correct uncheckedReasons by
  velvet_vcgen [uncheckedReasons] with (expose_names; try finish)
  case ensures_11 => exact TlcOutcomeRules.forallIndex _ _ (TlcOutcomeRules.reasonsClosed seen)
  all_goals (simp [Pure.uncheckedReasons, TlcOutcomeRules.memIte, TlcOutcomeRules.iteEqEmpty]; try grind)
