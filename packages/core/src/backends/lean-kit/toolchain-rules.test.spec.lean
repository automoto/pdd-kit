import «toolchain-rules.test.types»
import LemmaScript.JSString

/-! Facts the spot checks of the parts rule need, proved from its contract alone: where `indexOf` finds the first `/`,
what `slice` takes on each side of it, and the parts the contract then gives for each spot's name. -/

namespace ToolchainRulesTest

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

theorem indexOf_slash (s : String) : JSString.indexOf s "/" = JSString.indexOf.go s.toList ['/'] 0 := rfl

theorem slash_isPrefixOf (c : Char) (cs : List Char) : ['/'].isPrefixOf (c :: cs) = true ↔ c = '/' := by
  simp [List.isPrefixOf]
  exact eq_comm

/-- A search past text with no `/` finds nothing. -/
theorem go_none (l : List Char) (idx : Nat) (h : '/' ∉ l) : JSString.indexOf.go l ['/'] idx = -1 := by
  induction l generalizing idx with
  | nil => simp [JSString.indexOf.go]
  | cons c cs ih =>
    simp only [List.mem_cons, not_or] at h
    have hc : ¬(['/'].isPrefixOf (c :: cs) = true) := by
      rw [slash_isPrefixOf]; exact fun e => h.1 e.symm
    simp only [JSString.indexOf.go, hc, Bool.false_eq_true, ↓reduceIte]
    exact ih (idx + 1) h.2

