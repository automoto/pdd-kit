import «pal-annotation-rules.types»

namespace PalAnnotationRules

/-- A one-element slice's first element is the element at its start, past the end as well: the rules read a token or a
value as `xs.slice(i, i + 1)[0]`, which lsc writes as this. -/
@[simp, grind =] theorem extract_get0 {α : Type} [Inhabited α] (a : Array α) (i : Nat) : (a.extract i (i + 1))[0]! = a[i]! := by
  by_cases h : i < a.size
  · rw [getElem!_pos (a.extract i (i + 1)) 0 (by simp; omega), getElem!_pos a i h]
    simp
  · rw [getElem!_neg a i h, getElem!_neg (a.extract i (i + 1)) 0 (by simp; omega)]

/-- A token's text read through its one-element slice is the token's text, and "" past the last token, which is the
text of the default token. -/
@[simp] theorem textAt_eq (tokens : Array PlainToken) (i : Nat) : Pure.textAt tokens i = tokens[i]!.text := by
  unfold Pure.textAt
  by_cases h : i < tokens.size
  · simp [h]
  · simp [h, getElem!_neg tokens i h]
    rfl

/-- A token's kind read through its one-element slice, likewise. -/
@[simp] theorem kindAt_eq (tokens : Array PlainToken) (i : Nat) : Pure.kindAt tokens i = tokens[i]!.kind := by
  unfold Pure.kindAt
  by_cases h : i < tokens.size
  · simp [h]
  · simp [h, getElem!_neg tokens i h]
    rfl

/-- A value read through its one-element slice, likewise. -/
@[simp] theorem valueAt_eq (values : Array String) (i : Nat) : Pure.valueAt values i = values[i]! := by
  unfold Pure.valueAt
  by_cases h : i < values.size
  · simp [h]
  · simp [h, getElem!_neg values i h]

/-! What the plan of `strippedFrom` holds: each entry names a token at or after where the plan starts, and the entries
name their tokens in increasing order, so a plan keeps tokens where they were, each at most once. -/

theorem strippedFrom_mem (tokens : Array PlainToken) (values : Array String) (i : Nat) :
    ∀ e ∈ Pure.strippedFrom tokens values i, (i : Int) ≤ e ∧ e < tokens.size := by
  intro e he
  rw [Pure.strippedFrom] at he
  dsimp only at he
  split at he
  · simp at he
  · rename_i hi
    split at he
    · rename_i hs
      simp only [Array.mem_append, Array.mem_singleton] at he
      rcases he with he | he
      · subst he; simp [Pure.entryOf]; omega
      · have := strippedFrom_mem tokens values (Pure.statementEnd tokens values i + 1) e he
        omega
    · split at he
      · rename_i _ hg
        have := strippedFrom_mem tokens values (Pure.gnuGroupEnd tokens values i + 1) e he
        omega
      · split at he
        · rename_i _ _ hc
          have := strippedFrom_mem tokens values (Pure.c23GroupEnd tokens values i + 1) e he
          omega
        · simp only [Array.mem_append, Array.mem_singleton] at he
          rcases he with he | he
          · subst he; simp [Pure.entryOf]; omega
          · have := strippedFrom_mem tokens values (i + 1) e he
            omega
termination_by tokens.size - i

theorem strippedFrom_sorted (tokens : Array PlainToken) (values : Array String) (i : Nat) :
    List.Pairwise (fun a b : Int => a < b) (Pure.strippedFrom tokens values i).toList := by
  rw [Pure.strippedFrom]
  dsimp only
  split
  · simp
  · rename_i hi
    split
    · rename_i hs
      simp only [Array.toList_append, List.pairwise_append, List.pairwise_singleton, true_and]
      refine ⟨strippedFrom_sorted tokens values (Pure.statementEnd tokens values i + 1), ?_⟩
      intro a ha b hb
      simp at ha
      subst ha
      simp only [Pure.entryOf]
      have := strippedFrom_mem tokens values (Pure.statementEnd tokens values i + 1) b (by simpa using hb)
      omega
    · split
      · exact strippedFrom_sorted tokens values (Pure.gnuGroupEnd tokens values i + 1)
      · split
        · exact strippedFrom_sorted tokens values (Pure.c23GroupEnd tokens values i + 1)
        · simp only [Array.toList_append, List.pairwise_append, List.pairwise_singleton, true_and]
          refine ⟨strippedFrom_sorted tokens values (i + 1), ?_⟩
          intro a ha b hb
          simp at ha
          subst ha
          simp only [Pure.entryOf]
          have := strippedFrom_mem tokens values (i + 1) b (by simpa using hb)
          omega
