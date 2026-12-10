import «rust-text-rules.types»

/-! Facts about the rules the contracts of `rust-text-rules.ts` are stated with: each rule's equations, one case at a
time, and the bounds on where a comment or literal the lexing rule reads can end. -/

namespace RustTextRules

/-- A one-element slice's first element is the element at its start, past the end as well. -/
@[simp, grind =] theorem extract_get0 {α : Type} [Inhabited α] (a : Array α) (i : Nat) : (a.extract i (i + 1))[0]! = a[i]! := by
  by_cases h : i < a.size
  · rw [getElem!_pos (a.extract i (i + 1)) 0 (by simp; omega), getElem!_pos a i h]
    simp
  · rw [getElem!_neg a i h, getElem!_neg (a.extract i (i + 1)) 0 (by simp; omega)]

theorem charAt_of_lt (chars : Array String) (i : Nat) (h : i < chars.size) : Pure.charAt chars i = chars[i]! := by
  simp [Pure.charAt, h]

theorem charAt_of_ge (chars : Array String) (i : Nat) (h : chars.size ≤ i) : Pure.charAt chars i = "" := by
  simp [Pure.charAt]; omega

/-- A code point the rules compare with a non-empty text is inside the source. -/
theorem lt_of_charAt_eq (chars : Array String) (i : Nat) (s : String) (hs : s ≠ "") (h : Pure.charAt chars i = s) :
    i < chars.size := by
  by_contra hn
  rw [charAt_of_ge chars i (by omega)] at h
  exact hs h.symm

theorem newlinesBefore_succ (chars : Array String) (n : Nat) :
    Pure.newlinesBefore chars (n + 1) = Pure.newlinesBefore chars n + (if Pure.charAt chars n = "\n" then 1 else 0) := by
  rw [Pure.newlinesBefore]; simp

theorem lineEndFrom_ge (chars : Array String) (e : Nat) (h : chars.size ≤ e) : Pure.lineEndFrom chars e = chars.size := by
  rw [Pure.lineEndFrom, ite_eq_left h]

theorem lineEndFrom_nl (chars : Array String) (e : Nat) (h : e < chars.size) (hc : Pure.charAt chars e = "\n") :
    Pure.lineEndFrom chars e = e := by
  rw [Pure.lineEndFrom, ite_eq_right (by omega), ite_eq_left hc]

theorem lineEndFrom_step (chars : Array String) (e : Nat) (h : e < chars.size) (hc : Pure.charAt chars e ≠ "\n") :
    Pure.lineEndFrom chars e = Pure.lineEndFrom chars (e + 1) := by
  rw [Pure.lineEndFrom, ite_eq_right (by omega), ite_eq_right hc]

theorem lineEndFrom_bounds (chars : Array String) (e : Nat) (he : e ≤ chars.size) :
    e ≤ Pure.lineEndFrom chars e ∧ Pure.lineEndFrom chars e ≤ chars.size := by
  by_cases h : chars.size ≤ e
  · rw [lineEndFrom_ge chars e h]; ((try unfold Offset at *); omega)
  · by_cases hc : Pure.charAt chars e = "\n"
    · rw [lineEndFrom_nl chars e (by omega) hc]; ((try unfold Offset at *); omega)
    · rw [lineEndFrom_step chars e (by omega) hc]
      have := lineEndFrom_bounds chars (e + 1) (by omega)
      ((try unfold Offset at *); omega)
termination_by chars.size - e

theorem blockEndFrom_ge (chars : Array String) (e d : Nat) (h : chars.size ≤ e) : Pure.blockEndFrom chars e d = chars.size := by
  rw [Pure.blockEndFrom, ite_eq_left h]

theorem blockEndFrom_open (chars : Array String) (e d : Nat) (h : e < chars.size)
    (hc : Pure.charAt chars e = "/" ∧ Pure.charAt chars (e + 1) = "*") :
    Pure.blockEndFrom chars e d = Pure.blockEndFrom chars (e + 2) (d + 1) := by
  rw [Pure.blockEndFrom, ite_eq_right (by omega), ite_eq_left hc]

theorem blockEndFrom_close_last (chars : Array String) (e d : Nat) (h : e < chars.size)
    (ho : ¬(Pure.charAt chars e = "/" ∧ Pure.charAt chars (e + 1) = "*"))
    (hc : Pure.charAt chars e = "*" ∧ Pure.charAt chars (e + 1) = "/") (hd : d ≤ 1) :
    Pure.blockEndFrom chars e d = e + 2 := by
  rw [Pure.blockEndFrom, ite_eq_right (by omega), ite_eq_right ho, ite_eq_left hc, ite_eq_left hd]

