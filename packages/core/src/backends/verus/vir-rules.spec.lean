import «vir-rules.types»
import LemmaScript.JSString

namespace VirRules

/-- A slice from a place that isn't negative to another, as the characters from its start, as many as its end less its start. -/
theorem slice_toList (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  simp only [JSString.slice, show ¬ a < 0 by omega, show ¬ b < 0 by omega, ite_false]
  simp only [String.toList_ofList]
  have hL : s.toList.length = s.length := String.length_toList
  rcases Nat.lt_or_ge s.length a.toNat with h1 | h1
  · rw [show (min (s.length : Int) a).toNat = s.length by omega]
    rw [List.drop_eq_nil_of_le (by omega), List.drop_eq_nil_of_le (by omega)]
    simp
  · rw [show (min (s.length : Int) a).toNat = a.toNat by omega]
    rcases Nat.lt_or_ge s.length b.toNat with h2 | h2
    · rw [show (min (s.length : Int) b).toNat = s.length by omega]
      rw [List.take_of_length_le (by simp; omega), List.take_of_length_le (by simp; omega)]
    · rw [show (min (s.length : Int) b).toNat = b.toNat by omega]

/-- `indexOf` of a text that isn't empty is where its search from the start finds it. -/
theorem indexOf_go (s sub : String) (h : sub.toList ≠ []) :
    JSString.indexOf s sub = JSString.indexOf.go s.toList sub.toList 0 := by
  unfold JSString.indexOf
  cases hs : sub.toList with
  | nil => exact absurd hs h
  | cons c cs => rfl

theorem string_eq_of_toList (a b : String) (h : a.toList = b.toList) : a = b := by
  simpa using congrArg String.ofList h

/-- A one-character slice that isn't empty starts inside the text. -/
theorem lt_of_slice_one (s t : String) (i : Nat) (h : JSString.slice s i (i + 1) = t) (ht : t ≠ "") : i < s.length := by
  by_contra hn
  apply ht
  rw [← h]
  apply string_eq_of_toList
  rw [slice_toList] <;> try omega
  simp only [Int.toNat_natCast]
  have : (s.toList.drop i) = [] := by
    rw [List.drop_eq_nil_iff, String.length_toList]; omega
  simp [this]

/-- The text from its start up to `i`, then its character at `i`, is the text up to `i + 1`. -/
theorem slice_append_one (s : String) (i : Nat) :
    JSString.slice s 0 i ++ JSString.slice s i (i + 1) = JSString.slice s 0 (i + 1) := by
  apply string_eq_of_toList
  rw [String.toList_append, slice_toList, slice_toList, slice_toList] <;> try omega
  simp only [Int.toNat_natCast, Int.toNat_zero, List.drop_zero, Nat.sub_zero]
  rw [show ((i : Int) + 1).toNat = i + 1 by omega, show i + 1 - i = 1 by omega, List.take_add]

/-- A one-character slice that isn't empty, at an integer place, starts inside the text. -/
theorem lt_of_slice_one_int (s t : String) (i : Int) (h0 : 0 ≤ i) (h : JSString.slice s i (i + 1) = t) (ht : t ≠ "") :
    i < s.length := by
  have := lt_of_slice_one s t i.toNat (by rw [show ((i.toNat : Nat) : Int) = i by omega]; exact h) ht
  omega

/-- A character that isn't empty one place after `i` puts `i + 2` within the text. -/
theorem add_two_le (s t : String) (i : Nat) (h : JSString.slice s ((i : Int) + 1) ((i : Int) + 2) = t) (ht : t ≠ "") :
    i + 2 ≤ s.length := by
  have := lt_of_slice_one_int s t ((i : Int) + 1) (by omega) (by rw [show (i : Int) + 1 + 1 = i + 2 by omega]; exact h) ht
  omega

/-- A character that isn't empty two places after `i` puts `i + 3` within the text. -/
theorem add_three_le (s t : String) (i : Nat) (h : JSString.slice s ((i : Int) + 2) ((i : Int) + 3) = t) (ht : t ≠ "") :
    i + 3 ≤ s.length := by
  have := lt_of_slice_one_int s t ((i : Int) + 2) (by omega) (by rw [show (i : Int) + 2 + 1 = i + 3 by omega]; exact h) ht
  omega

/-- A slice that starts where it ends is empty. -/
theorem slice_self (s : String) (a : Int) : JSString.slice s a a = "" := by
  simp [JSString.slice]

/-- The text from its start to its end is the text. -/
theorem slice_whole (s : String) : JSString.slice s 0 s.length = s := by
  apply string_eq_of_toList
  rw [slice_toList] <;> try omega
  simp only [Int.toNat_zero, List.drop_zero, Int.toNat_natCast, Nat.sub_zero]
  exact List.take_of_length_le (by rw [String.length_toList])

/-- What `indexOf` doesn't find, from a place on, is nowhere from there. -/
theorem go_none (cs sub : List Char) (idx : Nat) (h : JSString.indexOf.go cs sub idx < 0) :
    ∀ j, j < cs.length → ¬ sub.isPrefixOf (cs.drop j) = true := by
  induction cs generalizing idx with
  | nil => intro j hj; simp at hj
  | cons c cs ih =>
    intro j hj
    simp only [JSString.indexOf.go] at h
    split at h
    · omega
    · rcases j with _ | j
      · intro hp; apply ‹¬sub.isPrefixOf (c :: cs) = true›; simpa using hp
      · exact ih (idx + 1) h j (by simp at hj; omega)

/-- A text `indexOf` finds no backslash in holds none. -/
theorem no_backslash (s : String) (h : JSString.indexOf s "\\" < 0) (i : Nat) (hi : i < s.length) :
    JSString.slice s i (i + 1) ≠ "\\" := by
  intro he
  rw [indexOf_go s "\\" (by decide)] at h
  have h1 := go_none s.toList "\\".toList 0 h i (by rw [String.length_toList]; exact hi)
  apply h1
  have ht := congrArg String.toList he
  rw [slice_toList] at ht <;> try omega
  simp only [Int.toNat_natCast] at ht
  rw [show ((i : Int) + 1).toNat - i = 1 by omega] at ht
  rcases hd : s.toList.drop i with _ | ⟨c, cs⟩
  · rw [hd] at ht; simp at ht
  · rw [hd] at ht
    simp at ht
    subst ht
    rfl

end VirRules

namespace VirRules

/-- Two slices that meet are the slice from the first's start to the second's end. -/
theorem slice_concat (s : String) (a b c : Nat) (hab : a ≤ b) (hbc : b ≤ c) :
    JSString.slice s a b ++ JSString.slice s b c = JSString.slice s a c := by
  apply string_eq_of_toList
  rw [String.toList_append, slice_toList, slice_toList, slice_toList] <;> try omega
  simp only [Int.toNat_natCast]
  rw [show c - a = (b - a) + (c - b) by omega, List.take_add, List.drop_drop, show a + (b - a) = b by omega]

/-- A text is its slice up to `a` and its slice from `a`. -/
theorem slice_split (s : String) (a : Nat) (h : a ≤ s.length) :
    JSString.slice s 0 a ++ JSString.slice s a s.length = s := by
  have := slice_concat s 0 a s.length (by omega) h
  rw [Nat.cast_zero] at this
  rw [this, slice_whole]

/-- A slice within the text that starts before it ends holds a character. -/
theorem slice_ne_empty (s : String) (a b : Nat) (hab : a < b) (hb : b ≤ s.length) : JSString.slice s a b ≠ "" := by
  intro h
  have := congrArg String.length h
  rw [← String.length_toList, slice_toList] at this <;> try omega
  simp only [Int.toNat_natCast, List.length_take, List.length_drop, String.length_toList, String.length_empty] at this
  omega

/-- The marks `markOf` gives. -/
theorem markOf_cases (s : String) :
    Pure.markOf s = "" ∨ Pure.markOf s = "t%" ∨ Pure.markOf s = "tdis%" ∨ Pure.markOf s = "vdis%" ∨
      Pure.markOf s = "ctor%" ∨ Pure.markOf s = "impl&%" ∨ Pure.markOf s = "foreign_mod%" ∨ Pure.markOf s = "opaque%" ∨
      Pure.markOf s = "closure%" ∨ Pure.markOf s = "anon_const%" := by
  unfold Pure.markOf
  split_ifs <;> simp

/-- A mark `markOf` gives is how the text starts. -/
theorem markOf_prefix (s : String) (h : Pure.markOf s ≠ "") :
    JSString.slice s 0 (Pure.markOf s).length = Pure.markOf s := by
  unfold Pure.markOf at *
  split_ifs at * with h1 h2 h3 h4 h5 h6 h7 h8 h9 <;> simp_all [Pure.startsWithText]

/-- The empty text has no mark. -/
theorem markOf_empty : Pure.markOf "" = "" := by
  unfold Pure.markOf Pure.startsWithText
  simp [JSString.slice]

/-- A segment marked t% is t% and the rest of it. -/
theorem t_mark_split (s : String) (h : Pure.markOf s = "t%") (hl : 2 < s.length) :
    s = "t%" ++ JSString.slice s 2 s.length := by
  have hp := markOf_prefix s (by rw [h]; decide)
  rw [h, show ("t%" : String).length = 2 by decide] at hp
  have := slice_split s 2 (by omega)
  rw [hp] at this
  exact this.symm

/-- A segment with a five-character mark, digits up to `e`, and a % at `e` is that mark, those digits, % and the rest. -/
theorem dis_mark_split (s : String) (e : Nat) (h5 : JSString.slice s 0 5 = Pure.markOf s) (he : 5 < e)
    (hpct : JSString.slice s e (e + 1) = "%") (hl : e + 1 < s.length) :
    s = Pure.markOf s ++ JSString.slice s 5 e ++ "%" ++ JSString.slice s (e + 1) s.length := by
  have c1 := slice_concat s 0 5 e (by omega) (by omega)
  have c2 := slice_concat s 0 e (e + 1) (by omega) (by omega)
  have c3 := slice_concat s 0 (e + 1) s.length (by omega) (by omega)
  push_cast at c1 c2 c3
  rw [← h5, ← hpct, c1, c2, c3, slice_whole]

/-- The run of digits from `f` ends at `f` or after it, and, from inside the text, inside it. -/
theorem digitRunEnd_bounds (s : String) (n : Nat) : ∀ f, s.length - f = n →
    (f : Int) ≤ Pure.digitRunEnd s f ∧ (f ≤ s.length → Pure.digitRunEnd s f ≤ s.length) := by
  induction n with
  | zero =>
    intro f hf
    unfold Pure.digitRunEnd
    simp only [show f ≥ s.length by omega, true_or, ite_true]
    omega
  | succ n ih =>
    intro f hf
    unfold Pure.digitRunEnd
    split_ifs
    · omega
    · have := ih (f + 1) (by omega)
      push_cast at this
      omega

theorem digitRunEnd_ge (s : String) (f : Nat) : (f : Int) ≤ Pure.digitRunEnd s f :=
  (digitRunEnd_bounds s _ f rfl).1

theorem digitRunEnd_le (s : String) (f : Nat) (h : f ≤ s.length) : Pure.digitRunEnd s f ≤ s.length :=
  (digitRunEnd_bounds s _ f rfl).2 h

/-- A text with a mark isn't empty. -/
theorem ne_empty_of_mark (s : String) (h : Pure.markOf s ≠ "") : s ≠ "" := fun e => h (e ▸ markOf_empty)

/-- Where `indexOf` finds `sub`, from a place on, `sub` starts. -/
theorem go_found (cs sub : List Char) (idx : Nat) (h : 0 ≤ JSString.indexOf.go cs sub idx) :
    ∃ j, JSString.indexOf.go cs sub idx = ((idx + j : Nat) : Int) ∧ sub.isPrefixOf (cs.drop j) = true := by
  induction cs generalizing idx with
  | nil => simp [JSString.indexOf.go] at h
  | cons c cs ih =>
    simp only [JSString.indexOf.go] at h ⊢
    split
    · exact ⟨0, by simp, by rwa [List.drop_zero]⟩
    · rename_i hn
      simp only [hn] at h
      obtain ⟨j, hj, hp⟩ := ih (idx + 1) h
      exact ⟨j + 1, by rw [hj]; push_cast; omega, by simpa using hp⟩

/-- Where `indexOf` finds `::`, the text holds `::`. -/
theorem slice_at_indexOf (s : String) (h : 0 ≤ JSString.indexOf s "::") :
    JSString.slice s (JSString.indexOf s "::") (JSString.indexOf s "::" + 2) = "::" ∧
      JSString.indexOf s "::" + 2 ≤ s.length := by
  rw [indexOf_go s "::" (by decide)] at h ⊢
  obtain ⟨j, hj, hp⟩ := go_found s.toList "::".toList 0 h
  have hj' : JSString.indexOf.go s.toList "::".toList 0 = (j : Int) := by rw [hj]; simp
  rw [hj']
  have hc : "::".toList = [':', ':'] := rfl
  rw [hc, List.isPrefixOf_iff_prefix] at hp
  obtain ⟨t, ht⟩ := hp
  constructor
  · apply string_eq_of_toList
    rw [slice_toList] <;> try omega
    simp only [Int.toNat_natCast, show ((j : Int) + 2).toNat - j = 2 by omega]
    rw [← ht, hc]
    simp
  · have := congrArg List.length ht
    simp only [List.length_append, List.length_cons, List.length_nil, List.length_drop, String.length_toList] at this
    omega

/-- Where `indexOf` finds one character, the text holds it there. -/
theorem slice_at_indexOf_one (s c : String) (hc : c.length = 1) (h : 0 ≤ JSString.indexOf s c) :
    JSString.slice s (JSString.indexOf s c) (JSString.indexOf s c + 1) = c := by
  obtain ⟨ch, hch⟩ : ∃ ch, c.toList = [ch] := by
    match hl : c.toList with
    | [ch] => exact ⟨ch, rfl⟩
    | [] => have := congrArg List.length hl; simp [String.length_toList, hc] at this
    | _ :: _ :: _ => have := congrArg List.length hl; simp [String.length_toList, hc] at this
  have hne : c.toList ≠ [] := by rw [hch]; simp
  rw [indexOf_go s c hne] at h ⊢
  obtain ⟨j, hj, hp⟩ := go_found s.toList c.toList 0 h
  have hj' : JSString.indexOf.go s.toList c.toList 0 = (j : Int) := by rw [hj]; simp
  rw [hj']
  rw [hch, List.isPrefixOf_iff_prefix] at hp
  obtain ⟨t, ht⟩ := hp
  apply string_eq_of_toList
  rw [slice_toList] <;> try omega
  simp only [Int.toNat_natCast, show ((j : Int) + 1).toNat - j = 1 by omega]
  rw [← ht, hch]
  simp

/-- Joining fewer segments than an array holds doesn't reach one pushed after them. -/
theorem joinSegments_push (a : Array String) (x : String) (k : Nat) (hk : k ≤ a.size) :
    Pure.joinSegments (a.push x) k = Pure.joinSegments a k := by
  induction k with
  | zero => unfold Pure.joinSegments; simp
  | succ k ih =>
    conv_lhs => unfold Pure.joinSegments
    conv_rhs => unfold Pure.joinSegments
    simp only [Nat.add_sub_cancel, Array.size_push]
    rw [ih (by omega)]
    have hx : (a.push x)[k]! = a[k]! := by
      rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k (by omega), Array.getElem_push_lt]
    have h0 : (a.push x)[0]! = a[0]! := by
      rw [getElem!_pos (a.push x) 0 (by simp), getElem!_pos a 0 (by omega), Array.getElem_push_lt]
    rw [hx, h0]
    simp [show ¬ (k + 1 > a.size) by omega, show ¬ (k + 1 > a.size + 1) by omega]

/-- Joining every segment of an array with one pushed after them. -/
theorem joinSegments_push_last (a : Array String) (x : String) :
    Pure.joinSegments (a.push x) (a.size + 1) = (if a.size = 0 then x else Pure.joinSegments a a.size ++ "::" ++ x) := by
  conv_lhs => unfold Pure.joinSegments
  simp only [Nat.add_sub_cancel, Array.size_push]
  rw [joinSegments_push a x a.size (by omega)]
  have hx : (a.push x)[a.size]! = x := by
    rw [getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]
  have h0 : a.size = 0 → (a.push x)[0]! = x := fun h => by rw [← h]; exact hx
  rw [hx]
  by_cases h : a.size = 0
  · rw [h0 h]; simp [h]
  · simp [h]

/-- A slice that is `::` ends inside the text. -/
theorem le_of_slice_two (s : String) (i : Nat) (h : JSString.slice s i (i + 2) = "::") : i + 2 ≤ s.length := by
  have := congrArg String.length h
  rw [← String.length_toList, slice_toList] at this <;> try omega
  simp only [Int.toNat_natCast, List.length_take, List.length_drop, String.length_toList] at this
  have h2 : ("::" : String).length = 2 := by decide
  omega

/-- The segments `segmentsFrom` cuts rejoin to the text, from where the current one begins, after those found. -/
theorem join_segmentsFrom (r : String) (i f : Nat) (found : Array String) (h1 : f ≤ i) :
    Pure.joinSegments (Pure.segmentsFrom r i f found) (Pure.segmentsFrom r i f found).size =
      (if found.size = 0 then "" else Pure.joinSegments found found.size ++ "::") ++ JSString.slice r f r.length := by
  unfold Pure.segmentsFrom
  by_cases ha : i ≥ r.length
  · simp only [ha, ↓reduceIte]
    rw [← Array.push_eq_append, Array.size_push, joinSegments_push_last]
    by_cases h0 : found.size = 0 <;> simp [h0, String.append_assoc]
  · simp only [ha, ↓reduceIte]
    by_cases hs : JSString.slice r i (i + 2) = "::"
    · simp only [hs, ↓reduceIte]
      have hi := le_of_slice_two r i hs
      rw [join_segmentsFrom r (i + 2) (i + 2) (found ++ #[JSString.slice r f i]) (by omega)]
      rw [← Array.push_eq_append, Array.size_push, joinSegments_push_last]
      have c1 := slice_concat r f i (i + 2) h1 (by omega)
      have c2 := slice_concat r f (i + 2) r.length (by omega) hi
      push_cast at c1 c2
      rw [← c2, ← c1, hs]
      by_cases h0 : found.size = 0 <;> simp [h0, String.append_assoc]
    · simp only [hs, ↓reduceIte]
      exact join_segmentsFrom r (i + 1) f found (by omega)
termination_by r.length - i

/-- `segmentsFrom` cuts at least one segment after those found. -/
theorem segmentsFrom_size (r : String) (i f : Nat) (found : Array String) :
    found.size < (Pure.segmentsFrom r i f found).size := by
  unfold Pure.segmentsFrom
  by_cases ha : i ≥ r.length
  · simp only [ha, ↓reduceIte]; simp
  · simp only [ha, ↓reduceIte]
    by_cases hs : JSString.slice r i (i + 2) = "::"
    · simp only [hs, ↓reduceIte]
      have := segmentsFrom_size r (i + 2) (i + 2) (found ++ #[JSString.slice r f i])
      have h' : (found ++ #[JSString.slice r f i]).size = found.size + 1 := by simp
      omega
    · simp only [hs, ↓reduceIte]
      exact segmentsFrom_size r (i + 1) f found
termination_by r.length - i

/-- A path with `::` in it is the text before its first `::`, the `::`, and the text after it. -/
theorem path_split (s : String) (h : 0 ≤ JSString.indexOf s "::") :
    s = JSString.slice s 0 (JSString.indexOf s "::") ++ "::" ++ JSString.slice s (JSString.indexOf s "::" + 2) s.length := by
  obtain ⟨h1, h2⟩ := slice_at_indexOf s h
  obtain ⟨n, hn⟩ : ∃ n : Nat, JSString.indexOf s "::" = n := ⟨_, (Int.toNat_of_nonneg h).symm⟩
  rw [hn] at h1 h2 ⊢
  have c1 := slice_concat s 0 n (n + 2) (by omega) (by omega)
  have c2 := slice_concat s 0 (n + 2) s.length (by omega) (by omega)
  push_cast at c1 c2
  rw [← h1, c1, c2, slice_whole]

/-- The rest of a text from a place inside it is empty exactly at its end. -/
theorem slice_rest_empty (s : String) (a : Int) (ha : 0 ≤ a) (hb : a ≤ s.length) :
    JSString.slice s a s.length = "" ↔ a = s.length := by
  constructor
  · intro h
    have := congrArg String.length h
    rw [← String.length_toList, slice_toList] at this <;> try omega
    simp only [Int.toNat_natCast, List.length_take, List.length_drop, String.length_toList, String.length_empty] at this
    omega
  · intro h
    rw [h]
    exact slice_self s _

/-- The segments of a text that isn't empty, cut from its start, rejoin to it. -/
theorem join_split (r : String) :
    Pure.joinSegments (Pure.segmentsFrom r 0 0 #[]) (Pure.segmentsFrom r 0 0 #[]).size = r := by
  rw [join_segmentsFrom r 0 0 #[] (by omega)]
  simp only [List.size_toArray, List.length_nil, ↓reduceIte, String.empty_append]
  exact slice_whole r

/-- Reading a string from `i` stops at `i` or after it, and, from inside the text, inside it or at its end. -/
theorem stringStop_bounds (s : String) (n : Nat) : ∀ i e, s.length - i = n → i ≤ s.length →
    (i : Int) ≤ Pure.stringStop s i e ∧ Pure.stringStop s i e ≤ s.length := by
  induction n with
  | zero =>
    intro i e hi hl
    unfold Pure.stringStop
    simp only [show i ≥ s.length by omega, ite_true]
    omega
  | succ n ih =>
    intro i e hi hl
    unfold Pure.stringStop
    simp only [show ¬ i ≥ s.length by omega, ite_false]
    split_ifs
    · omega
    · have := ih (i + 1) (decide (JSString.slice s i (i + 1) = "\\" ∧ ¬e = true)) (by omega) (by omega)
      push_cast at this
      omega

/-- Reading a string stops inside the text only at a quote or at a character that isn't printable. -/
theorem stringStop_stops (s : String) (n : Nat) : ∀ i e, s.length - i = n → Pure.stringStop s i e < s.length →
    JSString.slice s (Pure.stringStop s i e) (Pure.stringStop s i e + 1) = "\"" ∨
      ¬ Pure.isPrintable (JSString.slice s (Pure.stringStop s i e) (Pure.stringStop s i e + 1)) = true := by
  induction n with
  | zero =>
    intro i e hi hlt
    unfold Pure.stringStop at hlt
    simp only [show i ≥ s.length by omega, ite_true] at hlt
    omega
  | succ n ih =>
    intro i e hi hlt
    have hs : Pure.stringStop s i e = (if ¬ e = true ∧ (JSString.slice s i (i + 1) = "\"" ∨ ¬ Pure.isPrintable (JSString.slice s i (i + 1)) = true) then (i : Int)
        else Pure.stringStop s (i + 1) (decide (JSString.slice s i (i + 1) = "\\") && !e)) := by
      conv_lhs => unfold Pure.stringStop
      simp only [show ¬ i ≥ s.length by omega, ite_false]
      simp
    rw [hs] at hlt ⊢
    split_ifs at hlt ⊢ with hc
    · exact hc.2
    · exact ih (i + 1) _ (by omega) hlt

/-- The last element of an array with one pushed is the one pushed. -/
theorem push_last {α : Type} [Inhabited α] (a : Array α) (x : α) : (a.push x)[(a.push x).size - 1]! = x := by
  rw [Array.size_push, Nat.add_sub_cancel, getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]

/-- An element before the one pushed is the array's own. -/
theorem push_lt {α : Type} [Inhabited α] (a : Array α) (x : α) (k : Nat) (h : k < a.size) : (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k h, Array.getElem_push_lt]

/-- The element at the array's old size is the one pushed. -/
theorem push_at {α : Type} [Inhabited α] (a : Array α) (x : α) : (a.push x)[a.size]! = x := by
  rw [getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]

/-- The element of an array with one pushed, at the array's old size, is the one pushed. -/
theorem push_at_size {α : Type} [Inhabited α] (a : Array α) (x : α) (n : Nat) (h : a.size = n) : (a.push x)[n]! = x := by
  subst h; exact push_at a x

/-- An element of an array with one pushed, before the array's old size, is the array's own. -/
theorem push_lt_size {α : Type} [Inhabited α] (a : Array α) (x : α) (k n : Nat) (h : a.size = n) (hk : k < n) :
    (a.push x)[k]! = a[k]! := by
  subst h; exact push_lt a x k hk

/-- A natural number's integer, as the generated Lean writes it, is its cast, as `omega` reads it. -/
theorem natCast_int (n : Nat) : (NatCast.natCast n : Int) = (Nat.cast n : Int) := rfl

/-- No hexadecimal digit read is no value. -/
theorem hexValue_self (raw : String) (f : Nat) : Pure.hexValue raw f f = 0 := by
  unfold Pure.hexValue; simp

/-- One more digit read: the value so far times 16 and the digit, unless the value has passed U+10FFFF. -/
theorem hexValue_succ (raw : String) (f t : Nat) (h : f ≤ t) :
    Pure.hexValue raw f (t + 1) =
      if Pure.hexValue raw f t > 1114111 then Pure.hexValue raw f t
      else Pure.hexValue raw f t * 16 + Pure.hexDigit (JSString.slice raw (t : Int) ((t : Int) + 1)) := by
  conv_lhs => unfold Pure.hexValue
  simp only [show ¬ t + 1 ≤ f by omega, ite_false, Nat.add_sub_cancel]
  push_cast
  simp

/-- A run of hexadecimal digits from the text's end is empty. -/
theorem hexRunEnd_end (raw : String) : Pure.hexRunEnd raw raw.length = raw.length := by
  unfold Pure.hexRunEnd; simp

/-- A run of hexadecimal digits ends at a character that isn't one. -/
theorem hexRunEnd_stop (raw : String) (f : Nat) (h : Pure.hexDigit (JSString.slice raw (f : Int) ((f : Int) + 1)) = 16) :
    Pure.hexRunEnd raw f = f := by
  unfold Pure.hexRunEnd; simp [h]

/-- A run of hexadecimal digits goes on past one. -/
theorem hexRunEnd_step (raw : String) (f : Nat) (hl : f < raw.length)
    (h : ¬ Pure.hexDigit (JSString.slice raw (f : Int) ((f : Int) + 1)) = 16) :
    Pure.hexRunEnd raw f = Pure.hexRunEnd raw (f + 1) := by
  conv_lhs => unfold Pure.hexRunEnd
  simp [show ¬ f ≥ raw.length by omega, h]

/-- A refused string's reading: not ok, and no pieces. -/
theorem escapes_refused (e : VirEscapes) (h1 : ¬ e.ok = true) (h2 : e.texts.size = 0) (h3 : e.codes.size = 0) :
    ({ ok := false, texts := #[], codes := #[] } : VirEscapes) = e := by
  cases e with
  | mk ok texts codes =>
    simp only at h1 h2 h3
    rw [Array.eq_empty_of_size_eq_zero h2, Array.eq_empty_of_size_eq_zero h3]
    simp_all

/-- Read to the text's end: what was read is ok, with the text read last as its last piece. -/
theorem escapesFrom_end (raw : String) (a : Nat) (cur : String) (texts : Array String) (codes : Array Int)
    (h : a ≥ raw.length) :
    Pure.escapesFrom raw a cur texts codes = { ok := true, texts := texts.push cur, codes := codes } := by
  unfold Pure.escapesFrom
  simp [h]

/-- A character that isn't a backslash is read as itself. -/
theorem escapesFrom_char (raw : String) (a : Nat) (cur : String) (texts : Array String) (codes : Array Int)
    (hl : a < raw.length) (hc : ¬ JSString.slice raw (a : Int) ((a : Int) + 1) = "\\") :
    Pure.escapesFrom raw a cur texts codes =
      Pure.escapesFrom raw (a + 1) (cur ++ JSString.slice raw (a : Int) ((a : Int) + 1)) texts codes := by
  conv_lhs => unfold Pure.escapesFrom
  simp [show ¬ a ≥ raw.length by omega, hc]

/-- A backslash: what escapesFrom reads, by the character after it. -/
theorem escapesFrom_pair (raw : String) (a : Nat) (cur : String) (texts : Array String) (codes : Array Int)
    (hl : a < raw.length) (hc : JSString.slice raw (a : Int) ((a : Int) + 1) = "\\") :
    Pure.escapesFrom raw a cur texts codes =
      if JSString.slice raw ((a : Int) + 1) ((a : Int) + 2) = "\\" then Pure.escapesFrom raw (a + 2) (cur ++ "\\") texts codes
      else if JSString.slice raw ((a : Int) + 1) ((a : Int) + 2) = "n" then Pure.escapesFrom raw (a + 2) (cur ++ "\n") texts codes
      else if JSString.slice raw ((a : Int) + 1) ((a : Int) + 2) = "u" ∧ JSString.slice raw ((a : Int) + 2) ((a : Int) + 3) = "{" then
        (if Pure.hexRunEnd raw (a + 3) > a + 3 ∧ JSString.slice raw (Pure.hexRunEnd raw (a + 3) : Int) ((Pure.hexRunEnd raw (a + 3) : Int) + 1) = "}" ∧
            Pure.hexValue raw (a + 3) (Pure.hexRunEnd raw (a + 3)) ≤ 1114111 ∧
            ¬(55296 ≤ Pure.hexValue raw (a + 3) (Pure.hexRunEnd raw (a + 3)) ∧ Pure.hexValue raw (a + 3) (Pure.hexRunEnd raw (a + 3)) ≤ 57343)
          then Pure.escapesFrom raw (Pure.hexRunEnd raw (a + 3) + 1) "" (texts.push cur) (codes.push (Pure.hexValue raw (a + 3) (Pure.hexRunEnd raw (a + 3))))
          else { ok := false, texts := #[], codes := #[] })
      else { ok := false, texts := #[], codes := #[] } := by
  conv_lhs => unfold Pure.escapesFrom
  simp only [show ¬ a ≥ raw.length by omega, hc, ite_false, not_true_eq_false, ne_eq, Array.append_singleton]

end VirRules
