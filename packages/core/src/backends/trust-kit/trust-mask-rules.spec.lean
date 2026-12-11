import «trust-mask-rules.types»
import «site-rules.spec»
import LemmaScript.JSString

/-! Facts the proofs of the masking rules need: a one-character slice that equals a quote lies inside the text, and
what one character more appended to a text holds where. -/

namespace TrustMaskRules

theorem slice_quote_fits (t : String) (a b : Int) (ha : 0 ≤ a) (hb : b = a + 1) (h : JSString.slice t a b = "'") :
    b ≤ t.length := by
  subst hb
  have := SiteRules.slice_fits t "'" a 1 ha (by decide) (by simpa using h) (by decide)
  simpa using this

theorem slice_char_length (t : String) (k : Nat) (hk : k < t.length) :
    (JSString.slice t k (k + 1)).length = 1 := by
  rw [SiteRules.slice_length t k (k + 1) (by omega) (by omega)]
  simp
  omega

/-- A slice past the end of a text is empty. -/
theorem slice_past_end (t : String) (k : Nat) (hk : t.length ≤ k) : JSString.slice t k (k + 1) = "" := by
  have h := SiteRules.slice_length t k (k + 1) (by omega) (by omega)
  simp at h
  apply String.length_eq_zero_iff.mp
  rw [h]; omega

/-- One character appended to a text: the text's characters stay where they were, and the new one comes last. -/
theorem slice_append_char (s x : String) (i : Nat) (hx : x.length = 1) (hi : i < s.length + 1) :
    JSString.slice (s ++ x) i (i + 1) = if i < s.length then JSString.slice s i (i + 1) else x := by
  apply String.toList_inj.mp
  rw [SiteRules.slice_toList (s ++ x) i (i + 1) (by omega) (by omega)]
  have hone : (↑i + 1 : Int).toNat - (↑i : Int).toNat = 1 := by omega
  rw [hone]
  split
  · rename_i h
    rw [SiteRules.slice_toList s i (i + 1) (by omega) (by omega), hone]
    simp only [String.toList_append]
    rw [List.drop_append_of_le_length (by simp [String.length_toList]; omega)]
    rw [List.take_append_of_le_length (by simp [String.length_toList]; omega)]
  · rename_i h
    have hi' : i = s.length := by omega
    subst hi'
    simp only [String.toList_append]
    rw [List.drop_append_of_le_length (by simp [String.length_toList])]
    have hl : x.toList.length = 1 := by simp [String.length_toList, hx]
    have hd : List.drop (↑s.length : Int).toNat s.toList = [] := by simp [String.length_toList]
    rw [hd, List.nil_append]
    exact List.take_of_length_le (by omega)

/-- The masked code with one character more: each character is the text's own, or a space where the text has no newline. -/
theorem step_code (text code : String) (cL : Bool) (k : Nat) (hk : k < text.length) (hc : code.length = k) (blank : Bool)
    (hb : blank = true → ¬Pure.isLineBreak (JSString.slice text k (k + 1)) cL = true)
    (ih : ∀ i < k, JSString.slice code i (i + 1) = JSString.slice text i (i + 1) ∨
      JSString.slice code i (i + 1) = " " ∧ ¬Pure.isLineBreak (JSString.slice text i (i + 1)) cL = true) :
    ∀ i < k + 1,
      JSString.slice (code ++ if blank = true then " " else JSString.slice text k (k + 1)) i (i + 1) =
          JSString.slice text i (i + 1) ∨
        JSString.slice (code ++ if blank = true then " " else JSString.slice text k (k + 1)) i (i + 1) = " " ∧
          ¬Pure.isLineBreak (JSString.slice text i (i + 1)) cL = true := by
  intro i hi
  have hx : (if blank = true then " " else JSString.slice text k (k + 1)).length = 1 := by
    split
    · rfl
    · exact slice_char_length text k hk
  rw [slice_append_char code _ i hx (by omega)]
  split
  · exact ih i (by omega)
  · have : i = k := by omega
    subst this
    split
    · rename_i hb'
      exact Or.inr ⟨rfl, hb hb'⟩
    · exact Or.inl rfl

/-- The uncommented text with one character more: each character is the text's own, or a space where the code has one. -/
theorem step_plain (text code plain : String) (k : Nat) (hk : k < text.length) (hc : code.length = k)
    (hp : plain.length = k) (blank comment : Bool)
    (ih : ∀ i < k, JSString.slice plain i (i + 1) = JSString.slice text i (i + 1) ∨
      JSString.slice plain i (i + 1) = " " ∧ JSString.slice code i (i + 1) = " ") :
    ∀ i < k + 1,
      JSString.slice (plain ++ if (blank && comment) = true then " " else JSString.slice text k (k + 1)) i (i + 1) =
          JSString.slice text i (i + 1) ∨
        JSString.slice (plain ++ if (blank && comment) = true then " " else JSString.slice text k (k + 1)) i (i + 1) = " " ∧
          JSString.slice (code ++ if blank = true then " " else JSString.slice text k (k + 1)) i (i + 1) = " " := by
  intro i hi
  have hx : ∀ b : Bool, (if b = true then " " else JSString.slice text k (k + 1)).length = 1 := by
    intro b
    split
    · rfl
    · exact slice_char_length text k hk
  rw [slice_append_char plain _ i (hx _) (by omega), slice_append_char code _ i (hx _) (by omega), hc, hp]
  by_cases h : i < k
  · simp only [h, ite_true]
    exact ih i h
  · simp only [h, ite_false]
    have : i = k := by omega
    subst this
    by_cases hbc : (blank && comment) = true
    · simp only [Bool.and_eq_true] at hbc
      simp [hbc]
    · simp only [hbc]
      exact Or.inl rfl

theorem push_get_lt (a : Array Int) (x : Int) (c : Nat) (hc : c < a.size) : (a.push x)[c]! = a[c]! := by
  rw [getElem!_pos (a.push x) c (by simp; omega), getElem!_pos a c hc]
  simp [Array.getElem_push_lt hc]

