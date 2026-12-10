import «tlc-config-rules.types»
import LemmaScript.JSString

/-! Facts about `JSString.slice` that the proofs of the configuration reader need: how long a slice is, and that a
slice of a slice is a slice of the whole text. -/

namespace TlcConfigRules

/-- A slice between two positions that aren't negative: what JavaScript's `slice` clamps to the text's end is the same take and drop. -/
theorem slice_toList (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  have ha0 : ¬ (a < 0) := by omega
  have hb0 : ¬ (b < 0) := by omega
  simp only [JSString.slice, if_neg ha0, if_neg hb0, String.toList_ofList]
  rcases Int.le_total a s.length with h | h
  · have hlo : (min (s.length : Int) a).toNat = a.toNat := by omega
    rw [hlo, List.take_eq_take_iff, List.length_drop, String.length_toList]
    omega
  · have hlo : (min (s.length : Int) a).toNat = s.length := by omega
    rw [hlo, List.drop_eq_nil_of_le (Nat.le_of_eq String.length_toList),
      List.drop_eq_nil_of_le (by rw [String.length_toList]; omega)]
    simp

theorem string_eq_of_toList (a b : String) (h : a.toList = b.toList) : a = b := by
  simpa using congrArg String.ofList h

/-- A slice from `a` to `b` inside the text is `b - a` long. -/
theorem length_slice (s : String) (a b : Nat) (hab : a ≤ b) (hb : b ≤ s.length) :
    (JSString.slice s a b).length = b - a := by
  rw [← String.length_toList, slice_toList _ _ _ (by omega) (by omega)]
  simp only [Int.toNat_natCast, List.length_take, List.length_drop, String.length_toList]
  omega

/-- A slice of the slice from `a` to `b` is the slice of the whole text shifted by `a`, when it ends inside. -/
theorem slice_slice (s : String) (a b i j : Nat) (hij : i ≤ j) (hj : a + j ≤ b) :
    JSString.slice (JSString.slice s a b) i j = JSString.slice s (a + i : Nat) (a + j : Nat) := by
  apply string_eq_of_toList
  rw [slice_toList _ _ _ (by omega) (by omega), slice_toList _ _ _ (by omega) (by omega),
    slice_toList _ _ _ (by omega) (by omega)]
  simp only [Int.toNat_natCast]
  rw [List.drop_take, List.take_take, List.drop_drop]
  congr 1
  omega

/-- The shape the tokenizer's contract gives each token: a word, a string literal from its quote, or one other character. -/
def tokenShape (t : String) : Prop :=
  1 ≤ t.length ∧ ((∀ i < t.length, Pure.isWordChar (JSString.slice t i (i + 1)) = true) ∨ JSString.slice t 0 1 = "\"" ∨
    t.length = 1 ∧ ¬Pure.isSpaceChar t = true)

/-- A property every token has holds for every token once one more token that has it is pushed. -/
theorem forall_push (tokens : Array String) (t : String) (P : String → Prop)
    (h : ∀ k < tokens.size, P tokens[k]!) (ht : P t) :
    ∀ k < (tokens.push t).size, P (tokens.push t)[k]! := by
  intro k hk
  rw [getElem!_pos (tokens.push t) k hk, Array.getElem_push]
  split
  · rename_i hlt
    have := h k hlt
    rwa [getElem!_pos tokens k hlt] at this
  · exact ht

/-- The string literal from `a` to `b` is at least one character long and starts where the text's quote is. -/
theorem quoted_token (text : String) (a b : Nat) (hab : a + 2 ≤ b) (hb : b ≤ text.length)
    (hq : JSString.slice text a (a + 1) = "\"") :
    1 ≤ (JSString.slice text a b).length ∧ JSString.slice (JSString.slice text a b) 0 1 = "\"" := by
  refine ⟨by rw [length_slice text a b (by omega) hb]; omega, ?_⟩
  have := slice_slice text a b 0 1 (by omega) (by omega)
  simp only [Nat.add_zero, Nat.cast_zero, Nat.cast_one, Nat.cast_add] at this
  rw [this]
  simpa using hq

/-- The word from `a` to `b` is at least one character long, and each of its characters is a character of the text's word. -/
theorem word_token (text : String) (a b : Nat) (hab : a < b) (hb : b ≤ text.length) (P : String → Prop)
    (hw : ∀ k : Nat, a ≤ k → k < b → P (JSString.slice text k (k + 1))) :
    1 ≤ (JSString.slice text a b).length ∧
      ∀ i < (JSString.slice text a b).length, P (JSString.slice (JSString.slice text a b) i (i + 1)) := by
  rw [length_slice text a b (by omega) hb]
  refine ⟨by omega, fun i hi => ?_⟩
  have := slice_slice text a b i (i + 1) (by omega) (by omega)
  simp only [Nat.cast_add, Nat.cast_one] at this
  rw [this]
  have := hw (a + i) (by omega) (by omega)
  simpa [Nat.cast_add, Nat.cast_one, Int.add_assoc] using this

/-- The one-character slice at a position inside the text is one character long. -/
theorem one_char_token (text : String) (a : Nat) (ha : a < text.length) : (JSString.slice text a (a + 1)).length = 1 := by
  have := length_slice text a (a + 1) (by omega) (by omega)
  simpa using this

/-! How the reader's loop facts move on by one token. `L` names the keywords that start a list, each a keyword. -/

/-- The list in force after token `n`: the keyword `n` itself when it is one, and otherwise the list in force before it. -/
theorem force_succ (ks : Array String) (L : String → Prop) (hL : ∀ t, L t → Pure.isConfigKeyword t = true) (n : Nat) :
    (∃ k < n + 1, L ks[k]! ∧ ∀ m : Nat, k < m → m < n + 1 → ¬Pure.isConfigKeyword ks[m]! = true) ↔
      (if Pure.isConfigKeyword ks[n]! = true then L ks[n]!
        else ∃ k < n, L ks[k]! ∧ ∀ m : Nat, k < m → m < n → ¬Pure.isConfigKeyword ks[m]! = true) := by
  split
  · rename_i hk
    constructor
    · rintro ⟨k, hk1, hl, hf⟩
      rcases Nat.lt_succ_iff_lt_or_eq.mp hk1 with h | h
      · exact absurd hk (hf n h (by omega))
      · subst h; exact hl
    · intro hl
      exact ⟨n, by omega, hl, fun m h1 h2 => by omega⟩
  · rename_i hk
    constructor
    · rintro ⟨k, hk1, hl, hf⟩
      rcases Nat.lt_succ_iff_lt_or_eq.mp hk1 with h | h
      · exact ⟨k, h, hl, fun m h1 h2 => hf m h1 (by omega)⟩
      · subst h; exact absurd (hL _ hl) hk
    · rintro ⟨k, hk1, hl, hf⟩
      refine ⟨k, by omega, hl, fun m h1 h2 => ?_⟩
      rcases Nat.lt_succ_iff_lt_or_eq.mp h2 with h | h
      · exact hf m h1 h
      · subst h; exact hk

/-- The values read into a list up to token `n + 1`: those up to `n`, and token `n` when it is a value with the list in force. -/
theorem listed_succ (ks : Array String) (L : String → Prop) (n : Nat) :
    (∃ j < n + 1, ¬Pure.isConfigKeyword ks[j]! = true ∧
        ∃ k < j, L ks[k]! ∧ ∀ m : Nat, k < m → m < j → ¬Pure.isConfigKeyword ks[m]! = true) ↔
      (∃ j < n, ¬Pure.isConfigKeyword ks[j]! = true ∧
          ∃ k < j, L ks[k]! ∧ ∀ m : Nat, k < m → m < j → ¬Pure.isConfigKeyword ks[m]! = true) ∨
        (¬Pure.isConfigKeyword ks[n]! = true ∧
          ∃ k < n, L ks[k]! ∧ ∀ m : Nat, k < m → m < n → ¬Pure.isConfigKeyword ks[m]! = true) := by
  constructor
  · rintro ⟨j, hj, hv⟩
    rcases Nat.lt_succ_iff_lt_or_eq.mp hj with h | h
    · exact Or.inl ⟨j, h, hv⟩
    · subst h; exact Or.inr hv
  · rintro (⟨j, hj, hv⟩ | hv)
    · exact ⟨j, by omega, hv⟩
    · exact ⟨n, by omega, hv⟩

/-- Symmetry declared up to token `n + 1`: up to `n`, or by token `n` when it is SYMMETRY followed by a value. -/
theorem symmetry_succ (ks : Array String) (n : Nat) :
    (∃ k < n + 1, k + 1 < ks.size ∧ ks[k]! = "SYMMETRY" ∧ ¬Pure.isConfigKeyword ks[k + 1]! = true) ↔
      (∃ k < n, k + 1 < ks.size ∧ ks[k]! = "SYMMETRY" ∧ ¬Pure.isConfigKeyword ks[k + 1]! = true) ∨
        (n + 1 < ks.size ∧ ks[n]! = "SYMMETRY" ∧ ¬Pure.isConfigKeyword ks[n + 1]! = true) := by
  constructor
  · rintro ⟨k, hk, hv⟩
    rcases Nat.lt_succ_iff_lt_or_eq.mp hk with h | h
    · exact Or.inl ⟨k, h, hv⟩
    · subst h; exact Or.inr hv
  · rintro (⟨k, hk, hv⟩ | hv)
    · exact ⟨k, by omega, hv⟩
    · exact ⟨n, by omega, hv⟩

/-- Deadlock checking off up to token `n + 1`: as token `n` says when it is CHECK_DEADLOCK followed by a value, and otherwise as up to `n`. -/
theorem deadlock_succ (ks : Array String) (n : Nat) :
    (∃ k < n + 1, k + 1 < ks.size ∧ ks[k]! = "CHECK_DEADLOCK" ∧ ks[k + 1]! = "FALSE" ∧
        ∀ m : Nat, k < m → m < n + 1 → m + 1 < ks.size → ks[m]! = "CHECK_DEADLOCK" → Pure.isConfigKeyword ks[m + 1]! = true) ↔
      (if ks[n]! = "CHECK_DEADLOCK" ∧ n + 1 < ks.size ∧ ¬Pure.isConfigKeyword ks[n + 1]! = true then ks[n + 1]! = "FALSE"
        else ∃ k < n, k + 1 < ks.size ∧ ks[k]! = "CHECK_DEADLOCK" ∧ ks[k + 1]! = "FALSE" ∧
          ∀ m : Nat, k < m → m < n → m + 1 < ks.size → ks[m]! = "CHECK_DEADLOCK" → Pure.isConfigKeyword ks[m + 1]! = true) := by
  split
  · rename_i hc
    obtain ⟨hcd, hn, hv⟩ := hc
    constructor
    · rintro ⟨k, hk, -, -, hf, hall⟩
      rcases Nat.lt_succ_iff_lt_or_eq.mp hk with h | h
      · exact absurd (hall n h (by omega) hn hcd) hv
      · subst h; exact hf
    · intro hf
      exact ⟨n, by omega, hn, hcd, hf, fun m h1 h2 => by omega⟩
  · rename_i hc
    constructor
    · rintro ⟨k, hk, hk1, hcd, hf, hall⟩
      rcases Nat.lt_succ_iff_lt_or_eq.mp hk with h | h
      · exact ⟨k, h, hk1, hcd, hf, fun m h1 h2 => hall m h1 (by omega)⟩
      · subst h
        refine absurd ⟨hcd, hk1, ?_⟩ hc
        rw [hf]; decide
    · rintro ⟨k, hk, hk1, hcd, hf, hall⟩
      refine ⟨k, by omega, hk1, hcd, hf, fun m h1 h2 h3 h4 => ?_⟩
      rcases Nat.lt_succ_iff_lt_or_eq.mp h2 with h | h
      · exact hall m h1 h h3 h4
      · subst h
        by_contra hv
        exact hc ⟨h4, h3, hv⟩

/-! The two lists the reader's contract speaks of. -/

theorem invariantForce_succ (ks : Array String) (n : Nat) :
    (∃ k < n + 1, (ks[k]! = "INVARIANT" ∨ ks[k]! = "INVARIANTS") ∧
        ∀ m : Nat, k < m → m < n + 1 → ¬Pure.isConfigKeyword ks[m]! = true) ↔
      (if Pure.isConfigKeyword ks[n]! = true then (ks[n]! = "INVARIANT" ∨ ks[n]! = "INVARIANTS")
        else ∃ k < n, (ks[k]! = "INVARIANT" ∨ ks[k]! = "INVARIANTS") ∧
          ∀ m : Nat, k < m → m < n → ¬Pure.isConfigKeyword ks[m]! = true) :=
  force_succ ks (fun t => t = "INVARIANT" ∨ t = "INVARIANTS") (by rintro t (rfl | rfl) <;> decide) n

theorem propertyForce_succ (ks : Array String) (n : Nat) :
    (∃ k < n + 1, (ks[k]! = "PROPERTY" ∨ ks[k]! = "PROPERTIES") ∧
        ∀ m : Nat, k < m → m < n + 1 → ¬Pure.isConfigKeyword ks[m]! = true) ↔
      (if Pure.isConfigKeyword ks[n]! = true then (ks[n]! = "PROPERTY" ∨ ks[n]! = "PROPERTIES")
        else ∃ k < n, (ks[k]! = "PROPERTY" ∨ ks[k]! = "PROPERTIES") ∧
          ∀ m : Nat, k < m → m < n → ¬Pure.isConfigKeyword ks[m]! = true) :=
  force_succ ks (fun t => t = "PROPERTY" ∨ t = "PROPERTIES") (by rintro t (rfl | rfl) <;> decide) n

theorem invariantListed_succ (ks : Array String) (n : Nat) :
    (∃ j < n + 1, ¬Pure.isConfigKeyword ks[j]! = true ∧ ∃ k < j, (ks[k]! = "INVARIANT" ∨ ks[k]! = "INVARIANTS") ∧
        ∀ m : Nat, k < m → m < j → ¬Pure.isConfigKeyword ks[m]! = true) ↔
      (∃ j < n, ¬Pure.isConfigKeyword ks[j]! = true ∧ ∃ k < j, (ks[k]! = "INVARIANT" ∨ ks[k]! = "INVARIANTS") ∧
          ∀ m : Nat, k < m → m < j → ¬Pure.isConfigKeyword ks[m]! = true) ∨
        (¬Pure.isConfigKeyword ks[n]! = true ∧ ∃ k < n, (ks[k]! = "INVARIANT" ∨ ks[k]! = "INVARIANTS") ∧
          ∀ m : Nat, k < m → m < n → ¬Pure.isConfigKeyword ks[m]! = true) :=
  listed_succ ks (fun t => t = "INVARIANT" ∨ t = "INVARIANTS") n

theorem propertyListed_succ (ks : Array String) (n : Nat) :
    (∃ j < n + 1, ¬Pure.isConfigKeyword ks[j]! = true ∧ ∃ k < j, (ks[k]! = "PROPERTY" ∨ ks[k]! = "PROPERTIES") ∧
        ∀ m : Nat, k < m → m < j → ¬Pure.isConfigKeyword ks[m]! = true) ↔
      (∃ j < n, ¬Pure.isConfigKeyword ks[j]! = true ∧ ∃ k < j, (ks[k]! = "PROPERTY" ∨ ks[k]! = "PROPERTIES") ∧
          ∀ m : Nat, k < m → m < j → ¬Pure.isConfigKeyword ks[m]! = true) ∨
        (¬Pure.isConfigKeyword ks[n]! = true ∧ ∃ k < n, (ks[k]! = "PROPERTY" ∨ ks[k]! = "PROPERTIES") ∧
          ∀ m : Nat, k < m → m < n → ¬Pure.isConfigKeyword ks[m]! = true) :=
  listed_succ ks (fun t => t = "PROPERTY" ∨ t = "PROPERTIES") n

end TlcConfigRules