theorem blockEndFrom_close (chars : Array String) (e d : Nat) (h : e < chars.size)
    (ho : ¬(Pure.charAt chars e = "/" ∧ Pure.charAt chars (e + 1) = "*"))
    (hc : Pure.charAt chars e = "*" ∧ Pure.charAt chars (e + 1) = "/") (hd : ¬d ≤ 1) :
    Pure.blockEndFrom chars e d = Pure.blockEndFrom chars (e + 2) (d - 1) := by
  rw [Pure.blockEndFrom, ite_eq_right (by omega), ite_eq_right ho, ite_eq_left hc, ite_eq_right hd]

theorem blockEndFrom_step (chars : Array String) (e d : Nat) (h : e < chars.size)
    (ho : ¬(Pure.charAt chars e = "/" ∧ Pure.charAt chars (e + 1) = "*"))
    (hc : ¬(Pure.charAt chars e = "*" ∧ Pure.charAt chars (e + 1) = "/")) :
    Pure.blockEndFrom chars e d = Pure.blockEndFrom chars (e + 1) d := by
  rw [Pure.blockEndFrom, ite_eq_right (by omega), ite_eq_right ho, ite_eq_right hc]

theorem blockEndFrom_bounds (chars : Array String) (e d : Nat) :
    min e chars.size ≤ Pure.blockEndFrom chars e d ∧ Pure.blockEndFrom chars e d ≤ chars.size := by
  by_cases h : chars.size ≤ e
  · rw [blockEndFrom_ge chars e d h]; ((try unfold Offset at *); omega)
  · by_cases ho : Pure.charAt chars e = "/" ∧ Pure.charAt chars (e + 1) = "*"
    · rw [blockEndFrom_open chars e d (by omega) ho]
      have := blockEndFrom_bounds chars (e + 2) (d + 1)
      have := lt_of_charAt_eq chars (e + 1) "*" (by decide) ho.2
      ((try unfold Offset at *); omega)
    · by_cases hc : Pure.charAt chars e = "*" ∧ Pure.charAt chars (e + 1) = "/"
      · have := lt_of_charAt_eq chars (e + 1) "/" (by decide) hc.2
        by_cases hd : d ≤ 1
        · rw [blockEndFrom_close_last chars e d (by omega) ho hc hd]; ((try unfold Offset at *); omega)
        · rw [blockEndFrom_close chars e d (by omega) ho hc hd]
          have := blockEndFrom_bounds chars (e + 2) (d - 1)
          ((try unfold Offset at *); omega)
      · rw [blockEndFrom_step chars e d (by omega) ho hc]
        have := blockEndFrom_bounds chars (e + 1) d
        ((try unfold Offset at *); omega)
termination_by chars.size - e

theorem closeQuoteFrom_ge (chars : Array String) (q : String) (e : Nat) (h : chars.size ≤ e) :
    Pure.closeQuoteFrom chars q e = chars.size := by
  rw [Pure.closeQuoteFrom, ite_eq_left h]

theorem closeQuoteFrom_quote (chars : Array String) (q : String) (e : Nat) (h : e < chars.size) (hc : Pure.charAt chars e = q) :
    Pure.closeQuoteFrom chars q e = e + 1 := by
  rw [Pure.closeQuoteFrom, ite_eq_right (by omega), ite_eq_left hc]

theorem closeQuoteFrom_escape (chars : Array String) (q : String) (e : Nat) (h : e < chars.size) (hq : Pure.charAt chars e ≠ q)
    (hc : Pure.charAt chars e = "\\") : Pure.closeQuoteFrom chars q e = Pure.closeQuoteFrom chars q (e + 2) := by
  rw [Pure.closeQuoteFrom, ite_eq_right (by omega), ite_eq_right hq, ite_eq_left hc]

theorem closeQuoteFrom_step (chars : Array String) (q : String) (e : Nat) (h : e < chars.size) (hq : Pure.charAt chars e ≠ q)
    (hc : Pure.charAt chars e ≠ "\\") : Pure.closeQuoteFrom chars q e = Pure.closeQuoteFrom chars q (e + 1) := by
  rw [Pure.closeQuoteFrom, ite_eq_right (by omega), ite_eq_right hq, ite_eq_right hc]

