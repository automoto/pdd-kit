import «plan-test-rules.types»
import LemmaScript.JSString

/-! Facts the proofs of the plan test rules need: what `Array.any` finds, what `slice` and `indexOf` read of a text as
its characters, that the part of a name after its last dot is the one the name rule describes, and how the upward
reading of comment lines unfolds one line at a time. -/

namespace PlanTestRules

theorem any_iff {α : Type} [Inhabited α] (a : Array α) (p : α → Bool) :
    a.any p = true ↔ ∃ i : Nat, i < a.size ∧ p a[i]! = true := by
  rw [Array.any_eq_true]
  constructor
  · rintro ⟨i, hi, h⟩
    exact ⟨i, hi, by rw [getElem!_pos a i hi]; exact h⟩
  · rintro ⟨i, hi, h⟩
    exact ⟨i, hi, by rw [getElem!_pos a i hi] at h; exact h⟩

theorem slice_toList (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  have ha0 : ¬ (a < 0) := by omega
  have hb0 : ¬ (b < 0) := by omega
  simp only [JSString.slice, ha0, hb0, ↓reduceIte, String.toList_ofList]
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

theorem go_neg_iff (l : List Char) (idx : Nat) :
    JSString.indexOf.go l ['.'] idx < 0 ↔ '.' ∉ l := by
  induction l generalizing idx with
  | nil => simp [JSString.indexOf.go]
  | cons c cs ih =>
    simp only [JSString.indexOf.go]
    by_cases hc : c = '.'
    · subst hc
      simp [List.isPrefixOf]
    · have hp : (['.'].isPrefixOf (c :: cs)) = false := by
        simp [List.isPrefixOf]
        exact fun h => hc h.symm
      rw [hp]
      simp only [Bool.false_eq_true, ↓reduceIte]
      rw [ih]
      constructor
      · intro h hm
        rcases List.mem_cons.mp hm with h' | h'
        · exact hc h'.symm
        · exact h h'
      · intro h hm
        exact h (List.mem_cons_of_mem _ hm)

theorem indexOf_dot_neg_iff (s : String) : JSString.indexOf s "." < 0 ↔ '.' ∉ s.toList := by
  have hd : ".".toList = ['.'] := by decide
  unfold JSString.indexOf
  rw [hd]
  exact go_neg_iff _ _

theorem slice_one_toList (s : String) (k : Nat) (hk : k < s.toList.length) :
    (JSString.slice s (↑k) (↑k + 1)).toList = [s.toList[k]] := by
  rw [slice_toList _ _ _ (by omega) (by omega)]
  have : ((↑k : Int) + 1).toNat - (↑k : Int).toNat = 1 := by omega
  rw [this]
  simp only [Int.toNat_natCast]
  rw [List.drop_eq_getElem_cons hk]
  rfl

theorem slice_tail_toList (s : String) (start : Nat) :
    (JSString.slice s ↑start ↑s.length).toList = s.toList.drop start := by
  rw [slice_toList _ _ _ (by omega) (by omega)]
  simp only [Int.toNat_natCast]
  apply List.take_of_length_le
  rw [List.length_drop, String.length_toList]

theorem lastPart_ok (name : String) (start : Nat) (h1 : start ≤ name.length)
    (h2 : ∀ k : Nat, start ≤ k → k < name.length → ¬JSString.slice name (↑k) (↑k + 1) = ".")
    (h3 : 0 < start → JSString.slice name (↑start - 1) ↑start = ".") :
    Pure.isLastPart name (JSString.slice name ↑start ↑name.length) = true := by
  have hL : name.toList.length = name.length := String.length_toList
  have hl := slice_tail_toList name start
  have hnodot : '.' ∉ (JSString.slice name ↑start ↑name.length).toList := by
    rw [hl]
    intro hm
    obtain ⟨i, hi, hx⟩ := List.mem_iff_getElem.mp hm
    have hk : start + i < name.toList.length := by rw [List.length_drop] at hi; omega
    apply h2 (start + i) (by omega) (by omega)
    apply string_eq_of_toList
    rw [slice_one_toList name (start + i) hk]
    simp only [List.getElem_drop] at hx
    rw [hx]; decide
  have hlen : (JSString.slice name ↑start ↑name.length).length = name.length - start := by
    rw [← String.length_toList, hl, List.length_drop, hL]
  simp only [Pure.isLastPart, decide_eq_true_eq, Bool.decide_and, Bool.decide_or, Bool.and_eq_true, Bool.or_eq_true]
  refine ⟨(indexOf_dot_neg_iff _).mpr hnodot, ?_⟩
  by_cases hs : start = 0
  · left
    subst hs
    apply string_eq_of_toList
    rw [hl]; simp
  · right
    refine ⟨by rw [hlen]; omega, ?_⟩
    have hd := h3 (by omega)
    rw [hlen]
    have he : ((name.length : Int) - (((name.length - start : Nat) : Int) + 1)) = ((start - 1 : Nat) : Int) := by omega
    rw [he]
    apply string_eq_of_toList
    rw [slice_tail_toList name (start - 1)]
    have hd' : JSString.slice name ↑(start - 1) (↑(start - 1) + 1) = "." := by
      have e1 : ((start - 1 : Nat) : Int) = (start : Int) - 1 := by omega
      rw [e1, show (start : Int) - 1 + 1 = start by omega]; exact hd
    have hc := congrArg String.toList hd'
    have hk : start - 1 < name.toList.length := by omega
    rw [slice_one_toList name (start - 1) hk] at hc
    rw [List.drop_eq_getElem_cons hk]
    simp only [String.toList_append]
    rw [hl]
    have e2 : start - 1 + 1 = start := by omega
    rw [e2]
    have hc2 : name.toList[start - 1] = '.' := by
      simpa using hc
    rw [hc2]
    rfl

theorem exists_lt_succ (P : Nat → Prop) (k : Nat) : (∃ j < k + 1, P j) ↔ (∃ j < k, P j) ∨ P k := by
  constructor
  · rintro ⟨j, hj, hp⟩
    by_cases h : j = k
    · subst h; exact Or.inr hp
    · exact Or.inl ⟨j, by omega, hp⟩
  · rintro (⟨j, hj, hp⟩ | hp)
    · exact ⟨j, by omega, hp⟩
    · exact ⟨k, by omega, hp⟩

theorem holdsOne_iff (t : String) (m : Array String) :
    Pure.holdsOne t m = true ↔ ∃ i < m.size, 0 ≤ JSString.indexOf t m[i]! := by
  unfold Pure.holdsOne
  rw [any_iff]
  simp only [decide_eq_true_eq, ge_iff_le]

theorem startsWithOne_iff (t : String) (m : Array String) :
    Pure.startsWithOne t m = true ↔ ∃ i < m.size, JSString.slice t 0 ↑m[i]!.length = m[i]! := by
  unfold Pure.startsWithOne
  rw [any_iff]
  simp only [decide_eq_true_eq]

theorem endsWithOne_iff (t : String) (m : Array String) :
    Pure.endsWithOne t m = true ↔
      ∃ i < m.size, m[i]!.length ≤ t.length ∧ JSString.slice t (↑t.length - ↑m[i]!.length) ↑t.length = m[i]! := by
  unfold Pure.endsWithOne
  rw [any_iff]
  simp only [decide_eq_true_eq, Bool.decide_and, Bool.and_eq_true]

/-- The reading past the lines it may read, before the first or after the last, is empty. -/
theorem commentsAbove_out (t : Array String) (count : Nat) (b : Bool) (s : CommentSyntax)
    (h : count = 0 ∨ t.size < count) : Pure.commentsAbove t count b s = "" := by
  rw [Pure.commentsAbove]
  simp [h]

/-- Inside a block comment, or on a line that closes one, the line is read and the reading goes on above it. -/
theorem commentsAbove_block (t : Array String) (count : Nat) (b : Bool) (s : CommentSyntax)
    (h0 : 0 < count) (h1 : count ≤ t.size) (h : b = true ∨ Pure.endsWithOne t[count - 1]! s.closes = true) :
    Pure.commentsAbove t count b s =
      t[count - 1]! ++ Pure.commentsAbove t (count - 1) (!Pure.startsWithOne t[count - 1]! s.opens) s := by
  rw [Pure.commentsAbove]
  simp [h]
  intro h'
  omega

/-- Otherwise a line comment or an attribute is read, and the reading goes on above it outside any block. -/
theorem commentsAbove_line (t : Array String) (count : Nat) (b : Bool) (s : CommentSyntax)
    (h0 : 0 < count) (h1 : count ≤ t.size) (hb : ¬b = true) (hc : ¬Pure.endsWithOne t[count - 1]! s.closes = true)
    (hl : Pure.startsWithOne t[count - 1]! s.lineStarts = true) :
    Pure.commentsAbove t count b s = t[count - 1]! ++ Pure.commentsAbove t (count - 1) false s := by
  rw [Pure.commentsAbove]
  simp [hb, hc, hl]
  intro h'
  omega

/-- And any other line ends the reading. -/
theorem commentsAbove_stop (t : Array String) (count : Nat) (b : Bool) (s : CommentSyntax) (hb : ¬b = true) (hc : ¬Pure.endsWithOne t[count - 1]! s.closes = true)
    (hl : ¬Pure.startsWithOne t[count - 1]! s.lineStarts = true) : Pure.commentsAbove t count b s = "" := by
  rw [Pure.commentsAbove]
  simp [hb, hc, hl]

/-- A value with the three lists `commentSyntax` gives is that value. -/
theorem syntax_eq (s : CommentSyntax) (h1 : s.opens = #["/*", "(*"]) (h2 : s.closes = #["*/", "*)"])
    (h3 : s.lineStarts = #["//", "#[", "#![", "[", "\\*"]) : s = Pure.commentSyntax := by
  cases s
  simp_all [Pure.commentSyntax]

end PlanTestRules