/-- A search that finds a `/` found the first one: the text splits there, with no `/` before it. -/
theorem go_found (l : List Char) (idx : Nat) (n : Int) (h : JSString.indexOf.go l ['/'] idx = n) (hn : 0 ≤ n) :
    ∃ pre post, l = pre ++ '/' :: post ∧ n = ((idx + pre.length : Nat) : Int) ∧ '/' ∉ pre := by
  induction l generalizing idx with
  | nil => simp [JSString.indexOf.go] at h; omega
  | cons c cs ih =>
    simp only [JSString.indexOf.go] at h
    split at h
    · rename_i hp
      rw [slash_isPrefixOf] at hp
      subst hp
      exact ⟨[], cs, by simp, by simp [← h], by simp⟩
    · rename_i hp
      rw [slash_isPrefixOf] at hp
      obtain ⟨pre, post, hl, hn', hpre⟩ := ih (idx + 1) h
      refine ⟨c :: pre, post, by simp [hl], by simp only [hn', List.length_cons]; omega, ?_⟩
      simp only [List.mem_cons, not_or]
      exact ⟨fun e => hp e.symm, hpre⟩

/-- `indexOf` finds no `/` in text that holds none. -/
theorem indexOf_neg_of_not_mem (s : String) (h : '/' ∉ s.toList) : JSString.indexOf s "/" < 0 := by
  rw [indexOf_slash, go_none s.toList 0 h]
  omega

/-- Where `indexOf` finds a `/`, the text is what lies before it, `/`, and what lies after, with no `/` before it. -/
theorem split_at_slash (r : String) (h : 0 ≤ JSString.indexOf r "/") :
    r = JSString.slice r 0 (JSString.indexOf r "/") ++ "/" ++ JSString.slice r (JSString.indexOf r "/" + 1) r.length ∧
      '/' ∉ (JSString.slice r 0 (JSString.indexOf r "/")).toList := by
  obtain ⟨pre, post, hl, hn, hpre⟩ := go_found r.toList 0 (JSString.indexOf r "/") (by rfl) h
  simp only [Nat.zero_add] at hn
  have hr : r = String.ofList pre ++ "/" ++ String.ofList post := by
    apply String.toList_injective
    simp [String.toList_append, hl]
  have h0 : JSString.slice r 0 (JSString.indexOf r "/") = String.ofList pre := by
    rw [hn, slice_of_nonneg _ _ _ (by omega) (by omega), hl]; simp
  have h1 : JSString.slice r (JSString.indexOf r "/" + 1) r.length = String.ofList post := by
    rw [hn, slice_of_nonneg _ _ _ (by omega) (by omega), ← String.length_toList, hl]
    have hd : (pre ++ '/' :: post).drop (pre.length + 1) = post := by
      rw [show pre ++ '/' :: post = (pre ++ ['/']) ++ post by simp]
      exact List.drop_left' (by simp)
    simp only [List.length_append, List.length_cons]
    rw [show ((pre.length : Int) + 1).toNat = pre.length + 1 by omega, Int.toNat_natCast, hd]
    rw [show pre.length + (post.length + 1) - (pre.length + 1) = post.length by omega]
    simp
  rw [h0, h1]
  exact ⟨hr, by simpa using hpre⟩

/-- A search from index `idx` past text with no `/` finds the `/` that follows it. -/
theorem go_after (l m : List Char) (idx : Nat) (h : '/' ∉ l) :
    JSString.indexOf.go (l ++ '/' :: m) ['/'] idx = ((idx + l.length : Nat) : Int) := by
  induction l generalizing idx with
  | nil => simp [JSString.indexOf.go, List.isPrefixOf]
  | cons c cs ih =>
    simp only [List.mem_cons, not_or] at h
    have hc : ¬(['/'].isPrefixOf (c :: (cs ++ '/' :: m)) = true) := by
      rw [slash_isPrefixOf]; exact fun e => h.1 e.symm
    simp only [List.cons_append, JSString.indexOf.go, hc, Bool.false_eq_true, ↓reduceIte]
    rw [ih (idx + 1) h.2]
    simp only [List.length_cons]
    omega

/-- A search through text that holds a `/` finds one. -/
theorem go_nonneg_of_mem (l : List Char) (idx : Nat) (h : '/' ∈ l) : 0 ≤ JSString.indexOf.go l ['/'] idx := by
  induction l generalizing idx with
  | nil => simp at h
  | cons c cs ih =>
    simp only [JSString.indexOf.go]
    split
    · omega
    · rename_i hp
      rw [slash_isPrefixOf] at hp
      simp only [List.mem_cons] at h
      rcases h with h | h
      · exact absurd h.symm hp
      · exact ih (idx + 1) h

/-- `indexOf` finds no `/` exactly when the text holds none. -/
theorem indexOf_neg_iff (s : String) : JSString.indexOf s "/" < 0 ↔ '/' ∉ s.toList := by
  rw [indexOf_slash]
  constructor
  · intro h hm
    have := go_nonneg_of_mem s.toList 0 hm
    omega
  · intro h
    rw [go_none s.toList 0 h]
    omega

theorem toList_join (h t : String) : (h ++ "/" ++ t).toList = h.toList ++ '/' :: t.toList := by
  simp [String.toList_append]

/-- With no `/` in the head, the first `/` of head, `/` and tail is at the head's length. -/
theorem indexOf_join (h t : String) (hh : '/' ∉ h.toList) : JSString.indexOf (h ++ "/" ++ t) "/" = h.length := by
  rw [indexOf_slash, toList_join]
  have := go_after h.toList t.toList 0 hh
  simpa [String.length_toList] using this

theorem slice_join_head (h t : String) : JSString.slice (h ++ "/" ++ t) 0 h.length = h := by
  rw [slice_of_nonneg _ _ _ (by omega) (by omega)]
  rw [toList_join]
  simp [String.length_toList, String.ofList_toList]

theorem slice_join_tail (h t : String) :
    JSString.slice (h ++ "/" ++ t) (h.length + 1) (h ++ "/" ++ t).length = t := by
  rw [slice_of_nonneg _ _ _ (by omega) (by omega)]
  rw [toList_join]
  have hl : (h ++ "/" ++ t).length = h.length + 1 + t.length := by
    rw [← String.length_toList, toList_join]; simp [String.length_toList]; omega
  rw [hl]
  have hd : (h.toList ++ '/' :: t.toList).drop (h.length + 1) = t.toList := by
    rw [← String.length_toList]
    simp [List.drop_append]
  simp only [Int.toNat_natCast, show ((h.length : Int) + 1).toNat = h.length + 1 by omega]
  rw [hd, Nat.add_sub_cancel_left, ← String.length_toList, List.take_length, String.ofList_toList]

/-- Text made of a head, `/` and a tail is never empty. -/
theorem join_ne_empty (h t : String) : h ++ "/" ++ t ≠ "" := by
  intro e
  have := congrArg String.length e
  simp [String.length_append] at this

/-- Where the parts are ok, the owner is the repository up to its first `/`. -/
theorem owner_of_ok (text r : String) (hc : 0 ≤ JSString.indexOf text ":") (hr : JSString.slice text 0 (JSString.indexOf text ":") = r)
    (hok : (toolchainParts text).ok = true) :
    (toolchainParts text).owner = JSString.slice r 0 (JSString.indexOf r "/") := by
  have h := ((toolchainParts_spec text).2.2.2.1 hc hok)
  rw [hr] at h
  obtain ⟨he, ho, _⟩ := h
  have hj := indexOf_join _ (toolchainParts text).name ((indexOf_neg_iff _).mp ho)
  rw [he] at hj
  rw [hj, ← he]
  exact (slice_join_head _ _).symm

/-- The parts are ok exactly when the repository is an owner and a name without `/` around one `/`. -/
theorem ok_iff (text r : String) (hc : 0 ≤ JSString.indexOf text ":") (hr : JSString.slice text 0 (JSString.indexOf text ":") = r) :
    (toolchainParts text).ok = true ↔ ∃ o n : String, JSString.indexOf o "/" < 0 ∧ JSString.indexOf n "/" < 0 ∧ o ++ "/" ++ n = r := by
  have h := (toolchainParts_spec text).2.2.1 hc
  rw [hr] at h
  exact h

/-- A repository whose tail after its first `/` holds another `/` is no owner and name around one `/`. -/
theorem not_ok_of_second_slash (r : String)
    (ht : 0 ≤ JSString.indexOf (JSString.slice r (JSString.indexOf r "/" + 1) r.length) "/") :
    ¬ ∃ o n : String, JSString.indexOf o "/" < 0 ∧ JSString.indexOf n "/" < 0 ∧ o ++ "/" ++ n = r := by
  rintro ⟨o, n, ho, hn, he⟩
  have hj := indexOf_join o n ((indexOf_neg_iff o).mp ho)
  have htail := slice_join_tail o n
  rw [he] at hj htail
  rw [hj, htail] at ht
  omega

/-- A repository with no `/` is no owner and name around one `/`. -/
theorem not_ok_of_no_slash (r : String) (hs : JSString.indexOf r "/" < 0) :
    ¬ ∃ o n : String, JSString.indexOf o "/" < 0 ∧ JSString.indexOf n "/" < 0 ∧ o ++ "/" ++ n = r := by
  rintro ⟨o, n, ho, _, he⟩
  have hj := indexOf_join o n ((indexOf_neg_iff o).mp ho)
  rw [he] at hj
  omega

end ToolchainRulesTest
