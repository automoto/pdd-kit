import «pack-zip-rules.types»

/-!
The facts the proofs of pack-zip-rules.ts use: what `lacksFrom` says of a string's characters, the link rules unfolded
into the conditions their contracts name, that a directory record reads back through the unpacker's ZIP64 rule, and one
unfolding step of each recursive helper at a time, for the spot proofs.
-/

namespace PackZipRules

/-- One character's slice is that character, under LemmaScript's slice, which clamps both bounds to the string. -/
theorem slice_one (s : String) (j : Nat) (h : j < s.toList.length) :
    JSString.slice s (↑j) (↑j + 1) = String.ofList [s.toList[j]] := by
  have hl : s.toList.length = s.length := String.length_toList
  have lo : (if (↑j : Int) < 0 then max 0 ((↑s.length : Int) + ↑j) else min (↑s.length : Int) ↑j).toNat = j := by
    split <;> omega
  have hi : (if (↑j : Int) + 1 < 0 then max 0 ((↑s.length : Int) + (↑j + 1)) else min (↑s.length : Int) (↑j + 1)).toNat =
      j + 1 := by
    split <;> omega
  unfold JSString.slice
  simp only [lo, hi, show j + 1 - j = 1 by omega, List.drop_eq_getElem_cons h]
  rfl

/-- `lacksFrom s x k` holds exactly when no character of `s` from `k` on is `x`. -/
theorem lacks_from (s x : String) (k : Nat) :
    Pure.lacksFrom s x k = true ↔ ∀ ch ∈ s.toList.drop k, String.ofList [ch] ≠ x := by
  induction h : s.length - k generalizing k with
  | zero =>
    have : s.toList.length ≤ k := by rw [String.length_toList]; omega
    rw [Pure.lacksFrom.eq_1]
    simp [show k ≥ s.length by omega, List.drop_eq_nil_of_le this]
  | succ n ih =>
    have hk : k < s.toList.length := by rw [String.length_toList]; omega
    rw [Pure.lacksFrom.eq_1, List.drop_eq_getElem_cons hk, slice_one s k hk]
    simp only [show ¬ k ≥ s.length by omega, ↓reduceIte, List.mem_cons, forall_eq_or_imp]
    by_cases hc : String.ofList [s.toList[k]] = x
    · simp [hc]
    · simp only [hc, ↓reduceIte, ne_eq, not_false_eq_true, true_and]
      exact ih (k + 1) (by omega)

