/-
  What the proofs of artifact-rules.ts use: each character rule's Pure mirror read as its contract states it, and a
  check over the places below `i + 1` read as the one over the places below `i` and the check at `i`.
-/
import «artifact-rules.types»

namespace ArtifactRules

/-- The hex digit rule, as its contract states it. -/
theorem isLowerHexDigit_iff (c : String) :
    Pure.isLowerHexDigit c = true ↔ c.length = 1 ∧ ("0" ≤ c ∧ c ≤ "9" ∨ "a" ≤ c ∧ c ≤ "f") := by
  simp [Pure.isLowerHexDigit]

/-- The letter rule, as its contract states it. -/
theorem isAsciiLetter_iff (c : String) :
    Pure.isAsciiLetter c = true ↔ c.length = 1 ∧ ("A" ≤ c ∧ c ≤ "Z" ∨ "a" ≤ c ∧ c ≤ "z") := by
  simp [Pure.isAsciiLetter]

/-- The rule for a character of a folder inside another, as its contract states it. -/
theorem breaksAt_iff (path : String) (k : Int) :
    Pure.breaksAt path k = true ↔
      JSString.slice path k (k + 1) = "\\" ∨
        JSString.slice path k (k + 1) = "/" ∧ (k = 0 ∨ k + 1 = ↑path.length ∨ JSString.slice path (k + 1) (k + 2) = "/") ∨
          JSString.slice path k (k + 2) = ".." ∧ (k = 0 ∨ JSString.slice path (k - 1) k = "/") ∧
            (k + 2 = ↑path.length ∨ JSString.slice path (k + 2) (k + 3) = "/") := by
  unfold Pure.breaksAt
  by_cases h1 : JSString.slice path k (k + 1) = "\\" <;>
    by_cases h2 : JSString.slice path k (k + 1) = "/" ∧ (k = 0 ∨ k + 1 = ↑path.length ∨ JSString.slice path (k + 1) (k + 2) = "/") <;>
    simp_all

end ArtifactRules