theorem closeQuoteFrom_bounds (chars : Array String) (q : String) (e : Nat) :
    min (e + 1) chars.size ≤ Pure.closeQuoteFrom chars q e ∧ Pure.closeQuoteFrom chars q e ≤ chars.size := by
  by_cases h : chars.size ≤ e
  · rw [closeQuoteFrom_ge chars q e h]; ((try unfold Offset at *); omega)
  · by_cases hq : Pure.charAt chars e = q
    · rw [closeQuoteFrom_quote chars q e (by omega) hq]; ((try unfold Offset at *); omega)
    · by_cases hc : Pure.charAt chars e = "\\"
      · rw [closeQuoteFrom_escape chars q e (by omega) hq hc]
        have := closeQuoteFrom_bounds chars q (e + 2)
        ((try unfold Offset at *); omega)
      · rw [closeQuoteFrom_step chars q e (by omega) hq hc]
        have := closeQuoteFrom_bounds chars q (e + 1)
        ((try unfold Offset at *); omega)
termination_by chars.size - e

theorem hashesFrom_stop (chars : Array String) (p : Nat) (h : chars.size ≤ p ∨ Pure.charAt chars p ≠ "#") :
    Pure.hashesFrom chars p = 0 := by
  rw [Pure.hashesFrom, ite_eq_left h]

theorem hashesFrom_step (chars : Array String) (p : Nat) (h : p < chars.size) (hc : Pure.charAt chars p = "#") :
    Pure.hashesFrom chars p = 1 + Pure.hashesFrom chars (p + 1) := by
  rw [Pure.hashesFrom, ite_eq_right (by simp [hc]; omega)]

theorem allHashes_zero (chars : Array String) (f : Nat) : Pure.allHashes chars f 0 = true := by
  rw [Pure.allHashes]; simp

theorem allHashes_succ (chars : Array String) (f n : Nat) :
    Pure.allHashes chars f (n + 1) = (decide (Pure.charAt chars f = "#") && Pure.allHashes chars (f + 1) n) := by
  rw [Pure.allHashes]; simp

/-- `n` hashes from `f` on lie inside the source. -/
theorem allHashes_le (chars : Array String) (f n : Nat) (h : Pure.allHashes chars f n = true) (hn : 0 < n) :
    f + n ≤ chars.size := by
  induction n generalizing f with
  | zero => omega
  | succ m ih =>
    rw [allHashes_succ] at h
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h
    have := lt_of_charAt_eq chars f "#" (by decide) h.1
    by_cases hm : m = 0
    · omega
    · have := ih (f + 1) h.2 (by omega); omega

theorem rawCloseFrom_ge (chars : Array String) (j n : Nat) (h : chars.size ≤ j) : Pure.rawCloseFrom chars j n = chars.size := by
  rw [Pure.rawCloseFrom, ite_eq_left h]

theorem rawCloseFrom_close (chars : Array String) (j n : Nat) (h : j < chars.size)
    (hc : Pure.charAt chars j = "\"" ∧ Pure.allHashes chars (j + 1) n = true) : Pure.rawCloseFrom chars j n = j + 1 + n := by
  rw [Pure.rawCloseFrom, ite_eq_right (by omega), ite_eq_left hc]

theorem rawCloseFrom_step (chars : Array String) (j n : Nat) (h : j < chars.size)
    (hc : ¬(Pure.charAt chars j = "\"" ∧ Pure.allHashes chars (j + 1) n = true)) :
    Pure.rawCloseFrom chars j n = Pure.rawCloseFrom chars (j + 1) n := by
  rw [Pure.rawCloseFrom, ite_eq_right (by omega), ite_eq_right hc]

theorem rawCloseFrom_bounds (chars : Array String) (j n : Nat) :
    min (j + 1) chars.size ≤ Pure.rawCloseFrom chars j n ∧ Pure.rawCloseFrom chars j n ≤ chars.size := by
  by_cases h : chars.size ≤ j
  · rw [rawCloseFrom_ge chars j n h]; ((try unfold Offset at *); omega)
  · by_cases hc : Pure.charAt chars j = "\"" ∧ Pure.allHashes chars (j + 1) n = true
    · rw [rawCloseFrom_close chars j n (by omega) hc]
      by_cases hn : n = 0
      · ((try unfold Offset at *); omega)
      · have := allHashes_le chars (j + 1) n hc.2 (by omega); ((try unfold Offset at *); omega)
    · rw [rawCloseFrom_step chars j n (by omega) hc]
      have := rawCloseFrom_bounds chars (j + 1) n
      ((try unfold Offset at *); omega)
termination_by chars.size - j

theorem rawPrefixEnd_cases (chars : Array String) (n : Nat) : Pure.rawPrefixEnd chars n = 0 ∨ n < Pure.rawPrefixEnd chars n := by
  unfold Pure.rawPrefixEnd
  simp only []
  split_ifs <;> ((try unfold Offset at *); omega)