theorem push_get_last (a : Array Int) (x : Int) : (a.push x)[a.size]! = x := by
  simp

/-- A one-character slice equal to a one-character text lies inside the text. -/
theorem char_fits (t c : String) (j : Nat) (hc : c.length = 1) (h : JSString.slice t j (j + 1) = c) :
    j + 1 ≤ t.length := by
  have := SiteRules.slice_fits t c j 1 (by omega) (by decide) (by simpa using h) hc
  omega

/-- Two one-character slices side by side make the two-character slice. -/
theorem slice_two (t : String) (k : Nat) (a b : String) (ha : JSString.slice t k (k + 1) = a)
    (hb : JSString.slice t (k + 1) (k + 2) = b) (_hal : a.length = 1) (hbl : b.length = 1) :
    JSString.slice t k (k + 2) = a ++ b := by
  have hb' : JSString.slice t ((k + 1 : Nat) : Int) (((k + 1 : Nat) : Int) + 1) = b := by
    rw [show ((k + 1 : Nat) : Int) = (k : Int) + 1 by omega, show (k : Int) + 1 + 1 = (k : Int) + 2 by omega]
    exact hb
  have hk : k + 2 ≤ t.length := by
    have := char_fits t b (k + 1) hbl hb'
    omega
  apply String.toList_inj.mp
  rw [SiteRules.slice_toList t k (k + 2) (by omega) (by omega), String.toList_append, ← ha, ← hb,
    SiteRules.slice_toList t k (k + 1) (by omega) (by omega), SiteRules.slice_toList t (k + 1) (k + 2) (by omega) (by omega)]
  have e1 : (↑k + 2 : Int).toNat - (↑k : Int).toNat = 2 := by omega
  have e2 : (↑k + 1 : Int).toNat - (↑k : Int).toNat = 1 := by omega
  have e3 : (↑k + 2 : Int).toNat - (↑k + 1 : Int).toNat = 1 := by omega
  have e4 : (↑k + 1 : Int).toNat = k + 1 := by omega
  rw [e1, e2, e3, e4]
  simp only [Int.toNat_natCast]
  rw [show List.drop (k + 1) t.toList = (List.drop k t.toList).drop 1 by rw [List.drop_drop]]
  have hM2 : 2 ≤ (List.drop k t.toList).length := by simp [String.length_toList]; omega
  generalize List.drop k t.toList = M at hM2 ⊢
  match M, hM2 with
  | x :: y :: rest, _ => simp

/-- The first character of a slice is the first character of the text it equals. -/
theorem first_of (t u : String) (k n : Nat) (hn : 0 < n) (h : JSString.slice t k (k + n) = u) :
    JSString.slice t k (k + 1) = JSString.slice u 0 1 :=
  SiteRules.slice_head t u k n (by omega) hn (by simpa using h)

/-- A C# verbatim literal's opening holds a quote at its second or third character. -/
theorem verbatim_quote (text : String) (k : Nat)
    (h : JSString.slice text (↑k + 1) (↑k + 2) = "\"" ∨
      (JSString.slice text (↑k + 1) (↑k + 2) = "@" ∨ JSString.slice text (↑k + 1) (↑k + 2) = "$") ∧
        JSString.slice text (↑k + 2) (↑k + 3) = "\"") :
    ∃ j : Nat, k ≤ j ∧ j + 1 ≤ text.length ∧ JSString.slice text j (j + 1) = "\"" := by
  rcases h with h | ⟨_, h⟩
  · have h' : JSString.slice text ((k + 1 : Nat) : Int) (((k + 1 : Nat) : Int) + 1) = "\"" := by
      rw [show ((k + 1 : Nat) : Int) = (k : Int) + 1 by omega, show (k : Int) + 1 + 1 = (k : Int) + 2 by omega]
      exact h
    exact ⟨k + 1, by omega, char_fits text "\"" (k + 1) (by decide) h', h'⟩
  · have h' : JSString.slice text ((k + 2 : Nat) : Int) (((k + 2 : Nat) : Int) + 1) = "\"" := by
      rw [show ((k + 2 : Nat) : Int) = (k : Int) + 2 by omega, show (k : Int) + 2 + 1 = (k : Int) + 3 by omega]
      exact h
    exact ⟨k + 2, by omega, char_fits text "\"" (k + 2) (by decide) h', h'⟩

theorem ite_char_length (t : String) (k : Nat) (hk : k < t.length) (b : Bool) :
    (if b = true then " " else JSString.slice t k (k + 1)).length = 1 := by
  split
  · rfl
  · exact slice_char_length t k hk

theorem slice_append_old (s x : String) (i : Nat) (hx : x.length = 1) (hi : i < s.length) :
    JSString.slice (s ++ x) i (i + 1) = JSString.slice s i (i + 1) := by
  rw [slice_append_char s x i hx (by omega)]
  simp [hi]

/-- What masking keeps of one recorded line comment, after `k` characters. -/
abbrev Comment (text code plain : String) (cL : Bool) (k : Nat) (s e : Int) : Prop :=
  0 ≤ s ∧ s < ↑k ∧ s < e ∧ e ≤ ↑text.length ∧ JSString.slice text s (s + 2) = "//" ∧
    (e = ↑text.length ∨ Pure.isLineBreak (JSString.slice text e (e + 1)) cL = true) ∧
    ∀ i : Nat, s ≤ ↑i → ↑i < e → ¬Pure.isLineBreak (JSString.slice text i (i + 1)) cL = true ∧
      (i < k → JSString.slice code i (i + 1) = " " ∧ JSString.slice plain i (i + 1) = " ")

