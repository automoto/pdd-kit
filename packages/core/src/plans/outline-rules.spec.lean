import «outline-rules.types»

/-! Facts the proofs of `outline-rules.ts` need: one step of each pure reader, as the loops take it. -/

namespace OutlineRules

theorem classRun_stop (text : String) (i : Nat) (kind : Int)
    (h : ¬ (i < text.length ∧ Pure.inClass (JSString.slice text i (i + 1)) kind = true)) :
    (Pure.classRun text i kind).n = 0 := by
  rw [Pure.classRun]
  by_cases hi : i ≥ text.length
  · simp [hi]
  · have hc : Pure.inClass (JSString.slice text i (i + 1)) kind = false := by
      cases e : Pure.inClass (JSString.slice text i (i + 1)) kind
      · rfl
      · exact absurd ⟨by omega, e⟩ h
    simp [hi, hc]

theorem classRun_step (text : String) (i : Nat) (kind : Int)
    (hi : i < text.length) (hc : Pure.inClass (JSString.slice text i (i + 1)) kind = true) :
    (Pure.classRun text i kind).n = 1 + (Pure.classRun text (i + 1) kind).n := by
  rw [Pure.classRun]
  have : ¬ i ≥ text.length := by omega
  simp [this, hc]

theorem decodedFrom_end (text : String) (i : Nat) (h : ¬ i < text.length) : Pure.decodedFrom text i = "" := by
  rw [Pure.decodedFrom]
  have : i ≥ text.length := by omega
  simp [this]

theorem decodedFrom_reference (text : String) (i : Nat) (h : i < text.length)
    (hn : 0 < (Pure.referenceLength text i).n) :
    Pure.decodedFrom text i = Pure.referenceText text i (Pure.referenceLength text i).n ++
      Pure.decodedFrom text (i + (Pure.referenceLength text i).n) := by
  rw [Pure.decodedFrom]
  have : ¬ i ≥ text.length := by omega
  simp [this, hn]

theorem decodedFrom_character (text : String) (i : Nat) (h : i < text.length)
    (hn : ¬ 0 < (Pure.referenceLength text i).n) :
    Pure.decodedFrom text i = JSString.slice text i (i + 1) ++ Pure.decodedFrom text (i + 1) := by
  rw [Pure.decodedFrom]
  have : ¬ i ≥ text.length := by omega
  simp [this, hn]

end OutlineRules