termination_by tokens.size - i

/-! The anchor name rule: slices of a text read as lists of its characters, the digit run that ends a name, its word
characters, and the rule read as `/^__pal_\w+_anchor_\d+$/` reads it. -/

/-- `slice` at natural positions as a take of a drop of the characters, as JavaScript reads it there. -/
theorem toList_slice (s : String) (a b : Nat) :
    (JSString.slice s a b).toList = (s.toList.drop a).take (b - a) := by
  unfold JSString.slice
  have hn : (s.length : Int) = (s.toList.length : Int) := by rw [String.length_toList]
  simp only [String.toList_ofList]
  rw [if_neg (by omega), if_neg (by omega)]
  rcases Nat.le_total a s.toList.length with ha | ha <;> rcases Nat.le_total b s.toList.length with hb | hb
  · rw [show (min (s.length : Int) (a : Int)).toNat = a by omega, show (min (s.length : Int) (b : Int)).toNat = b by omega]
  · rw [show (min (s.length : Int) (a : Int)).toNat = a by omega,
      show (min (s.length : Int) (b : Int)).toNat = s.toList.length by omega,
      List.take_of_length_le (by simp), List.take_of_length_le (by simp; omega)]
  · rw [show (min (s.length : Int) (a : Int)).toNat = s.toList.length by omega,
      show (min (s.length : Int) (b : Int)).toNat = b by omega, show b - s.toList.length = 0 by omega, show b - a = 0 by omega]
    simp
  · rw [show (min (s.length : Int) (a : Int)).toNat = s.toList.length by omega,
      show (min (s.length : Int) (b : Int)).toNat = s.toList.length by omega,
      List.drop_eq_nil_of_le (show s.toList.length ≤ a from ha)]
    simp

/-- `slice(k, k + 1)` is the character at `k`. -/
theorem slice_one (s : String) (k : Nat) (hk : k < s.toList.length) :
    JSString.slice s k (k + 1) = String.ofList [s.toList[k]] := by
  apply String.toList_injective
  rw [show ((k : Int) + 1) = ((k + 1 : Nat) : Int) by omega, toList_slice, Nat.add_sub_cancel_left]
  rw [List.take_one, List.head?_drop, List.getElem?_eq_getElem hk]
  simp

/-- Two adjacent slices make one. -/
theorem slice_concat (s : String) (a b c : Nat) (hab : a ≤ b) (hbc : b ≤ c) :
    JSString.slice s a b ++ JSString.slice s b c = JSString.slice s a c := by
  apply String.toList_injective
  simp only [String.toList_append, toList_slice, Int.toNat_natCast]
  rw [show c - a = (b - a) + (c - b) by omega, List.take_add, List.drop_drop]
  congr 3
  omega

/-- The whole text is its slice from 0 to its length. -/
theorem slice_all (s : String) : JSString.slice s (0 : Nat) s.length = s := by
  apply String.toList_injective
  rw [toList_slice]
  simp [← String.length_toList]

theorem length_slice (s : String) (a b : Nat) (hab : a ≤ b) (hb : b ≤ s.length) :
    (JSString.slice s a b).length = b - a := by
  rw [← String.length_toList, toList_slice]
  rw [← String.length_toList] at hb
  simp
  omega

/-- A character of a slice is the text's character at the slice's start plus its index. -/
theorem slice_slice_one (s : String) (a b k : Nat) (hk : a + k + 1 ≤ b) :
    JSString.slice (JSString.slice s a b) k (k + 1) = JSString.slice s (a + k : Nat) (a + k + 1 : Nat) := by
  apply String.toList_injective
  rw [show (k : Int) + 1 = ((k + 1 : Nat) : Int) by omega]
  simp only [toList_slice]
  rw [List.drop_take, List.drop_drop, List.take_take]
  congr 2; omega