/-- A recorded comment stays blanked as masking takes one character more, blanking it when it lies inside. -/
theorem comment_step (text code plain : String) (cL : Bool) (k : Nat) (hk : k < text.length) (hc : code.length = k)
    (hp : plain.length = k) (s e : Int) (blank comment : Bool) (h : Comment text code plain cL k s e)
    (hb : s ≤ ↑k → ↑k < e → blank = true ∧ comment = true) :
    Comment text (code ++ if blank = true then " " else JSString.slice text k (k + 1))
      (plain ++ if (blank && comment) = true then " " else JSString.slice text k (k + 1)) cL (k + 1) s e := by
  obtain ⟨h0, h1, h2, h3, h4, h5, h6⟩ := h
  refine ⟨h0, by omega, h2, h3, h4, h5, fun i hi1 hi2 => ⟨(h6 i hi1 hi2).1, fun hik => ?_⟩⟩
  rcases Nat.lt_or_ge i k with hlt | hge
  · rw [slice_append_old _ _ i (ite_char_length text k hk _) (by omega),
      slice_append_old _ _ i (ite_char_length text k hk _) (by omega)]
    exact (h6 i hi1 hi2).2 hlt
  · have : i = k := by omega
    subst this
    obtain ⟨hb1, hb2⟩ := hb hi1 hi2
    rw [slice_append_char _ _ i (ite_char_length text i hk _) (by omega),
      slice_append_char _ _ i (ite_char_length text i hk _) (by omega)]
    simp [hc, hp, hb1, hb2]

/-- A line comment recorded at `k` is blanked at `k` as masking takes that character. -/
theorem comment_new (text code plain : String) (cL : Bool) (k : Nat) (hk : k < text.length) (hc : code.length = k)
    (hp : plain.length = k) (e : Int) (blank comment : Bool) (he1 : (k : Int) + 1 ≤ e) (he2 : e ≤ ↑text.length)
    (hs : JSString.slice text k (k + 2) = "//") (hend : e = ↑text.length ∨ Pure.isLineBreak (JSString.slice text e (e + 1)) cL = true)
    (hnl : ∀ i : Nat, k ≤ i → ↑i < e → ¬Pure.isLineBreak (JSString.slice text i (i + 1)) cL = true)
    (hb : blank = true ∧ comment = true) :
    Comment text (code ++ if blank = true then " " else JSString.slice text k (k + 1))
      (plain ++ if (blank && comment) = true then " " else JSString.slice text k (k + 1)) cL (k + 1) k e := by
  refine ⟨by omega, by omega, by omega, he2, hs, hend, fun i hi1 hi2 => ⟨hnl i (by omega) hi2, fun hik => ?_⟩⟩
  have : i = k := by omega
  subst this
  rw [slice_append_char _ _ i (ite_char_length text i hk _) (by omega),
    slice_append_char _ _ i (ite_char_length text i hk _) (by omega)]
  simp [hc, hp, hb.1, hb.2]

/-! One step of each rule, as the loops that implement it take it. -/

theorem directiveEnd_ge (text : String) (e : Nat) (h : text.length ≤ e) :
    Pure.directiveEndRule text e = text.length := by
  rw [Pure.directiveEndRule]; simp [h]

theorem directiveEnd_stop (text : String) (e : Nat) (h : e < text.length)
    (hc : JSString.slice text e (e + 1) = "\n" ∧ JSString.slice text (↑e - 1) e ≠ "\\" ∧
      ¬(JSString.slice text (↑e - 1) e = "\r" ∧ JSString.slice text (↑e - 2) (↑e - 1) = "\\")) :
    Pure.directiveEndRule text e = e := by
  rw [Pure.directiveEndRule]; simp [show ¬ text.length ≤ e by omega, hc]

theorem directiveEnd_step (text : String) (e : Nat) (h : e < text.length)
    (hc : ¬(JSString.slice text e (e + 1) = "\n" ∧ JSString.slice text (↑e - 1) e ≠ "\\" ∧
      ¬(JSString.slice text (↑e - 1) e = "\r" ∧ JSString.slice text (↑e - 2) (↑e - 1) = "\\"))) :
    Pure.directiveEndRule text e = Pure.directiveEndRule text (e + 1) := by
  conv_lhs => rw [Pure.directiveEndRule]
  simp only [show ¬ e ≥ text.length by omega, ite_false]
  rw [ite_eq_right hc]

theorem line_end_none (text : String) (cL : Bool) (k : Nat) (h : text.length ≤ k) :
    Pure.lineEndRule text cL k = text.length := by
  rw [Pure.lineEndRule]; simp [h]

theorem line_end_here (text : String) (cL : Bool) (k : Nat) (h : k < text.length)
    (hb : Pure.isLineBreak (JSString.slice text k (k + 1)) cL = true) :
    Pure.lineEndRule text cL k = k := by
  rw [Pure.lineEndRule]; simp [show ¬ text.length ≤ k by omega, hb]

theorem line_end_step (text : String) (cL : Bool) (k : Nat) (h : k < text.length)
    (hb : ¬Pure.isLineBreak (JSString.slice text k (k + 1)) cL = true) :
    Pure.lineEndRule text cL k = Pure.lineEndRule text cL (k + 1) := by
  conv_lhs => rw [Pure.lineEndRule]
  simp [show ¬ text.length ≤ k by omega, hb]

/-- Where a line ends: at or past where it is read from, within the text, at a line break or the text's end, with no
line break before it. -/
theorem line_end_facts (text : String) (cL : Bool) (k : Nat) (hk : k ≤ text.length) :
    k ≤ Pure.lineEndRule text cL k ∧ Pure.lineEndRule text cL k ≤ text.length ∧
    (Pure.lineEndRule text cL k = text.length ∨
      Pure.isLineBreak (JSString.slice text (Pure.lineEndRule text cL k) (Pure.lineEndRule text cL k + 1)) cL = true) ∧
    ∀ i : Nat, k ≤ i → (i : Int) < Pure.lineEndRule text cL k → ¬Pure.isLineBreak (JSString.slice text i (i + 1)) cL = true := by
  induction h : text.length - k generalizing k with
  | zero =>
    have : text.length ≤ k := by omega
    rw [line_end_none text cL k this]
    refine ⟨by omega, le_refl _, Or.inl rfl, fun i hi1 hi2 => by omega⟩
  | succ n ih =>
    have hlt : k < text.length := by omega
    by_cases hb : Pure.isLineBreak (JSString.slice text k (k + 1)) cL = true
    · rw [line_end_here text cL k hlt hb]
      exact ⟨le_refl _, by omega, Or.inr (by simpa using hb), fun i hi1 hi2 => by omega⟩
    · rw [line_end_step text cL k hlt hb]
      obtain ⟨h1, h2, h3, h4⟩ := ih (k + 1) (by omega) (by omega)
      refine ⟨by omega, h2, h3, fun i hi1 hi2 => ?_⟩
      rcases Nat.lt_or_ge i (k + 1) with hlt' | hge
      · have : i = k := by omega
        subst this; exact hb
      · exact h4 i hge hi2

