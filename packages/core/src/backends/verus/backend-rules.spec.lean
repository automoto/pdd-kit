import «backend-rules.types»

/-!
Lemmas for the proofs of `backend-rules.ts`: one step of `Pure.rustFrom`, which the loop in `rustFiles` follows.
-/

namespace VerusBackendRules

theorem rustFrom_keep (files : Array String) (k : Nat) (hk : k < files.size) (h : Pure.isRustName files[k]! = true) :
    Pure.rustFrom files k = #[files[k]!] ++ Pure.rustFrom files (k + 1) := by
  conv_lhs => rw [Pure.rustFrom]
  simp [show ¬ (k ≥ files.size) by omega, h]

theorem rustFrom_skip (files : Array String) (k : Nat) (hk : k < files.size) (h : Pure.isRustName files[k]! = false) :
    Pure.rustFrom files k = Pure.rustFrom files (k + 1) := by
  conv_lhs => rw [Pure.rustFrom]
  simp [show ¬ (k ≥ files.size) by omega, h]

theorem rustFrom_end (files : Array String) (k : Nat) (hk : files.size ≤ k) :
    Pure.rustFrom files k = #[] := by
  rw [Pure.rustFrom]
  simp [show k ≥ files.size by omega]

end VerusBackendRules
