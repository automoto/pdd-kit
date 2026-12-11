import «import-rules.types»
import LemmaScript.JSString

/-! Facts the proofs of the import rules need: where `indexOf` finds the first `*`, what `slice` takes on each side of it,
that a text splits around one `*` in only one way, and when `indexOf` finds a pattern at all. -/

namespace ImportRules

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

/-- The five things the star rule's contract says of a split of `text`. -/
def SplitSpec (text : String) (r : StarSplit) : Prop :=
  (r.stars = 0 ∨ r.stars = 1 ∨ r.stars = 2) ∧ (r.stars = 0 ↔ JSString.indexOf text "*" < 0) ∧ (r.stars = 0 → r.head = text) ∧
    (r.stars = 1 → text = r.head ++ "*" ++ r.tail ∧ JSString.indexOf r.head "*" < 0 ∧ JSString.indexOf r.tail "*" < 0) ∧
    (∀ h t : String, text = h ++ "*" ++ t → JSString.indexOf h "*" < 0 → JSString.indexOf t "*" < 0 → r.stars = 1)

theorem mem_join (h t : String) : '*' ∈ (h ++ "*" ++ t).toList := by
  rw [toList_join]; simp

/-- `Pure.splitAtStar` keeps its contract. -/
theorem pure_split (text : String) : SplitSpec text (Pure.splitAtStar text) := by
  unfold SplitSpec Pure.splitAtStar
  dsimp only
  split_ifs with h1 h2
  · refine ⟨Or.inl rfl, by simp [h1], fun _ => rfl, fun e => by simp at e, ?_⟩
    intro h t e _ _
    exact absurd h1 (by rw [indexOf_neg_iff, e]; exact fun hn => hn (mem_join h t))
  · refine ⟨Or.inr (Or.inr rfl), by simp [h1], fun e => by simp at e, fun e => by simp at e, ?_⟩
    intro h t e fh ft
    exfalso
    have fh' := (indexOf_neg_iff h).1 fh
    subst e
    rw [indexOf_join h t fh'] at h2
    have := slice_join_tail h t
    rw [this] at h2
    omega
  · have hs := split_at_star text (by omega)
    refine ⟨Or.inr (Or.inl rfl), by simp [h1], fun e => by simp at e, ?_, fun _ _ _ _ _ => rfl⟩
    intro _
    exact ⟨hs.1, (indexOf_neg_iff _).2 hs.2, by dsimp only; omega⟩

/-- Any split that keeps the star rule's contract has the stars, and the head and tail it uses, of `Pure.splitAtStar`. -/
theorem determined (text : String) (a : StarSplit) (ha : SplitSpec text a) :
    a.stars = (Pure.splitAtStar text).stars ∧ (a.stars = 0 → a.head = (Pure.splitAtStar text).head) ∧
      (a.stars = 1 → a.head = (Pure.splitAtStar text).head ∧ a.tail = (Pure.splitAtStar text).tail) := by
  have hp := pure_split text
  obtain ⟨a1, a2, a3, a4, a5⟩ := ha
  obtain ⟨p1, p2, p3, p4, p5⟩ := hp
  by_cases hn : JSString.indexOf text "*" < 0
  · have ha0 := a2.2 hn
    have hp0 := p2.2 hn
    refine ⟨by rw [ha0, hp0], fun _ => by rw [a3 ha0, p3 hp0], fun e => by rw [ha0] at e; simp at e⟩
    -- unreachable
  · have ha0 : a.stars ≠ 0 := fun e => hn (a2.1 e)
    have hp0 : (Pure.splitAtStar text).stars ≠ 0 := fun e => hn (p2.1 e)
    have hs := split_at_star text (by omega)
    by_cases ht : JSString.indexOf (JSString.slice text (JSString.indexOf text "*" + 1) text.length) "*" < 0
    · have hfree := (indexOf_neg_iff _).2 hs.2
      have ha1 := a5 _ _ hs.1 hfree ht
      have hp1 := p5 _ _ hs.1 hfree ht
      obtain ⟨ea, fa, ga⟩ := a4 ha1
      obtain ⟨ep, fp, gp⟩ := p4 hp1
      have u := unique_split (ea.symm.trans ep) ((indexOf_neg_iff _).1 fa) ((indexOf_neg_iff _).1 fp)
      exact ⟨by rw [ha1, hp1], fun e => absurd e ha0, fun _ => u⟩
    · have notOne : ∀ r : StarSplit, (r.stars = 1 → text = r.head ++ "*" ++ r.tail ∧ JSString.indexOf r.head "*" < 0 ∧ JSString.indexOf r.tail "*" < 0) → r.stars ≠ 1 := by
        intro r hr e
        obtain ⟨er, fr, gr⟩ := hr e
        have u := unique_split (er.symm.trans hs.1) ((indexOf_neg_iff _).1 fr) hs.2
        rw [← u.2] at ht
        exact ht gr
      have ha2 : a.stars = 2 := by rcases a1 with h | h | h <;> [exact absurd h ha0; exact absurd h (notOne a a4); exact h]
      have hp2 : (Pure.splitAtStar text).stars = 2 := by
        rcases p1 with h | h | h <;> [exact absurd h hp0; exact absurd h (notOne _ p4); exact h]
      exact ⟨by rw [ha2, hp2], fun e => absurd e ha0, fun e => by rw [ha2] at e; simp at e⟩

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

/-- A path, wrapped in separators, holds a segment named node_modules exactly when `indexOf` finds one. -/
theorem node_modules_iff (path separator : String) :
    0 ≤ JSString.indexOf (separator ++ path ++ separator) (separator ++ "node_modules" ++ separator) ↔
      ∃ before after : String,
        separator ++ path ++ separator = before ++ separator ++ "node_modules" ++ separator ++ after := by
  rw [indexOf_nonneg_iff _ _ (by simp [String.toList_append])]
  simp only [String.append_assoc]

/-- The encloses rule, read without its implied length check: a specifier long enough for both, starting with the head and ending with the tail. -/
theorem encloses_pure (specifier head tail : String) :
    Pure.encloses specifier head tail = true ↔
      (specifier.length ≥ head.length + tail.length ∧ JSString.slice specifier 0 head.length = head ∧
        JSString.slice specifier (specifier.length - tail.length) specifier.length = tail) := by
  unfold Pure.encloses
  simp only [decide_eq_true_eq]
  constructor
  · rintro ⟨a, _, b, c⟩
    exact ⟨a, b, c⟩
  · rintro ⟨a, b, c⟩
    exact ⟨a, by omega, b, c⟩

end ImportRules