theorem find_none (text needle : String) (k : Nat) (h : text.length < k + needle.length) :
    Pure.findRule text needle k = 0 - 1 := by
  rw [Pure.findRule]; simp [show k + needle.length > text.length by omega]

theorem find_here (text needle : String) (k : Nat) (h : k + needle.length ≤ text.length)
    (hc : JSString.slice text k (k + needle.length) = needle) : Pure.findRule text needle k = k := by
  rw [Pure.findRule]; simp [show ¬ k + needle.length > text.length by omega, hc]

theorem find_step (text needle : String) (k : Nat) (h : k + needle.length ≤ text.length)
    (hc : ¬JSString.slice text k (k + needle.length) = needle) :
    Pure.findRule text needle k = Pure.findRule text needle (k + 1) := by
  conv_lhs => rw [Pure.findRule]
  simp [show ¬ k + needle.length > text.length by omega, hc]

theorem quoteRun_stop (text : String) (k : Nat) (h : text.length ≤ k ∨ JSString.slice text k (k + 1) ≠ "\"") :
    Pure.quoteRunRule text k = 0 := by
  rw [Pure.quoteRunRule]
  rcases h with h | h
  · simp [show k ≥ text.length by omega]
  · simp [h]

theorem quoteRun_step (text : String) (k : Nat) (h : k < text.length) (hc : JSString.slice text k (k + 1) = "\"") :
    Pure.quoteRunRule text k = 1 + Pure.quoteRunRule text (k + 1) := by
  conv_lhs => rw [Pure.quoteRunRule]
  simp [show ¬ k ≥ text.length by omega, hc]

theorem quotesFrom_none (text : String) (n : Int) (k : Nat) (h : (text.length : Int) < k + n) :
    Pure.quotesFromRule text n k = 0 - 1 := by
  rw [Pure.quotesFromRule]; simp [show (k : Int) + n > text.length by omega]

theorem quotesFrom_here (text : String) (n : Int) (k : Nat) (h : (k : Int) + n ≤ text.length)
    (hc : n ≤ Pure.quoteRunRule text k) : Pure.quotesFromRule text n k = k := by
  rw [Pure.quotesFromRule]; simp [show ¬ (k : Int) + n > text.length by omega, hc]

theorem quotesFrom_step (text : String) (n : Int) (k : Nat) (h : (k : Int) + n ≤ text.length)
    (hc : ¬ n ≤ Pure.quoteRunRule text k) :
    Pure.quotesFromRule text n k = Pure.quotesFromRule text n (k + 1) := by
  conv_lhs => rw [Pure.quotesFromRule]
  simp [show ¬ (k : Int) + n > text.length by omega, hc]

theorem verbatim_ge (text : String) (j : Nat) (h : text.length ≤ j) : Pure.verbatimEndRule text j = text.length := by
  rw [Pure.verbatimEndRule]; simp [h]

theorem verbatim_stop (text : String) (j : Nat) (h : j < text.length)
    (hc : JSString.slice text j (j + 1) = "\"" ∧ JSString.slice text (j + 1) (j + 2) ≠ "\"") :
    Pure.verbatimEndRule text j = j + 1 := by
  rw [Pure.verbatimEndRule]; simp [show ¬ text.length ≤ j by omega, hc]

theorem verbatim_double (text : String) (j : Nat) (h : j < text.length)
    (hc : JSString.slice text j (j + 1) = "\"") (hd : JSString.slice text (j + 1) (j + 2) = "\"") :
    Pure.verbatimEndRule text j = Pure.verbatimEndRule text (j + 2) := by
  conv_lhs => rw [Pure.verbatimEndRule]
  simp [show ¬ j ≥ text.length by omega, hc, hd]

theorem verbatim_other (text : String) (j : Nat) (h : j < text.length) (hc : JSString.slice text j (j + 1) ≠ "\"") :
    Pure.verbatimEndRule text j = Pure.verbatimEndRule text (j + 1) := by
  conv_lhs => rw [Pure.verbatimEndRule]
  simp [show ¬ j ≥ text.length by omega, hc]

theorem close_ge (text quote : String) (j : Nat) (h : text.length ≤ j) : Pure.closeQuoteRule text quote j = text.length := by
  rw [Pure.closeQuoteRule]; simp [h]

theorem close_stop (text quote : String) (j : Nat) (h : j < text.length)
    (hc : JSString.slice text j (j + 1) = quote ∨ quote ≠ "`" ∧ JSString.slice text j (j + 1) = "\n") :
    Pure.closeQuoteRule text quote j = j + 1 := by
  rw [Pure.closeQuoteRule]; simp [show ¬ text.length ≤ j by omega, hc]

theorem close_escape (text quote : String) (j : Nat) (h : j < text.length)
    (hc : ¬(JSString.slice text j (j + 1) = quote ∨ quote ≠ "`" ∧ JSString.slice text j (j + 1) = "\n"))
    (he : JSString.slice text j (j + 1) = "\\") :
    Pure.closeQuoteRule text quote j = Pure.closeQuoteRule text quote (j + 2) := by
  conv_lhs => rw [Pure.closeQuoteRule]
  simp only [show ¬ j ≥ text.length by omega, ite_false]
  rw [ite_eq_right hc, ite_eq_left he]