/-- A raw string the lexing rule reads ends past its start and inside the source. -/
theorem rawEndRule_gt (chars : Array String) (n : Nat) (h : 0 < Pure.rawEndRule chars n) :
    n < Pure.rawEndRule chars n ∧ Pure.rawEndRule chars n ≤ chars.size := by
  unfold Pure.rawEndRule at h ⊢
  simp only [] at h ⊢
  split_ifs at h ⊢ with h1 h2
  · ((try unfold Offset at *); omega)
  · ((try unfold Offset at *); omega)
  · simp only [ge_iff_le, not_or, Decidable.not_not] at h2
    have hq := lt_of_charAt_eq chars _ "\"" (by decide) h2.2
    have hp := rawPrefixEnd_cases chars n
    have := rawCloseFrom_bounds chars (Pure.rawPrefixEnd chars n + Pure.hashesFrom chars (Pure.rawPrefixEnd chars n) + 1)
      (Pure.hashesFrom chars (Pure.rawPrefixEnd chars n))
    ((try unfold Offset at *); omega)

theorem charLiteralLength_of_ne (chars : Array String) (n : Nat) (h : Pure.charAt chars n ≠ "'") :
    Pure.charLiteralLength chars n = 0 := by
  unfold Pure.charLiteralLength; rw [ite_eq_left h]

/-- A char literal the lexing rule reads lies inside the source. -/
theorem charLiteralLength_le (chars : Array String) (n : Nat) : n + Pure.charLiteralLength chars n ≤ chars.size ∨
    Pure.charLiteralLength chars n = 0 := by
  unfold Pure.charLiteralLength
  simp only []
  split_ifs with h1 h2 h3 h4 h5 h6 h7 h8 h9
  all_goals first
    | (right; rfl)
    | (left; have := lt_of_charAt_eq chars _ "'" (by decide) h4.2; ((try unfold Offset at *); omega))
    | (left; have := lt_of_charAt_eq chars _ "'" (by decide) h5.2.2.2; ((try unfold Offset at *); omega))
    | (left; have := lt_of_charAt_eq chars _ "'" (by decide) h6.2.2.2.2.2; ((try unfold Offset at *); omega))
    | (left; have := lt_of_charAt_eq chars _ "'" (by decide) h7.2.2.2; ((try unfold Offset at *); omega))
    | (left; have := lt_of_charAt_eq chars _ "'" (by decide) h8.2.2.2.2.2; ((try unfold Offset at *); omega))
    | (left; have := lt_of_charAt_eq chars _ "'" (by decide) h9.2.2.2; ((try unfold Offset at *); omega))

/-- The comment or literal the lexing rule reads at a code point of the source ends at or past it, and inside the source. -/
theorem spanRule_bounds (chars : Array String) (n : Nat) (h : n < chars.size) :
    n ≤ (Pure.spanRule chars n).end ∧ (Pure.spanRule chars n).end ≤ chars.size := by
  unfold Pure.spanRule
  simp only []
  split_ifs with h1 h2 h3 h4 h5 h6 h7
  · exact lineEndFrom_bounds chars n (by omega)
  · have := blockEndFrom_bounds chars (n + 2) 1; simp only []; ((try unfold Offset at *); omega)
  · simp only []; have := rawEndRule_gt chars n h4; ((try unfold Offset at *); omega)
  · simp only []
    have hn : n + 1 < chars.size := by
      unfold Pure.opensByteLiteral at h5
      simp only [decide_eq_true_eq] at h5
      rcases h5 with ⟨_, h5⟩ | ⟨_, h5⟩
      · exact lt_of_charAt_eq chars _ "\"" (by decide) h5
      · exact lt_of_charAt_eq chars _ "'" (by decide) h5
    have := closeQuoteFrom_bounds chars (Pure.charAt chars (n + 1)) (n + 2); ((try unfold Offset at *); omega)
  · simp only []; ((try unfold Offset at *); omega)
  · simp only []; have := closeQuoteFrom_bounds chars "\"" (n + 1); ((try unfold Offset at *); omega)
  · simp only []; rcases charLiteralLength_le chars n with h8 | h8 <;> ((try unfold Offset at *); omega)
  · simp only []; omega