/-- A slice of `x ++ y` that ends inside `x` is a slice of `x`. -/
theorem slice_append_left (x y : String) (a b : Nat) (hb : b ≤ x.length) :
    JSString.slice (x ++ y) a b = JSString.slice x a b := by
  apply String.toList_injective
  simp only [toList_slice, String.toList_append, Int.toNat_natCast]
  rw [← String.length_toList] at hb
  by_cases ha : a ≤ x.toList.length
  · rw [List.drop_append_of_le_length ha, List.take_append_of_le_length (by simp; omega)]
  · rw [show b - a = 0 by omega]
    simp

/-- A slice of `x ++ y` from past `x` is a slice of `y`. -/
theorem slice_append_right (x y : String) (a b : Nat) :
    JSString.slice (x ++ y) (x.length + a : Nat) (x.length + b : Nat) = JSString.slice y a b := by
  apply String.toList_injective
  simp only [toList_slice, String.toList_append, Int.toNat_natCast, ← String.length_toList]
  rw [List.drop_append, List.drop_eq_nil_of_le (by omega), List.nil_append, Nat.add_sub_cancel_left]
  congr 1
  omega

/-! The digit run at the end and the word characters, read one character at a time. -/

theorem digitsStartFrom_le (s : String) (e : Nat) : Pure.digitsStartFrom s e ≤ e := by
  induction e with
  | zero => rw [Pure.digitsStartFrom]; simp
  | succ n ih =>
    rw [Pure.digitsStartFrom]
    split
    · simp only [Nat.add_sub_cancel]; omega
    · omega