theorem close_other (text quote : String) (j : Nat) (h : j < text.length)
    (hc : ¬(JSString.slice text j (j + 1) = quote ∨ quote ≠ "`" ∧ JSString.slice text j (j + 1) = "\n"))
    (he : JSString.slice text j (j + 1) ≠ "\\") :
    Pure.closeQuoteRule text quote j = Pure.closeQuoteRule text quote (j + 1) := by
  conv_lhs => rw [Pure.closeQuoteRule]
  simp only [show ¬ j ≥ text.length by omega, ite_false]
  rw [ite_eq_right hc, ite_eq_right he]

theorem newlines_step (text : String) (cL : Bool) (k : Nat) :
    Pure.newlinesBefore text cL (k + 1) = Pure.newlinesBefore text cL k + (if Pure.isLineBreak (JSString.slice text k (k + 1)) cL = true then 1 else 0) := by
  conv_lhs => rw [Pure.newlinesBefore]
  simp

theorem newlines_zero (text : String) (cL : Bool) : Pure.newlinesBefore text cL 0 = 0 := by
  rw [Pure.newlinesBefore]; simp

theorem comments_end (text : String) (cL cs : Bool) (k : Nat) (te : Int) (ls : Bool) (h : text.length ≤ k) :
    Pure.lineCommentsRule text cL cs k te ls = #[] := by
  rw [Pure.lineCommentsRule]; simp [h]

theorem comments_inside (text : String) (cL cs : Bool) (k : Nat) (te : Int) (ls : Bool) (h : k < text.length)
    (ht : (k : Int) < te) :
    Pure.lineCommentsRule text cL cs k te ls = Pure.lineCommentsRule text cL cs (k + 1) te ls := by
  conv_lhs => rw [Pure.lineCommentsRule]
  simp [show ¬ k ≥ text.length by omega, ht]

theorem comments_token (text : String) (cL cs : Bool) (k : Nat) (te : Int) (ls : Bool) (h : k < text.length)
    (ht : te ≤ k) :
    Pure.lineCommentsRule text cL cs k te ls =
      if (Pure.spanRule text k cL cs ls).lineComment then
        #[k] ++ Pure.lineCommentsRule text cL cs (k + 1) (Pure.spanRule text k cL cs ls).end (Pure.spanRule text k cL cs ls).lineStart
      else Pure.lineCommentsRule text cL cs (k + 1) (Pure.spanRule text k cL cs ls).end (Pure.spanRule text k cL cs ls).lineStart := by
  conv_lhs => rw [Pure.lineCommentsRule]
  simp [show ¬ k ≥ text.length by omega, show ¬ (k : Int) < te by omega]

theorem uncommented_end (text : String) (cL cs : Bool) (k : Nat) (te : Int) (ls cm : Bool) (h : text.length ≤ k) :
    Pure.uncommentedRule text cL cs k te ls cm = "" := by
  rw [Pure.uncommentedRule]; simp [h]

theorem uncommented_inside (text : String) (cL cs : Bool) (k : Nat) (te : Int) (ls cm : Bool) (h : k < text.length)
    (ht : (k : Int) < te) :
    Pure.uncommentedRule text cL cs k te ls cm =
      (if cm = true ∧ ¬Pure.isLineBreak (JSString.slice text k (k + 1)) cL = true then " " else JSString.slice text k (k + 1)) ++
        Pure.uncommentedRule text cL cs (k + 1) te ls cm := by
  conv_lhs => rw [Pure.uncommentedRule]
  simp [show ¬ k ≥ text.length by omega, ht]

theorem uncommented_token (text : String) (cL cs : Bool) (k : Nat) (te : Int) (ls cm : Bool) (h : k < text.length)
    (ht : te ≤ k) :
    Pure.uncommentedRule text cL cs k te ls cm =
      (if (Pure.spanRule text k cL cs ls).comment = true ∧ ¬Pure.isLineBreak (JSString.slice text k (k + 1)) cL = true then " "
        else JSString.slice text k (k + 1)) ++
        Pure.uncommentedRule text cL cs (k + 1) (Pure.spanRule text k cL cs ls).end (Pure.spanRule text k cL cs ls).lineStart
          (Pure.spanRule text k cL cs ls).comment := by
  conv_lhs => rw [Pure.uncommentedRule]
  simp [show ¬ k ≥ text.length by omega, show ¬ (k : Int) < te by omega]

theorem charLiteral_bounds (text : String) (a : Nat) :
    Pure.charLiteralRule text a = 0 ∨ (3 ≤ Pure.charLiteralRule text a ∧ a + Pure.charLiteralRule text a ≤ text.length) := by
  unfold Pure.charLiteralRule
  simp only []
  split_ifs with h1 h2 h3 h4 h5 h6 h7
  · left; rfl
  · right
    have := slice_quote_fits text _ _ (by omega) (by omega) h3.2.2.2
    exact ⟨le_refl 3, by omega⟩
  · left; rfl
  · right
    have := slice_quote_fits text _ _ (by omega) (by omega) h4.2.2
    exact ⟨by (show 3 ≤ (_ : Nat)); omega, by omega⟩
  · right
    have := slice_quote_fits text _ _ (by omega) (by omega) h5.2.2
    exact ⟨by (show 3 ≤ (_ : Nat)); omega, by omega⟩
  · right
    have := slice_quote_fits text _ _ (by omega) (by omega) h6.2
    exact ⟨by (show 3 ≤ (_ : Nat)); omega, by omega⟩
  · right
    have := slice_quote_fits text _ _ (by omega) (by omega) h7.2.2
    exact ⟨by (show 3 ≤ (_ : Nat)); omega, by omega⟩
  · left; rfl

/-! Where the scans stop: never before they start, unless the text ends first. -/


theorem directiveEnd_min (text : String) : ∀ n e : Nat, text.length - e = n → min e text.length ≤ Pure.directiveEndRule text e := by
  intro n
  induction n using Nat.strong_induction_on with
  | _ n ih =>
    intro e hn
    by_cases h : text.length ≤ e
    · rw [directiveEnd_ge text e h]; omega
    · by_cases hc : JSString.slice text e (e + 1) = "\n" ∧ JSString.slice text (↑e - 1) e ≠ "\\" ∧
          ¬(JSString.slice text (↑e - 1) e = "\r" ∧ JSString.slice text (↑e - 2) (↑e - 1) = "\\")
      · rw [directiveEnd_stop text e (by omega) hc]; omega
      · rw [directiveEnd_step text e (by omega) hc]
        have := ih (text.length - (e + 1)) (by omega) (e + 1) rfl
        omega