/-- Where the lexing rule reads no comment or literal, nothing that opens one starts. -/
theorem startsNothing_of_spanRule (chars : Array String) (n : Nat) (h : n < chars.size)
    (he : (Pure.spanRule chars n).end = n) : Pure.startsNothing chars n = true := by
  unfold Pure.spanRule at he
  simp only [] at he
  unfold Pure.startsNothing Pure.opensComment
  split_ifs at he with h1 h2 h3 h4 h5 h6 h7
  · simp only [] at he
    rw [lineEndFrom_step chars n h (by rw [h1.1]; decide)] at he
    have := lineEndFrom_bounds chars (n + 1) (by omega); ((try unfold Offset at *); omega)
  · simp only [] at he
    have := blockEndFrom_bounds chars (n + 2) 1; ((try unfold Offset at *); omega)
  · simp only [] at he; have := rawEndRule_gt chars n h4; ((try unfold Offset at *); omega)
  · simp only [] at he
    have := closeQuoteFrom_bounds chars (Pure.charAt chars (n + 1)) (n + 2); ((try unfold Offset at *); omega)
  · have hq : Pure.charAt chars n ≠ "'" := by rcases h3.1 with h | h | h <;> rw [h] <;> decide
    have hd : Pure.charAt chars n ≠ "\"" := by rcases h3.1 with h | h | h <;> rw [h] <;> decide
    have hs : Pure.charAt chars n ≠ "/" := by rcases h3.1 with h | h | h <;> rw [h] <;> decide
    simp [hd, hs, charLiteralLength_of_ne chars n hq]
  · simp only [] at he; have := closeQuoteFrom_bounds chars "\"" (n + 1); ((try unfold Offset at *); omega)
  · simp only [] at he
    have hl : Pure.charLiteralLength chars n = 0 := by ((try unfold Offset at *); omega)
    simp [h7, hl]
  · simp only [not_and] at h1 h2
    have hn : ¬(Pure.charAt chars n = "/" ∧ (Pure.charAt chars (n + 1) = "/" ∨ Pure.charAt chars (n + 1) = "*")) := by
      rintro ⟨ha, hb | hb⟩
      · exact h1 ha hb
      · exact h2 ha hb
    simp [h6, charLiteralLength_of_ne chars n h7, hn]

theorem push_getElem! {α : Type} [Inhabited α] (xs : Array α) (x : α) (k : Nat) (hk : k < xs.size + 1) :
    (xs.push x)[k]! = if k < xs.size then xs[k]! else x := by
  rw [getElem!_pos (xs.push x) k (by simp; omega), Array.getElem_push]
  split
  · rename_i h; rw [getElem!_pos xs k h]
  · rfl

/-- A point a pushed span leaves uncovered is one no earlier span covers, and outside the pushed one. -/
theorem uncovered_push (spans : Array RustSpan) (x : RustSpan) (i : Nat)
    (h : ¬∃ k < (spans.push x).size, (spans.push x)[k]!.start ≤ i ∧ i < (spans.push x)[k]!.end) :
    (¬∃ k < spans.size, spans[k]!.start ≤ i ∧ i < spans[k]!.end) ∧ ¬(x.start ≤ i ∧ i < x.end) := by
  constructor
  · rintro ⟨k, hk, hc⟩
    apply h
    refine ⟨k, by simp; omega, ?_⟩
    rw [push_getElem! spans x k (by omega), ite_eq_left hk]; exact hc
  · intro hc
    apply h
    refine ⟨spans.size, by simp, ?_⟩
    rw [push_getElem! spans x spans.size (by omega), ite_eq_right (by omega)]; exact hc

theorem bracketDepth_self (code : String) (f : Nat) : Pure.bracketDepth code f f = 0 := by
  rw [Pure.bracketDepth, ite_eq_left (Nat.le_refl f)]

theorem bracketDepth_succ (code : String) (f t : Nat) (h : f ≤ t) :
    Pure.bracketDepth code f (t + 1) = Pure.bracketDepth code f t +
      (if Pure.opensBracket (JSString.slice code t (t + 1)) then 1 else if Pure.closesBracket (JSString.slice code t (t + 1)) then 0 - 1 else 0) := by
  rw [Pure.bracketDepth, ite_eq_right (by omega)]
  simp only [Nat.add_sub_cancel, Nat.cast_add, Nat.cast_one, Int.add_sub_cancel]

theorem newlinesBeforeText_succ (text : String) (n : Nat) :
    Pure.newlinesBeforeText text (n + 1) = Pure.newlinesBeforeText text n +
      (if n + 1 ≤ text.length ∧ JSString.slice text n (n + 1) = "\n" then 1 else 0) := by
  rw [Pure.newlinesBeforeText, ite_eq_right (by omega)]
  simp only [Nat.add_sub_cancel, Nat.cast_add, Nat.cast_one, Int.add_sub_cancel]

/-- Past the text's end no newline is counted. -/
theorem newlinesBeforeText_beyond (text : String) (m n : Nat) (hm : text.length ≤ m) (h : m ≤ n) :
    Pure.newlinesBeforeText text n = Pure.newlinesBeforeText text m := by
  induction n with
  | zero => have : m = 0 := by omega
            subst this; rfl
  | succ k ih =>
    by_cases hk : m = k + 1
    · subst hk; rfl
    · rw [newlinesBeforeText_succ, ite_eq_right (by omega), ih (by omega)]; rfl

