import «import-rules.test.types»
import LemmaScript.JSString

/-! Facts the proofs of the import rules' examples need. The examples' module declares the rules again, so the string
facts the core's proofs use are stated here once more, beside what the rules' contracts give for the examples' inputs. -/

namespace ImportRulesTest

/-- A slice between two indexes that aren't negative takes the characters from the first up to the second. -/
theorem slice_of_nonneg (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    JSString.slice s a b = String.ofList ((s.toList.drop a.toNat).take (b.toNat - a.toNat)) := by
  unfold JSString.slice
  simp only [show ¬ a < 0 by omega, show ¬ b < 0 by omega, ite_false]
  congr 1
  apply List.ext_getElem
  · simp only [List.length_take, List.length_drop, String.length_toList]
    omega
  · intro n h1 h2
    simp only [List.getElem_take, List.getElem_drop]
    congr 1
    simp only [List.length_take, List.length_drop, String.length_toList] at h1
    omega

/-- A search for a pattern that isn't empty runs the character search from the start. -/
theorem indexOf_go (s p : String) (hp : p.toList ≠ []) : JSString.indexOf s p = JSString.indexOf.go s.toList p.toList 0 := by
  unfold JSString.indexOf
  split <;> simp_all

theorem indexOf_star (s : String) : JSString.indexOf s "*" = JSString.indexOf.go s.toList ['*'] 0 := rfl

theorem star_isPrefixOf (c : Char) (cs : List Char) : ['*'].isPrefixOf (c :: cs) = true ↔ c = '*' := by
  simp [List.isPrefixOf]
  exact eq_comm

/-- A search from index `idx` past text with no `*` finds the `*` that follows it. -/
theorem go_after (l m : List Char) (idx : Nat) (h : '*' ∉ l) :
    JSString.indexOf.go (l ++ '*' :: m) ['*'] idx = ((idx + l.length : Nat) : Int) := by
  induction l generalizing idx with
  | nil => simp [JSString.indexOf.go, List.isPrefixOf]
  | cons c cs ih =>
    simp only [List.mem_cons, not_or] at h
    have hc : ¬(['*'].isPrefixOf (c :: (cs ++ '*' :: m)) = true) := by
      rw [star_isPrefixOf]; exact fun e => h.1 e.symm
    simp only [List.cons_append, JSString.indexOf.go, hc, Bool.false_eq_true, ↓reduceIte]
    rw [ih (idx + 1) h.2]
    simp only [List.length_cons]
    omega

/-- A search past text with no `*` finds nothing. -/
theorem go_none (l : List Char) (idx : Nat) (h : '*' ∉ l) : JSString.indexOf.go l ['*'] idx = -1 := by
  induction l generalizing idx with
  | nil => simp [JSString.indexOf.go]
  | cons c cs ih =>
    simp only [List.mem_cons, not_or] at h
    have hc : ¬(['*'].isPrefixOf (c :: cs) = true) := by
      rw [star_isPrefixOf]; exact fun e => h.1 e.symm
    simp only [JSString.indexOf.go, hc, Bool.false_eq_true, ↓reduceIte]
    exact ih (idx + 1) h.2

/-- A search that finds a `*` found the first one: the text splits there, with no `*` before it. -/
theorem go_found (l : List Char) (idx : Nat) (n : Int) (h : JSString.indexOf.go l ['*'] idx = n) (hn : 0 ≤ n) :
    ∃ pre post, l = pre ++ '*' :: post ∧ n = ((idx + pre.length : Nat) : Int) ∧ '*' ∉ pre := by
  induction l generalizing idx with
  | nil => simp [JSString.indexOf.go] at h; omega
  | cons c cs ih =>
    simp only [JSString.indexOf.go] at h
    split at h
    · rename_i hp
      rw [star_isPrefixOf] at hp
      subst hp
      exact ⟨[], cs, by simp, by simp [← h], by simp⟩
    · rename_i hp
      rw [star_isPrefixOf] at hp
      obtain ⟨pre, post, hl, hn', hpre⟩ := ih (idx + 1) h
      refine ⟨c :: pre, post, by simp [hl], by simp only [hn', List.length_cons]; omega, ?_⟩
      simp only [List.mem_cons, not_or]
      exact ⟨fun e => hp e.symm, hpre⟩

/-- A search through text that holds a `*` finds one. -/
theorem go_nonneg_of_mem (l : List Char) (idx : Nat) (h : '*' ∈ l) : 0 ≤ JSString.indexOf.go l ['*'] idx := by
  induction l generalizing idx with
  | nil => simp at h
  | cons c cs ih =>
    simp only [JSString.indexOf.go]
    split
    · omega
    · rename_i hp
      rw [star_isPrefixOf] at hp
      simp only [List.mem_cons] at h
      rcases h with h | h
      · exact absurd h.symm hp
      · exact ih (idx + 1) h

theorem toList_star : "*".toList = ['*'] := rfl

/-- `indexOf` finds no `*` exactly when the text holds none. -/
theorem indexOf_neg_iff (s : String) : JSString.indexOf s "*" < 0 ↔ '*' ∉ s.toList := by
  rw [indexOf_star]
  constructor
  · intro h hm
    have := go_nonneg_of_mem s.toList 0 hm
    omega
  · intro h
    rw [go_none s.toList 0 h]
    omega

theorem toList_join (h t : String) : (h ++ "*" ++ t).toList = h.toList ++ '*' :: t.toList := by
  simp [String.toList_append]

/-- With no `*` in the head, the first `*` of head, `*` and tail is at the head's length. -/
theorem indexOf_join (h t : String) (hh : '*' ∉ h.toList) : JSString.indexOf (h ++ "*" ++ t) "*" = h.length := by
  rw [indexOf_star, toList_join]
  have := go_after h.toList t.toList 0 hh
  simpa [String.length_toList] using this

theorem slice_join_head (h t : String) : JSString.slice (h ++ "*" ++ t) 0 h.length = h := by
  rw [slice_of_nonneg _ _ _ (by omega) (by omega)]
  rw [toList_join]
  simp [String.length_toList, String.ofList_toList]

theorem slice_join_tail (h t : String) :
    JSString.slice (h ++ "*" ++ t) (h.length + 1) (h ++ "*" ++ t).length = t := by
  rw [slice_of_nonneg _ _ _ (by omega) (by omega)]
  rw [toList_join]
  have hl : (h ++ "*" ++ t).length = h.length + 1 + t.length := by
    rw [← String.length_toList, toList_join]; simp [String.length_toList]; omega
  rw [hl]
  have hd : (h.toList ++ '*' :: t.toList).drop (h.length + 1) = t.toList := by
    rw [← String.length_toList]
    simp [List.drop_append]
  simp only [Int.toNat_natCast, show ((h.length : Int) + 1).toNat = h.length + 1 by omega]
  rw [hd, Nat.add_sub_cancel_left, ← String.length_toList, List.take_length, String.ofList_toList]

/-- Where `indexOf` finds a `*`, the text is what lies before it, `*`, and what lies after, with no `*` before it. -/
theorem split_at_star (r : String) (h : 0 ≤ JSString.indexOf r "*") :
    r = JSString.slice r 0 (JSString.indexOf r "*") ++ "*" ++ JSString.slice r (JSString.indexOf r "*" + 1) r.length ∧
      '*' ∉ (JSString.slice r 0 (JSString.indexOf r "*")).toList := by
  obtain ⟨pre, post, hl, hn, hpre⟩ := go_found r.toList 0 (JSString.indexOf r "*") (by rfl) h
  simp only [Nat.zero_add] at hn
  have hr : r = String.ofList pre ++ "*" ++ String.ofList post := by
    apply String.toList_injective
    simp [String.toList_append, hl]
  have h0 : JSString.slice r 0 (JSString.indexOf r "*") = String.ofList pre := by
    rw [hn, slice_of_nonneg _ _ _ (by omega) (by omega), hl]; simp
  have h1 : JSString.slice r (JSString.indexOf r "*" + 1) r.length = String.ofList post := by
    rw [hn, slice_of_nonneg _ _ _ (by omega) (by omega), ← String.length_toList, hl]
    have hd : (pre ++ '*' :: post).drop (pre.length + 1) = post := by
      rw [show pre ++ '*' :: post = (pre ++ ['*']) ++ post by simp]
      exact List.drop_left' (by simp)
    simp only [List.length_append, List.length_cons]
    rw [show ((pre.length : Int) + 1).toNat = pre.length + 1 by omega, Int.toNat_natCast, hd]
    rw [show pre.length + (post.length + 1) - (pre.length + 1) = post.length by omega]
    simp
  rw [h0, h1]
  exact ⟨hr, by simpa using hpre⟩

/-- A text splits around a `*` with no `*` before it in only one way. -/
theorem unique_split {h₁ t₁ h₂ t₂ : String} (e : h₁ ++ "*" ++ t₁ = h₂ ++ "*" ++ t₂)
    (f₁ : '*' ∉ h₁.toList) (f₂ : '*' ∉ h₂.toList) : h₁ = h₂ ∧ t₁ = t₂ := by
  have i₁ := indexOf_join h₁ t₁ f₁
  have i₂ := indexOf_join h₂ t₂ f₂
  rw [e] at i₁
  have hl : h₁.length = h₂.length := by omega
  constructor
  · have a := slice_join_head h₁ t₁
    have b := slice_join_head h₂ t₂
    rw [e, hl] at a
    exact a.symm.trans b
  · have a := slice_join_tail h₁ t₁
    have b := slice_join_tail h₂ t₂
    rw [e, hl] at a
    exact a.symm.trans b

/-- A search for a pattern that isn't empty finds it exactly when the text holds it. -/
theorem go_nonneg_iff (l q : List Char) (hq : q ≠ []) (idx : Nat) :
    0 ≤ JSString.indexOf.go l q idx ↔ ∃ a b, l = a ++ q ++ b := by
  induction l generalizing idx with
  | nil =>
    simp only [JSString.indexOf.go]
    constructor
    · intro h; omega
    · rintro ⟨a, b, e⟩
      have := congrArg List.length e
      simp only [List.length_nil, List.length_append] at this
      exact absurd (List.eq_nil_of_length_eq_zero (by omega)) hq
  | cons c cs ih =>
    simp only [JSString.indexOf.go]
    split
    · rename_i hp
      constructor
      · intro _
        obtain ⟨t, ht⟩ := List.isPrefixOf_iff_prefix.mp hp
        exact ⟨[], t, by simp [ht]⟩
      · intro _; omega
    · rename_i hp
      rw [ih (idx + 1)]
      constructor
      · rintro ⟨a, b, e⟩
        exact ⟨c :: a, b, by simp [e]⟩
      · rintro ⟨a, b, e⟩
        cases a with
        | nil =>
          exfalso
          apply hp
          apply List.isPrefixOf_iff_prefix.mpr
          exact ⟨b, by simpa using e.symm⟩
        | cons d a' =>
          simp only [List.cons_append, List.cons.injEq] at e
          exact ⟨a', b, by simpa using e.2⟩

/-- `indexOf` finds a pattern that isn't empty exactly when the text holds it. -/
theorem indexOf_nonneg_iff (s p : String) (hp : p.toList ≠ []) :
    0 ≤ JSString.indexOf s p ↔ ∃ a b : String, s = a ++ p ++ b := by
  rw [indexOf_go s p hp]
  rw [go_nonneg_iff s.toList p.toList hp 0]
  constructor
  · rintro ⟨a, b, e⟩
    refine ⟨String.ofList a, String.ofList b, ?_⟩
    apply String.toList_injective
    simp [String.toList_append, e]
  · rintro ⟨a, b, e⟩
    exact ⟨a.toList, b.toList, by rw [e]; simp [String.toList_append]⟩

/-- A text with one `*`, and no other, splits around it. -/
theorem split_one (text h t : String) (e : text = h ++ "*" ++ t) (fh : '*' ∉ h.toList) (ft : '*' ∉ t.toList) :
    (splitAtStar text).stars = 1 ∧ (splitAtStar text).head = h ∧ (splitAtStar text).tail = t := by
  obtain ⟨_, _, _, s4, s5⟩ := splitAtStar_spec text
  have one := s5 h t e ((indexOf_neg_iff h).2 fh) ((indexOf_neg_iff t).2 ft)
  obtain ⟨e', fh', _⟩ := s4 one
  have u := unique_split (e'.symm.trans e) ((indexOf_neg_iff _).1 fh') fh
  exact ⟨one, u.1, u.2⟩

/-- A text with no `*` is kept as written. -/
theorem split_zero (text : String) (h : '*' ∉ text.toList) :
    (splitAtStar text).stars = 0 ∧ (splitAtStar text).head = text := by
  obtain ⟨_, s2, s3, _, _⟩ := splitAtStar_spec text
  have zero := s2.2 ((indexOf_neg_iff text).2 h)
  exact ⟨zero, s3 zero⟩

theorem count_join (h t : String) : List.count '*' (h ++ "*" ++ t).toList = List.count '*' h.toList + 1 + List.count '*' t.toList := by
  rw [toList_join]
  simp [List.count_append]
  omega

/-- A text with two or more `*`s is marked. -/
theorem split_two (text : String) (h : 2 ≤ List.count '*' text.toList) : (splitAtStar text).stars = 2 := by
  obtain ⟨s1, s2, _, s4, _⟩ := splitAtStar_spec text
  have mem : '*' ∈ text.toList := List.count_pos_iff.mp (by omega)
  have n0 : (splitAtStar text).stars ≠ 0 := fun e => (indexOf_neg_iff text).1 (s2.1 e) mem
  have n1 : (splitAtStar text).stars ≠ 1 := by
    intro e
    obtain ⟨e', fh, ft⟩ := s4 e
    have c := count_join (splitAtStar text).head (splitAtStar text).tail
    rw [← e', List.count_eq_zero.mpr ((indexOf_neg_iff _).1 fh), List.count_eq_zero.mpr ((indexOf_neg_iff _).1 ft)] at c
    omega
  rcases s1 with e | e | e
  · exact absurd e n0
  · exact absurd e n1
  · exact e

/-- `hasNodeModulesSegment`'s contract says no for a path whose wrapped form `indexOf` finds no segment in. -/
theorem no_node_modules (path separator : String) (hs : separator = "/" ∨ separator = "\\")
    (h : JSString.indexOf (separator ++ path ++ separator) (separator ++ "node_modules" ++ separator) < 0) :
    hasNodeModulesSegment path separator = false := by
  rw [Bool.eq_false_iff]
  intro hn
  obtain ⟨before, after, e⟩ := (hasNodeModulesSegment_spec path separator hs).1 hn
  have := (indexOf_nonneg_iff (separator ++ path ++ separator) (separator ++ "node_modules" ++ separator)
    (by simp [String.toList_append])).2 ⟨before, after, by rw [e]; simp only [String.append_assoc]⟩
  omega

end ImportRulesTest