theorem verbatim_min (text : String) : ∀ n j : Nat, text.length - j = n → min j text.length ≤ Pure.verbatimEndRule text j := by
  intro n
  induction n using Nat.strong_induction_on with
  | _ n ih =>
    intro j hn
    by_cases h : text.length ≤ j
    · rw [verbatim_ge text j h]; omega
    · by_cases hc : JSString.slice text j (j + 1) = "\"" ∧ JSString.slice text (j + 1) (j + 2) ≠ "\""
      · rw [verbatim_stop text j (by omega) hc]; omega
      · by_cases hq : JSString.slice text j (j + 1) = "\""
        · have hd : JSString.slice text (j + 1) (j + 2) = "\"" := by
            by_contra hd; exact hc ⟨hq, hd⟩
          rw [verbatim_double text j (by omega) hq hd]
          have := ih (text.length - (j + 2)) (by omega) (j + 2) rfl
          omega
        · rw [verbatim_other text j (by omega) hq]
          have := ih (text.length - (j + 1)) (by omega) (j + 1) rfl
          omega

theorem close_min (text quote : String) : ∀ n j : Nat, text.length - j = n → min j text.length ≤ Pure.closeQuoteRule text quote j := by
  intro n
  induction n using Nat.strong_induction_on with
  | _ n ih =>
    intro j hn
    by_cases h : text.length ≤ j
    · rw [close_ge text quote j h]; omega
    · by_cases hc : JSString.slice text j (j + 1) = quote ∨ quote ≠ "`" ∧ JSString.slice text j (j + 1) = "\n"
      · rw [close_stop text quote j (by omega) hc]; omega
      · by_cases he : JSString.slice text j (j + 1) = "\\"
        · rw [close_escape text quote j (by omega) hc he]
          have := ih (text.length - (j + 2)) (by omega) (j + 2) rfl
          omega
        · rw [close_other text quote j (by omega) hc he]
          have := ih (text.length - (j + 1)) (by omega) (j + 1) rfl
          omega

theorem quotesFrom_ge (text : String) (q : Int) : ∀ n k : Nat, text.length + 1 - k = n →
    Pure.quotesFromRule text q k = 0 - 1 ∨ (k : Int) ≤ Pure.quotesFromRule text q k := by
  intro n
  induction n using Nat.strong_induction_on with
  | _ n ih =>
    intro k hn
    by_cases h : (text.length : Int) < k + q
    · left; exact quotesFrom_none text q k h
    · by_cases hc : q ≤ Pure.quoteRunRule text k
      · right; rw [quotesFrom_here text q k (by omega) hc]
      · rw [quotesFrom_step text q k (by omega) hc]
        by_cases hk : text.length < k
        · left; exact quotesFrom_none text q (k + 1) (by omega)
        · rcases ih (text.length + 1 - (k + 1)) (by omega) (k + 1) rfl with h' | h'
          · left; exact h'
          · right; omega

theorem kind_newline (text : String) (k : Nat) (cL cs ls : Bool) (h : JSString.slice text k (k + 1) = "\n") :
    Pure.tokenKindRule text k cL cs ls = 0 := by
  unfold Pure.tokenKindRule; simp [h]

theorem kind2_slashes (text : String) (k : Nat) (cL cs ls : Bool) (h : Pure.tokenKindRule text k cL cs ls = 2) :
    JSString.slice text k (k + 1) = "/" ∧ JSString.slice text (k + 1) (k + 2) = "/" := by
  unfold Pure.tokenKindRule at h
  simp only [] at h
  split_ifs at h with h1 h2 h3 <;> omega

theorem kind5_quote (text : String) (k : Nat) (cL cs ls : Bool) (h : Pure.tokenKindRule text k cL cs ls = 5) :
    JSString.slice text k (k + 1) = "\"" := by
  unfold Pure.tokenKindRule at h
  simp only [] at h
  split_ifs at h with h1 h2 h3 h4 h5 h6 <;> try omega
  have := first_of text "\"\"\"" k 3 (by omega) (by simpa using h6.2)
  rw [this]; decide

theorem kind8_literal (text : String) (k : Nat) (cL cs ls : Bool) (h : Pure.tokenKindRule text k cL cs ls = 8) :
    0 < Pure.charLiteralRule text k := by
  unfold Pure.tokenKindRule at h
  simp only [] at h
  split_ifs at h with h1 h2 h3 h4 h5 h6 h7 h8 h9 <;> try omega
  exact h9.2

/-! The token the rule reads, kind by kind. -/

section Span
variable (text : String) (k : Nat) (cL cs ls : Bool)

theorem span_kind01 (h : Pure.tokenKindRule text k cL cs ls ≤ 1) :
    Pure.spanRule text k cL cs ls =
      { «end» := k + 1, «from» := k, «to» := k, comment := false, lineComment := false, lineStart := true } := by
  unfold Pure.spanRule; simp [h]

theorem span_kind2 (h : Pure.tokenKindRule text k cL cs ls = 2) :
    Pure.spanRule text k cL cs ls =
      { «end» := Pure.lineEndRule text cL k, «from» := k, «to» := Pure.lineEndRule text cL k, comment := true,
        lineComment := true,
        lineStart := decide (JSString.slice text (Pure.lineEndRule text cL k - 1) (Pure.lineEndRule text cL k) = "\n") } := by
  unfold Pure.spanRule; simp [h]

theorem span_kind3 (h : Pure.tokenKindRule text k cL cs ls = 3) :
    Pure.spanRule text k cL cs ls =
      let close := Pure.findRule text "*/" (k + 2)
      let blockEnd : Int := if close ≥ 0 then close + 2 else text.length
      { «end» := blockEnd, «from» := k, «to» := blockEnd, comment := true, lineComment := false,
        lineStart := decide (JSString.slice text (blockEnd - 1) blockEnd = "\n") } := by
  unfold Pure.spanRule; simp [h]