theorem spacesFrom_ge (code : String) (f : Nat) (h : code.length ≤ f) : Pure.spacesFrom code f = f := by
  rw [Pure.spacesFrom, ite_eq_left h]

theorem spacesFrom_space (code : String) (f : Nat) (h : f < code.length) (hs : Pure.isJsSpace (JSString.slice code f (f + 1)) = true) :
    Pure.spacesFrom code f = Pure.spacesFrom code (f + 1) := by
  rw [Pure.spacesFrom, ite_eq_right (by omega), ite_eq_left (by simpa using hs)]

theorem spacesFrom_stop (code : String) (f : Nat) (h : f < code.length) (hs : ¬Pure.isJsSpace (JSString.slice code f (f + 1)) = true) :
    Pure.spacesFrom code f = f := by
  rw [Pure.spacesFrom, ite_eq_right (by omega), ite_eq_right (by simpa using hs)]

theorem closeRule_ge (code : String) (o a : Nat) (h : code.length ≤ a) : Pure.closeRule code o a = code.length := by
  rw [Pure.closeRule, ite_eq_left h]

theorem closeRule_hit (code : String) (o a : Nat) (h : a < code.length)
    (hc : Pure.closesBracket (JSString.slice code a (a + 1)) = true ∧ Pure.bracketDepth code o (a + 1) = 0) :
    Pure.closeRule code o a = a + 1 := by
  rw [Pure.closeRule, ite_eq_right (by omega), ite_eq_left (by simpa using hc)]

theorem closeRule_step (code : String) (o a : Nat) (h : a < code.length)
    (hc : ¬(Pure.closesBracket (JSString.slice code a (a + 1)) = true ∧ Pure.bracketDepth code o (a + 1) = 0)) :
    Pure.closeRule code o a = Pure.closeRule code o (a + 1) := by
  rw [Pure.closeRule, ite_eq_right (by omega), ite_eq_right (by simpa using hc)]

theorem closeRule_bounds (code : String) (o a : Nat) :
    min (a + 1) code.length ≤ Pure.closeRule code o a ∧ Pure.closeRule code o a ≤ code.length := by
  by_cases h : code.length ≤ a
  · rw [closeRule_ge code o a h]; ((try unfold Offset at *); omega)
  · by_cases hc : Pure.closesBracket (JSString.slice code a (a + 1)) = true ∧ Pure.bracketDepth code o (a + 1) = 0
    · rw [closeRule_hit code o a (by omega) hc]; ((try unfold Offset at *); omega)
    · rw [closeRule_step code o a (by omega) hc]
      have := closeRule_bounds code o (a + 1)
      ((try unfold Offset at *); omega)
termination_by code.length - a

theorem exists_push_old {α : Type} [Inhabited α] (xs : Array α) (x : α) (P : α → Prop) (h : ∃ k < xs.size, P xs[k]!) :
    ∃ k < (xs.push x).size, P (xs.push x)[k]! := by
  obtain ⟨k, hk, hp⟩ := h
  refine ⟨k, by simp; omega, ?_⟩
  rw [push_getElem! xs x k (by omega), ite_eq_left hk]; exact hp

theorem exists_push_new {α : Type} [Inhabited α] (xs : Array α) (x : α) (P : α → Prop) (h : P x) :
    ∃ k < (xs.push x).size, P (xs.push x)[k]! := by
  refine ⟨xs.size, by simp, ?_⟩
  rw [push_getElem! xs x xs.size (by omega), ite_eq_right (by omega)]; exact h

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

/-- A one-character slice that isn't empty is inside the text. -/
theorem lt_of_slice_eq (s : String) (a : Nat) (t : String) (ht : t ≠ "") (h : JSString.slice s a (a + 1) = t) :
    a < s.length := by
  by_contra hn
  apply ht
  rw [← h]
  apply String.ext
  rw [slice_toList _ _ _ (by omega) (by omega), List.drop_eq_nil_of_le (by rw [String.length_toList]; omega)]
  simp

theorem verusOpenRule_lt (code : String) (i : Nat) (h : 0 < Pure.verusOpenRule code i) :
    Pure.verusOpenRule code i < code.length := by
  unfold Pure.verusOpenRule at h ⊢
  simp only [] at h ⊢
  split_ifs at h ⊢ with h1 h2 h3 h4
  all_goals first | ((try unfold Offset at *); omega) | exact lt_of_slice_eq code _ "{" (by decide) h4

