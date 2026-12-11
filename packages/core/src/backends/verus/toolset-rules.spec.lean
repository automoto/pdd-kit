import «toolset-rules.types»

/-!
Lemmas for the proofs of `toolset-rules.ts`: the end and one step of `Pure.scanFrom`, which `lookup`'s loop follows.
-/

namespace VerusToolsetRules

theorem scanFrom_end (lines : Array String) (header key : String) (o f : Bool) (v : String) :
    Pure.scanFrom lines header key lines.size o f v = { found := f, value := v } := by
  rw [Pure.scanFrom]; simp

theorem scanFrom_step (lines : Array String) (header key : String) (i : Nat) (o f : Bool) (v : String) (hi : i < lines.size) :
    Pure.scanFrom lines header key i o f v =
      if Pure.headerOf lines[i]! = header then Pure.scanFrom lines header key (i + 1) true false ""
      else if Pure.headerOf lines[i]! ≠ "" then Pure.scanFrom lines header key (i + 1) false f v
      else if o = true ∧ Pure.keyOf lines[i]! = key ∧ key ≠ "" then Pure.scanFrom lines header key (i + 1) true true (Pure.valueOf lines[i]!)
      else Pure.scanFrom lines header key (i + 1) o f v := by
  conv_lhs => rw [Pure.scanFrom]
  simp [show ¬ (i ≥ lines.size) by omega]

theorem push_get (a : Array String) (x : String) (j : Nat) :
    (a.push x)[j]! = if j < a.size then a[j]! else if j = a.size then x else "" := by
  by_cases h1 : j < a.size
  · simp [h1, Array.getElem_push, show j < a.size + 1 by omega]
  · by_cases h2 : j = a.size
    · subst h2; simp
    · simp [h1, h2, show ¬ j < a.size + 1 by omega]

theorem needName_four (lines : Array String) : Pure.needName lines 4 = Pure.renamedIn lines "rustfmt" := by
  simp [Pure.needName]

theorem needName_five (lines : Array String) : Pure.needName lines 5 = Pure.renamedIn lines "clippy" := by
  simp [Pure.needName]

end VerusToolsetRules