theorem span_kind4 (h : Pure.tokenKindRule text k cL cs ls = 4) :
    Pure.spanRule text k cL cs ls =
      { «end» := Pure.directiveEndRule text k, «from» := k, «to» := Pure.directiveEndRule text k, comment := false,
        lineComment := false,
        lineStart := decide (JSString.slice text (↑(Pure.directiveEndRule text k) - 1) (Pure.directiveEndRule text k) = "\n") } := by
  unfold Pure.spanRule; simp [h]

theorem span_kind5 (h : Pure.tokenKindRule text k cL cs ls = 5) :
    Pure.spanRule text k cL cs ls =
      let quotes := Pure.quoteRunRule text k
      let close := Pure.quotesFromRule text quotes (k + quotes)
      let raw : Int := if close ≥ 0 then close + quotes else text.length
      { «end» := raw, «from» := k + 1, «to» := raw - 1, comment := false, lineComment := false,
        lineStart := decide (JSString.slice text (raw - 1) raw = "\n") } := by
  unfold Pure.spanRule; simp [h]

theorem span_kind6 (h : Pure.tokenKindRule text k cL cs ls = 6) :
    Pure.spanRule text k cL cs ls =
      let quoteAt : Nat := if JSString.slice text (k + 1) (k + 2) = "\"" then k + 1 else k + 2
      let verbatim := Pure.verbatimEndRule text (quoteAt + 1)
      { «end» := verbatim, «from» := quoteAt + 1, «to» := ↑verbatim - 1, comment := false, lineComment := false,
        lineStart := decide (JSString.slice text (↑verbatim - 1) verbatim = "\n") } := by
  unfold Pure.spanRule; simp [h]

theorem span_kind7 (h : Pure.tokenKindRule text k cL cs ls = 7) :
    Pure.spanRule text k cL cs ls =
      let quoted := Pure.closeQuoteRule text (JSString.slice text k (k + 1)) (k + 1)
      { «end» := quoted, «from» := k + 1, «to» := ↑quoted - 1, comment := false, lineComment := false,
        lineStart := decide (JSString.slice text (↑quoted - 1) quoted = "\n") } := by
  unfold Pure.spanRule; simp [h]

theorem span_kind8 (h : Pure.tokenKindRule text k cL cs ls = 8) :
    Pure.spanRule text k cL cs ls =
      let literal := Pure.charLiteralRule text k
      { «end» := k + literal, «from» := k + 1, «to» := ↑k + ↑literal - 1, comment := false, lineComment := false,
        lineStart := decide (JSString.slice text (↑k + ↑literal - 1) (k + literal) = "\n") } := by
  unfold Pure.spanRule; simp [h]

theorem span_kind9 (h1 : ¬ Pure.tokenKindRule text k cL cs ls ≤ 1) (h2 : Pure.tokenKindRule text k cL cs ls ≠ 2)
    (h3 : Pure.tokenKindRule text k cL cs ls ≠ 3) (h4 : Pure.tokenKindRule text k cL cs ls ≠ 4)
    (h5 : Pure.tokenKindRule text k cL cs ls ≠ 5) (h6 : Pure.tokenKindRule text k cL cs ls ≠ 6)
    (h7 : Pure.tokenKindRule text k cL cs ls ≠ 7) (h8 : Pure.tokenKindRule text k cL cs ls ≠ 8) :
    Pure.spanRule text k cL cs ls =
      { «end» := k + 1, «from» := k, «to» := k, comment := false, lineComment := false, lineStart := false } := by
  unfold Pure.spanRule; simp [h1, h2, h3, h4, h5, h6, h7, h8]

end Span

/-! What the masking's loop keeps of the rules, one character at a time. -/

theorem span_lineComment_end (text : String) (k : Nat) (cL cs ls : Bool)
    (h : (Pure.spanRule text k cL cs ls).lineComment = true) :
    (Pure.spanRule text k cL cs ls).end = Pure.lineEndRule text cL k := by
  unfold Pure.spanRule at h ⊢
  simp only [] at h ⊢
  split_ifs at h ⊢
  simp_all