theorem digitsStartFrom_digits (s : String) (e : Nat) :
    ∀ k, Pure.digitsStartFrom s e ≤ k → k < e → Pure.isAnchorDigit (JSString.slice s k (k + 1)) = true := by
  induction e with
  | zero => intro k _ hk; omega
  | succ n ih =>
    intro k hk hke
    rw [Pure.digitsStartFrom] at hk
    split at hk
    · rename_i hc
      simp only [Nat.add_sub_cancel] at hk
      by_cases hkn : k < n
      · exact ih k hk hkn
      · have hkn' : k = n := by omega
        rw [hkn']
        have h2 := hc.2
        rwa [show ((n + 1 : Nat) : Int) - 1 = (n : Int) by omega, show ((n + 1 : Nat) : Int) = (n : Int) + 1 by omega] at h2
    · omega

theorem digitsStartFrom_eq (s : String) (a : Nat) (e : Nat) (hae : a ≤ e)
    (hd : ∀ k, a ≤ k → k < e → Pure.isAnchorDigit (JSString.slice s k (k + 1)) = true)
    (hstop : 0 < a → Pure.isAnchorDigit (JSString.slice s ((a : Int) - 1) a) = false) :
    Pure.digitsStartFrom s e = a := by
  induction e with
  | zero => rw [Pure.digitsStartFrom]; simp; omega
  | succ n ih =>
    by_cases han : a = n + 1
    · subst han
      have h := hstop (by omega)
      rw [show ((n + 1 : Nat) : Int) - 1 = (n : Int) by omega, show ((n + 1 : Nat) : Int) = (n : Int) + 1 by omega] at h
      rw [Pure.digitsStartFrom]
      simp [h]
    · rw [Pure.digitsStartFrom]
      have h := hd n (by omega) (by omega)
      rw [if_pos ⟨by omega, by rwa [show ((n + 1 : Nat) : Int) - 1 = (n : Int) by omega,
        show ((n + 1 : Nat) : Int) = (n : Int) + 1 by omega]⟩]
      simp only [Nat.add_sub_cancel]
      exact ih (by omega) (fun k h1 h2 => hd k h1 (by omega))

theorem wordCharsFrom_iff (s : String) (k e : Nat) :
    Pure.wordCharsFrom s k e = true ↔ ∀ j, k ≤ j → j < e → Pure.isAnchorWordChar (JSString.slice s j (j + 1)) = true := by
  rw [Pure.wordCharsFrom]
  split
  · simp only [true_iff]; intro j h1 h2; omega
  · split
    · rename_i hk hw
      simp only [Bool.false_eq_true, false_iff, not_forall]
      exact ⟨k, le_refl k, by omega, by simpa using hw⟩
    · rename_i hk hw
      rw [wordCharsFrom_iff s (k + 1) e]
      constructor
      · intro h j h1 h2
        by_cases hj : j = k
        · subst hj; simpa using hw
        · exact h j (by omega) h2
      · intro h j h1 h2
        exact h j (by omega) h2
termination_by e - k


/-- The anchor name rule, read as the regular expression `/^__pal_\w+_anchor_\d+$/` reads it. -/
theorem isAnchorName_iff (s : String) :
    Pure.isAnchorName s = true ↔
      ∃ w d, s = "__pal_" ++ w ++ "_anchor_" ++ d ∧ 1 ≤ w.length ∧
        (∀ k < w.length, Pure.isAnchorWordChar (JSString.slice w (↑k) (↑k + 1)) = true) ∧ 1 ≤ d.length ∧
          ∀ k < d.length, Pure.isAnchorDigit (JSString.slice d (↑k) (↑k + 1)) = true := by
  constructor
  · intro h
    rw [Pure.isAnchorName] at h
    try dsimp only at h
    split at h
    · simp at h
    rename_i h1
    split at h
    · simp at h
    rename_i h2
    generalize hd0 : Pure.digitsStartFrom s s.length = d0 at h1 h2 h
    simp only [not_or, not_le, not_lt, ne_eq, Decidable.not_not] at h1 h2
    obtain ⟨h1a, h1b⟩ := h1
    obtain ⟨h2a, h2b⟩ := h2
    rw [show ((d0 : Int) - 8) = ((d0 - 8 : Nat) : Int) by omega] at h2b
    rw [show (0 : Int) = ((0 : Nat) : Int) from rfl, show (6 : Int) = ((6 : Nat) : Int) from rfl] at h2a
    have hdig := digitsStartFrom_digits s s.length
    rw [hd0] at hdig
    have hword := (wordCharsFrom_iff s 6 (d0 - 8)).mp h
    refine ⟨JSString.slice s (6 : Nat) (d0 - 8 : Nat), JSString.slice s d0 s.length, ?_, ?_, ?_, ?_, ?_⟩
    · rw [← h2a, ← h2b, slice_concat s 0 6 (d0 - 8) (by omega) (by omega),
        slice_concat s 0 (d0 - 8) d0 (by omega) (by omega), slice_concat s 0 d0 s.length (by omega) (by omega),
        slice_all]
    · rw [length_slice s 6 (d0 - 8) (by omega) (by omega)]; omega
    · intro k hk
      rw [length_slice s 6 (d0 - 8) (by omega) (by omega)] at hk
      rw [slice_slice_one s 6 (d0 - 8) k (by omega)]
      exact hword (6 + k) (by omega) (by omega)
    · rw [length_slice s d0 s.length (by omega) (le_refl _)]; omega
    · intro k hk
      rw [length_slice s d0 s.length (by omega) (le_refl _)] at hk
      rw [slice_slice_one s d0 s.length k (by omega)]
      exact hdig (d0 + k) (by omega) (by omega)
  · rintro ⟨w, d, rfl, hw1, hw, hd1, hd⟩
    have hlen : ("__pal_" ++ w ++ "_anchor_" ++ d).length = 14 + w.length + d.length := by
      simp only [String.length_append]
      rw [show "__pal_".length = 6 from rfl, show "_anchor_".length = 8 from rfl]
      omega
    have hP : ("__pal_" ++ w).length = 6 + w.length := by
      simp only [String.length_append]; rw [show "__pal_".length = 6 from rfl]
    have hPQ : ("__pal_" ++ w ++ "_anchor_").length = 14 + w.length := by
      simp only [String.length_append]
      rw [show "__pal_".length = 6 from rfl, show "_anchor_".length = 8 from rfl]
      omega
    -- the characters of the digit run
    have hdigits : ∀ k, 14 + w.length ≤ k → k < ("__pal_" ++ w ++ "_anchor_" ++ d).length →
        Pure.isAnchorDigit (JSString.slice ("__pal_" ++ w ++ "_anchor_" ++ d) k (k + 1)) = true := by
      intro k h1 h2
      have := slice_append_right ("__pal_" ++ w ++ "_anchor_") d (k - (14 + w.length)) (k - (14 + w.length) + 1)
      rw [hPQ, show 14 + w.length + (k - (14 + w.length)) = k by omega,
        show 14 + w.length + (k - (14 + w.length) + 1) = k + 1 by omega] at this
      rw [show ((k + 1 : Nat) : Int) = (k : Int) + 1 by omega] at this
      rw [this]
      have := hd (k - (14 + w.length)) (by omega)
      simpa using this
    have hunder : JSString.slice ("__pal_" ++ w ++ "_anchor_" ++ d) ((((14 + w.length : Nat)) : Int) - 1) ((14 + w.length : Nat) : Int) = "_" := by
      rw [show (((14 + w.length : Nat)) : Int) - 1 = ((13 + w.length : Nat) : Int) by omega,
        slice_append_left _ d _ _ (by omega),
        show 13 + w.length = ("__pal_" ++ w).length + 7 by omega,
        show 14 + w.length = ("__pal_" ++ w).length + 8 by omega, slice_append_right]
      decide
    have hstart : Pure.digitsStartFrom ("__pal_" ++ w ++ "_anchor_" ++ d) ("__pal_" ++ w ++ "_anchor_" ++ d).length =
        14 + w.length := by
      apply digitsStartFrom_eq _ _ _ (by omega) hdigits
      intro _
      rw [hunder]
      decide
    rw [Pure.isAnchorName]
    try dsimp only
    rw [hstart]
    rw [if_neg (by omega)]
    rw [show ((14 + w.length : Nat) : Int) - 8 = ((6 + w.length : Nat) : Int) by omega]
    have hpal : JSString.slice ("__pal_" ++ w ++ "_anchor_" ++ d) 0 6 = "__pal_" := by
      rw [show (0 : Int) = ((0 : Nat) : Int) from rfl, show (6 : Int) = ((6 : Nat) : Int) from rfl,
        slice_append_left _ d _ _ (by omega), slice_append_left _ _ _ _ (by omega),
        slice_append_left _ _ _ _ (by rw [show "__pal_".length = 6 from rfl])]
      decide
    have hanchor : JSString.slice ("__pal_" ++ w ++ "_anchor_" ++ d) ((6 + w.length : Nat) : Int) ((14 + w.length : Nat) : Int) =
        "_anchor_" := by
      rw [slice_append_left _ d _ _ (by omega), show 6 + w.length = ("__pal_" ++ w).length + 0 by omega,
        show 14 + w.length = ("__pal_" ++ w).length + 8 by omega, slice_append_right]
      decide
    rw [if_neg (by rw [hpal, hanchor]; simp)]
    rw [show 14 + w.length - 8 = 6 + w.length by omega, wordCharsFrom_iff]
    intro j h1 h2
    rw [show (j : Int) + 1 = ((j + 1 : Nat) : Int) by omega, slice_append_left _ d _ _ (by omega),
      slice_append_left _ _ _ _ (by omega)]
    have := slice_append_right "__pal_" w (j - 6) (j - 6 + 1)
    rw [show "__pal_".length + (j - 6) = j by rw [show "__pal_".length = 6 from rfl]; omega,
      show "__pal_".length + (j - 6 + 1) = j + 1 by rw [show "__pal_".length = 6 from rfl]; omega] at this
    rw [this]
    have := hw (j - 6) (by omega)
    rw [show ((j - 6 + 1 : Nat) : Int) = ((j - 6 : Nat) : Int) + 1 by omega]
    exact this

end PalAnnotationRules