theorem exists_lt_succ (P : Nat → Prop) (k : Nat) : (∃ j < k + 1, P j) ↔ (∃ j < k, P j) ∨ P k := by
  constructor
  · rintro ⟨j, hj, hp⟩
    by_cases h : j < k
    · exact Or.inl ⟨j, h, hp⟩
    · have : j = k := by omega
      subst this; exact Or.inr hp
  · rintro (⟨j, hj, hp⟩ | hp)
    · exact ⟨j, by omega, hp⟩
    · exact ⟨k, by omega, hp⟩


/-- The code point at `p` of `s` as a one-character slice. -/
theorem slice_one_toList (s : String) (p : Nat) :
    (JSString.slice s p (p + 1)).toList = (s.toList.drop p).take 1 := by
  rw [slice_toList _ _ _ (by omega) (by omega)]; congr 1; omega

/-- The five characters of a `verus` slice, one at a time. -/
theorem verus_char (s : String) (i k : Nat) (h : JSString.slice s i (i + 5) = "verus") (hk : k < 5) :
    (JSString.slice s (i + k : Nat) ((i + k : Nat) + 1)).toList = ("verus".toList.drop k).take 1 := by
  have h1 := congrArg String.toList h
  rw [slice_toList _ _ _ (by omega) (by omega)] at h1
  simp only [Int.toNat_natCast] at h1
  rw [show ((i : Int) + 5).toNat - i = 5 by omega] at h1
  rw [slice_one_toList, ← List.drop_drop, ← h1, List.drop_take, List.take_take]
  congr 1; omega

theorem verus_v (s : String) (i : Nat) (h : JSString.slice s i (i + 5) = "verus") :
    JSString.slice s i (i + 1) = "v" := by
  have := verus_char s i 0 h (by omega)
  simp only [Nat.add_zero] at this
  apply String.ext
  rw [this]; decide

/-- A verus! macro's name is followed, up to its brace, by nothing that starts another. -/
theorem verus_not_v (s : String) (i k : Nat) (h : JSString.slice s i (i + 5) = "verus") (hk0 : 0 < k) (hk : k < 5) :
    JSString.slice s (i + k : Nat) ((i + k : Nat) + 1) ≠ "v" := by
  intro hv
  have := verus_char s i k h hk
  rw [hv] at this
  obtain rfl | rfl | rfl | rfl : k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 := by omega
  all_goals (revert this; decide)

theorem spacesFrom_ge_self (code : String) (f : Nat) : f ≤ Pure.spacesFrom code f := by
  by_cases h : code.length ≤ f
  · rw [spacesFrom_ge code f h]
  · by_cases hs : Pure.isJsSpace (JSString.slice code f (f + 1)) = true
    · rw [spacesFrom_space code f (by omega) hs]
      have := spacesFrom_ge_self code (f + 1); omega
    · rw [spacesFrom_stop code f (by omega) hs]
termination_by code.length - f

theorem spacesFrom_spaces (code : String) (f p : Nat) (hp : f ≤ p) (ht : p < Pure.spacesFrom code f) :
    Pure.isJsSpace (JSString.slice code p (p + 1)) = true := by
  by_cases h : code.length ≤ f
  · rw [spacesFrom_ge code f h] at ht; omega
  · by_cases hs : Pure.isJsSpace (JSString.slice code f (f + 1)) = true
    · rw [spacesFrom_space code f (by omega) hs] at ht
      by_cases hpf : p = f
      · subst hpf; exact hs
      · exact spacesFrom_spaces code (f + 1) p (by omega) ht
    · rw [spacesFrom_stop code f (by omega) hs] at ht; omega
termination_by code.length - f

theorem space_ne_v (c : String) (h : Pure.isJsSpace c = true) : c ≠ "v" := by
  rintro rfl; revert h; decide

theorem verusOpenRule_cases (code : String) (i : Nat) (h : 0 < Pure.verusOpenRule code i) :
    JSString.slice code i (i + 5) = "verus" ∧
      JSString.slice code (Pure.spacesFrom code (i + 5)) (Pure.spacesFrom code (i + 5) + 1) = "!" ∧
      JSString.slice code (Pure.spacesFrom code (Pure.spacesFrom code (i + 5) + 1))
        (Pure.spacesFrom code (Pure.spacesFrom code (i + 5) + 1) + 1) = "{" ∧
      Pure.verusOpenRule code i = Pure.spacesFrom code (Pure.spacesFrom code (i + 5) + 1) := by
  unfold Pure.verusOpenRule at h ⊢
  simp only [] at h ⊢
  split_ifs at h ⊢ with h1 h2 h3 h4
  all_goals first | ((try unfold Offset at *); omega) | exact ⟨by simpa using h2, by simpa using h3, h4, rfl⟩