theorem cons_size (k : Nat) (rest : Array Nat) : (#[k] ++ rest).size = rest.size + 1 := by
  simp; omega

theorem cons_get_zero (k : Nat) (rest : Array Nat) : (#[k] ++ rest)[0]! = k := by
  simp

theorem cons_get_succ (k : Nat) (rest : Array Nat) (c : Nat) (hc : c < rest.size) :
    (#[k] ++ rest)[c + 1]! = rest[c]! := by
  rw [getElem!_pos (#[k] ++ rest) (c + 1) (by simp; omega), getElem!_pos rest c hc]
  rw [Array.getElem_append_right (by simp)]
  simp

theorem plain_inside (text plain R : String) (cL cs : Bool) (k : Nat) (te fr upto : Int) (ls cm : Bool)
    (hk : k < text.length) (hte : (k : Int) < te) (h12 : cm = true → (k : Int) < te → fr ≤ k ∧ upto = te)
    (h : plain ++ Pure.uncommentedRule text cL cs k te ls cm = R) :
    (plain ++ if (decide (fr ≤ ↑k) && decide (↑k < upto) && !Pure.isLineBreak (JSString.slice text k (k + 1)) cL && cm) = true
        then " " else JSString.slice text k (k + 1)) ++ Pure.uncommentedRule text cL cs (k + 1) te ls cm = R := by
  rw [← h, uncommented_inside text cL cs k te ls cm hk hte, String.append_assoc]
  congr 1
  by_cases hc : cm = true
  · obtain ⟨h1, h2⟩ := h12 hc hte
    by_cases hn : Pure.isLineBreak (JSString.slice text k (k + 1)) cL = true <;> simp [hc, hn, h1, h2, hte]
  · simp [hc]

theorem plain_token (text plain R : String) (cL cs : Bool) (k : Nat) (te fr upto e : Int) (ls cm cmt ls' : Bool)
    (hk : k < text.length) (hte : te ≤ k) (h : plain ++ Pure.uncommentedRule text cL cs k te ls cm = R)
    (he : e = (Pure.spanRule text k cL cs ls).end) (hc : cmt = (Pure.spanRule text k cL cs ls).comment)
    (hl : ls' = (Pure.spanRule text k cL cs ls).lineStart) (h8 : cmt = true → fr = k ∧ upto = e) (h7 : (k : Int) + 1 ≤ e) :
    (plain ++ if (decide (fr ≤ ↑k) && decide (↑k < upto) && !Pure.isLineBreak (JSString.slice text k (k + 1)) cL && cmt) = true
        then " " else JSString.slice text k (k + 1)) ++ Pure.uncommentedRule text cL cs (k + 1) e ls' cmt = R := by
  rw [← h, uncommented_token text cL cs k te ls cm hk hte, String.append_assoc, ← he, ← hc, ← hl]
  congr 1
  by_cases hcm : cmt = true
  · obtain ⟨h1, h2⟩ := h8 hcm
    by_cases hn : Pure.isLineBreak (JSString.slice text k (k + 1)) cL = true <;> simp [hcm, hn, h1, h2]
    omega
  · simp [hcm]

/-- A flag pushed on an accumulator, the rule's next flag, keeps the accumulator a prefix of the whole and the rest after it. -/
theorem flags_push (acc rest rest' whole : Array Bool) (x : Bool) (h : rest = #[x] ++ rest')
    (h3 : acc.size + rest.size = whole.size)
    (h4 : ∀ i < acc.size, acc[i]! = whole[i]!)
    (h5 : ∀ i < rest.size, rest[i]! = whole[acc.size + i]!) :
    (acc.push x).size + rest'.size = whole.size ∧
    (∀ i < (acc.push x).size, (acc.push x)[i]! = whole[i]!) ∧
    (∀ i < rest'.size, rest'[i]! = whole[(acc.push x).size + i]!) := by
  subst h
  refine ⟨?_, ?_, ?_⟩
  · simp only [Array.size_append, List.size_toArray, List.length_cons, List.length_nil] at h3
    simp only [Array.size_push]; omega
  · intro i hi
    simp only [Array.size_push] at hi
    rcases Nat.lt_or_ge i acc.size with hlt | hge
    · rw [getElem!_pos (acc.push x) i (by simp; omega), Array.getElem_push_lt hlt, ← getElem!_pos acc i hlt]
      exact h4 i hlt
    · have hi' : i = acc.size := by omega
      subst hi'
      have := h5 0 (by simp)
      simp only [Nat.add_zero] at this
      rw [← this]
      simp
  · intro i hi
    have := h5 (i + 1) (by simp; omega)
    rw [Array.size_push, show acc.size + 1 + i = acc.size + (i + 1) by omega, ← this]
    rw [getElem!_pos _ (i + 1) (by simp; omega), getElem!_pos rest' i hi]
    simp [Array.getElem_append_right]

/-- The prefix half of `flags_push`, which needs only the rule's next flag. -/
theorem flags_push_prefix (acc rest whole : Array Bool) (x : Bool) (h0 : 0 < rest.size) (hx : rest[0]! = x)
    (h4 : ∀ i < acc.size, acc[i]! = whole[i]!)
    (h5 : ∀ i < rest.size, rest[i]! = whole[acc.size + i]!) :
    ∀ i < (acc.push x).size, (acc.push x)[i]! = whole[i]! := by
  intro i hi
  simp only [Array.size_push] at hi
  rcases Nat.lt_or_ge i acc.size with hlt | hge
  · rw [getElem!_pos (acc.push x) i (by simp; omega), Array.getElem_push_lt hlt, ← getElem!_pos acc i hlt]
    exact h4 i hlt
  · have hi' : i = acc.size := by omega
    subst hi'
    have := h5 0 h0
    simp only [Nat.add_zero, hx] at this
    rw [← this]
    simp

/-- A rule step that adds no flag keeps the accumulator's invariants as they are. -/
theorem flags_skip (acc rest rest' whole : Array Bool) (h : rest = rest')
    (h3 : acc.size + rest.size = whole.size)
    (h5 : ∀ i < rest.size, rest[i]! = whole[acc.size + i]!) :
    acc.size + rest'.size = whole.size ∧ (∀ i < rest'.size, rest'[i]! = whole[acc.size + i]!) := by
  subst h; exact ⟨h3, h5⟩

/-- Joining strings with nothing between them is concatenating them. -/
theorem intercalate_empty_eq_join (l : List String) : String.intercalate "" l = String.join l := by
  induction l with
  | nil => simp
  | cons h t ih =>
    cases t with
    | nil => simp
    | cons h2 t2 =>
      rw [String.intercalate_cons_cons, String.join_cons, ← ih]
      simp

/-- One more part joined is the joined parts and the part. -/
theorem join_push (a : Array String) (x : String) :
    String.intercalate "" (a.push x).toList = String.intercalate "" a.toList ++ x := by
  rw [Array.toList_push, intercalate_empty_eq_join, intercalate_empty_eq_join, String.join_append]
  simp

theorem join_empty : String.intercalate "" (#[] : Array String).toList = "" := by simp

/-- One more part, then the parts joined onto what came before when they are full: the same text as the parts so far
    joined with the part after them, full or not. -/
theorem flush_push (d : String) (p : Array String) (x : String) (c : Prop) [Decidable c] :
    (if c then d ++ String.intercalate "" (p.push x).toList else d) ++
      String.intercalate "" (if c then (#[] : Array String) else p.push x).toList =
    d ++ String.intercalate "" p.toList ++ x := by
  split <;> (rw [join_push]; simp [String.append_assoc])

/-- Past the code's end, the attribute-line rule has no line left. -/
theorem attr_past (code : String) (k : Nat) (st : Int) (d : Int) (sc ai : Bool) (h : code.length < k) :
    Pure.attributeLinesRule code k st d sc ai = #[] := by
  rw [Pure.attributeLinesRule]; simp [h]

end TrustMaskRules