/-- `lacksFrom s x 0` holds exactly when no one-character slice of `s` is `x`. -/
theorem lacks_iff (s x : String) :
    Pure.lacksFrom s x 0 = true ↔ ∀ k : Nat, k < s.length → JSString.slice s (↑k) (↑k + 1) ≠ x := by
  rw [lacks_from]
  simp only [List.drop_zero]
  constructor
  · intro h k hk
    have hk' : k < s.toList.length := by rw [String.length_toList]; exact hk
    rw [slice_one s k hk']
    exact h _ (List.getElem_mem hk')
  · intro h ch hm
    obtain ⟨k, hk, rfl⟩ := List.getElem_of_mem hm
    have := h k (by rw [← String.length_toList]; exact hk)
    rwa [slice_one s k hk] at this

/-- The directory record pack-zip writes reads back, through the unpacker's ZIP64 rule, as the values it was written from. -/
theorem read_back (size compressed offset : Int) :
    (Pure.readBack size compressed offset).ok = true ∧ (Pure.readBack size compressed offset).fileSize = size ∧
      (Pure.readBack size compressed offset).compressedSize = compressed ∧ (Pure.readBack size compressed offset).offset = offset := by
  obtain ⟨hok, hf, hc, ho, -⟩ := zip64Sizes_spec (Pure.directoryRecord size compressed offset).fileSize
    (Pure.directoryRecord size compressed offset).compressedSize (Pure.directoryRecord size compressed offset).offset
    (Pure.directoryRecord size compressed offset).values
  have e : Pure.readBack size compressed offset = zip64Sizes (Pure.directoryRecord size compressed offset).fileSize
      (Pure.directoryRecord size compressed offset).compressedSize (Pure.directoryRecord size compressed offset).offset
      (Pure.directoryRecord size compressed offset).values := rfl
  rw [e]
  unfold Pure.directoryRecord at hok hf hc ho ⊢
  by_cases bs : size ≥ 4294967295 <;> by_cases bc : compressed ≥ 4294967295 <;> by_cases bo : offset ≥ 4294967295 <;>
    simp [bs, bc, bo] at hok hf hc ho ⊢ <;> grind

/-- The relative-target rule, unfolded: its early refusal reads as the conditions its contract names. -/
theorem relative_target_iff (target : String) :
    Pure.relativeTarget target = true ↔ (target ≠ "" ∧ JSString.slice target 0 1 ≠ "/" ∧
      (∀ k : Nat, k < target.length → JSString.slice target (↑k) (↑k + 1) ≠ "\\") ∧
      ¬(Pure.isAsciiLetter (JSString.slice target 0 1) = true ∧ JSString.slice target 1 2 = ":")) := by
  rw [← lacks_iff]
  unfold Pure.relativeTarget
  by_cases h1 : target = "" <;> by_cases h2 : JSString.slice target 0 1 = "/" <;>
    by_cases h3 : Pure.lacksFrom target "\\" 0 = true <;>
    by_cases h4 : Pure.isAsciiLetter (JSString.slice target 0 1) = true <;>
    by_cases h5 : JSString.slice target 1 2 = ":" <;>
    simp_all

/-- The link rule, unfolded: its early refusals read as the conditions its contract names. -/
theorem link_kept_iff (depth : Nat) (target : String) :
    Pure.linkKept depth target = true ↔ (target ≠ "" ∧ JSString.slice target 0 1 ≠ "/" ∧
      (∀ k : Nat, k < target.length → JSString.slice target (↑k) (↑k + 1) ≠ "\\") ∧
      ¬(Pure.isAsciiLetter (JSString.slice target 0 1) = true ∧ JSString.slice target 1 2 = ":") ∧
      Pure.staysInside target 0 depth "" = true) := by
  rw [← lacks_iff]
  unfold Pure.linkKept
  by_cases h1 : target = "" <;> by_cases h2 : JSString.slice target 0 1 = "/" <;>
    by_cases h3 : Pure.lacksFrom target "\\" 0 = true <;>
    by_cases h4 : Pure.isAsciiLetter (JSString.slice target 0 1) = true <;>
    by_cases h5 : JSString.slice target 1 2 = ":" <;>
    simp_all

/-! Unfolding steps for the recursive helpers, each taken only when its conditions are decided, for the spot proofs. -/

theorem lacks_end (s c : String) (k : Nat) (h : k ≥ s.length) : Pure.lacksFrom s c k = true := by
  rw [Pure.lacksFrom.eq_1]; simp [h]

theorem lacks_hit (s c : String) (k : Nat) (h : ¬ k ≥ s.length) (hc : JSString.slice s (↑k) (↑k + 1) = c) :
    Pure.lacksFrom s c k = false := by
  rw [Pure.lacksFrom.eq_1]; simp [h, hc]

theorem lacks_next (s c : String) (k : Nat) (h : ¬ k ≥ s.length) (hc : ¬ JSString.slice s (↑k) (↑k + 1) = c) :
    Pure.lacksFrom s c k = Pure.lacksFrom s c (k + 1) := by
  rw [Pure.lacksFrom.eq_1]; simp [h, hc]

theorem stays_end (t : String) (k d : Nat) (p : String) (h : k ≥ t.length) :
    Pure.staysInside t k d p = decide (p ≠ ".." ∨ d > 0) := by
  rw [Pure.staysInside.eq_1]; simp [h]

theorem stays_up (t : String) (k d : Nat) (p : String) (h : ¬ k ≥ t.length) (hc : JSString.slice t (↑k) (↑k + 1) = "/")
    (hp : p = "..") : Pure.staysInside t k d p = (decide (d > 0) && Pure.staysInside t (k + 1) (d - 1) "") := by
  rw [Pure.staysInside.eq_1]; simp [h, hc, hp]

theorem stays_skip (t : String) (k d : Nat) (p : String) (h : ¬ k ≥ t.length) (hc : JSString.slice t (↑k) (↑k + 1) = "/")
    (hp : ¬ p = "..") (hs : p = "" ∨ p = ".") : Pure.staysInside t k d p = Pure.staysInside t (k + 1) d "" := by
  rw [Pure.staysInside.eq_1]; simp [h, hc, hp, hs]

theorem stays_down (t : String) (k d : Nat) (p : String) (h : ¬ k ≥ t.length) (hc : JSString.slice t (↑k) (↑k + 1) = "/")
    (hp : ¬ p = "..") (he : ¬ p = "") (hd : ¬ p = ".") : Pure.staysInside t k d p = Pure.staysInside t (k + 1) (d + 1) "" := by
  rw [Pure.staysInside.eq_1]; simp [h, hc, hp, he, hd]

theorem stays_char (t : String) (k d : Nat) (p : String) (h : ¬ k ≥ t.length) (hc : ¬ JSString.slice t (↑k) (↑k + 1) = "/") :
    Pure.staysInside t k d p = Pure.staysInside t (k + 1) d (p ++ JSString.slice t (↑k) (↑k + 1)) := by
  rw [Pure.staysInside.eq_1]; simp [h, hc]

theorem before_end (a b : Array Int) (k : Nat) (h : k ≥ b.size) : Pure.bytesBefore a b k = false := by
  rw [Pure.bytesBefore.eq_1]; simp [h]

theorem before_short (a b : Array Int) (k : Nat) (h : ¬ k ≥ b.size) (ha : k ≥ a.size) : Pure.bytesBefore a b k = true := by
  rw [Pure.bytesBefore.eq_1]; simp [h, ha]

theorem before_differ (a b : Array Int) (k : Nat) (h : ¬ k ≥ b.size) (ha : ¬ k ≥ a.size) (hd : ¬ a[k]! = b[k]!) :
    Pure.bytesBefore a b k = decide (a[k]! < b[k]!) := by
  rw [Pure.bytesBefore.eq_1]; simp [h, ha, hd]

theorem before_same (a b : Array Int) (k : Nat) (h : ¬ k ≥ b.size) (ha : ¬ k ≥ a.size) (hd : a[k]! = b[k]!) :
    Pure.bytesBefore a b k = Pure.bytesBefore a b (k + 1) := by
  rw [Pure.bytesBefore.eq_1]; simp [h, ha, hd]

end PackZipRules