/-- Between the start of a verus! macro's name and its brace, no other verus! macro starts. -/
theorem verusOpenRule_between (code : String) (i n : Nat) (h : 0 < Pure.verusOpenRule code i) (hn : i < n)
    (hb : n ≤ Pure.verusOpenRule code i) : Pure.verusOpenRule code n = 0 := by
  obtain ⟨hv, hbang, hbrace, he⟩ := verusOpenRule_cases code i h
  by_contra hne
  have hnv := verus_v code n (verusOpenRule_cases code n (by ((try unfold Offset at *); omega))).1
  have g1 := spacesFrom_ge_self code (i + 5)
  have g2 := spacesFrom_ge_self code (Pure.spacesFrom code (i + 5) + 1)
  rw [he] at hb
  by_cases c1 : n < i + 5
  · have := verus_not_v code i (n - i) hv (by ((try unfold Offset at *); omega)) (by ((try unfold Offset at *); omega))
    rw [show i + (n - i) = n by ((try unfold Offset at *); omega)] at this
    exact this hnv
  · by_cases c2 : n < Pure.spacesFrom code (i + 5)
    · exact space_ne_v _ (spacesFrom_spaces code (i + 5) n (by ((try unfold Offset at *); omega)) c2) hnv
    · by_cases c3 : n = Pure.spacesFrom code (i + 5)
      · subst c3; rw [hbang] at hnv; exact absurd hnv (by decide)
      · by_cases c4 : n < Pure.spacesFrom code (Pure.spacesFrom code (i + 5) + 1)
        · exact space_ne_v _ (spacesFrom_spaces code _ n (by ((try unfold Offset at *); omega)) c4) hnv
        · have c5 : n = Pure.spacesFrom code (Pure.spacesFrom code (i + 5) + 1) := by ((try unfold Offset at *); omega)
          subst c5; rw [hbrace] at hnv; exact absurd hnv (by decide)

theorem verusOpenRule_gt (code : String) (i : Nat) (h : 0 < Pure.verusOpenRule code i) : i < Pure.verusOpenRule code i := by
  obtain ⟨_, _, _, he⟩ := verusOpenRule_cases code i h
  have g1 := spacesFrom_ge_self code (i + 5)
  have g2 := spacesFrom_ge_self code (Pure.spacesFrom code (i + 5) + 1)
  ((try unfold Offset at *); omega)

/-- A verus! macro that starts later has its brace later. -/
theorem verusOpenRule_mono (code : String) (i n : Nat) (hn : i < n) (hi : 0 < Pure.verusOpenRule code i)
    (hpos : 0 < Pure.verusOpenRule code n) : Pure.verusOpenRule code i < Pure.verusOpenRule code n := by
  by_cases hb : n ≤ Pure.verusOpenRule code i
  · have := verusOpenRule_between code i n hi hn hb; ((try unfold Offset at *); omega)
  · have := verusOpenRule_gt code n hpos; ((try unfold Offset at *); omega)

theorem rawStringEnd_hashes (chars : Array String) (p hashes s : Nat) (hp : p = s + hashes)
    (h3 : Pure.hashesFrom chars s = hashes + Pure.hashesFrom chars p)
    (hd : ¬(decide (p < chars.size) && decide (chars[p]! = "#")) = true) : Pure.hashesFrom chars s = hashes := by
  simp only [Bool.and_eq_true, decide_eq_true_eq, not_and] at hd
  have hz : Pure.hashesFrom chars p = 0 := by
    apply hashesFrom_stop
    by_cases hp' : p < chars.size
    · right; rw [charAt_of_lt chars _ hp']; exact hd hp'
    · left; ((try unfold Offset at *); omega)
  rw [h3, hz]; rfl

theorem rbc_cond (c : String) (n : Nat) (w : Bool) :
    ((decide (c = "r") || decide (c = "b") || decide (c = "c")) && !(decide (0 < n) && w)) = true ↔
      ((c = "r" ∨ c = "b" ∨ c = "c") ∧ ¬(n > 0 ∧ w = true)) := by
  cases w <;> simp [or_assoc]

theorem and_cond (p q : Prop) [Decidable p] [Decidable q] : (decide p && decide q) = true ↔ p ∧ q := by simp

theorem opens_not_closes (c : String) (h : Pure.opensBracket c = true) : ¬Pure.closesBracket c = true := by
  unfold Pure.opensBracket at h; unfold Pure.closesBracket
  simp only [decide_eq_true_eq] at h ⊢
  rcases h with rfl | rfl | rfl <;> decide

end RustTextRules
