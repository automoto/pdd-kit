import «toolchain-rules.types»
import LemmaScript.JSString

/-! Facts the proofs of the toolchain rules need: where `indexOf` finds the first `/`, what `slice` takes on each side of
it, and the end of a run of digits, which the release number reading rests on. -/

namespace ToolchainRules

/-- An array with one more value pushed holds the old values, then that one. -/
theorem push_get_bool (a : Array Bool) (v : Bool) (i : Nat) (hi : i < a.size + 1) :
    (a.push v)[i]! = if i < a.size then a[i]! else v := by
  rw [getElem!_pos (a.push v) i (by simp; omega)]
  rw [Array.getElem_push]
  split
  · rename_i h
    rw [getElem!_pos a i h]
  · rfl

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

/-- A toolchain's repository is an owner and a name, each without `/`, joined by one `/`, exactly when the parts rule
says it is, and then the parts are those two. -/
theorem parts_facts (text : String) (hc : 0 ≤ JSString.indexOf text ":") :
    ((Pure.toolchainParts text).ok = true ↔ ∃ o n : String, JSString.indexOf o "/" < 0 ∧ JSString.indexOf n "/" < 0 ∧
        o ++ "/" ++ n = JSString.slice text 0 (JSString.indexOf text ":")) ∧
      ((Pure.toolchainParts text).ok = true →
        (Pure.toolchainParts text).owner ++ "/" ++ (Pure.toolchainParts text).name = JSString.slice text 0 (JSString.indexOf text ":") ∧
          JSString.indexOf (Pure.toolchainParts text).owner "/" < 0 ∧ JSString.indexOf (Pure.toolchainParts text).name "/" < 0) := by
  generalize hr : JSString.slice text 0 (JSString.indexOf text ":") = r
  unfold Pure.toolchainParts
  simp only [show ¬ (JSString.indexOf text ":" < 0) by omega, ↓reduceIte, hr]
  by_cases hs : JSString.indexOf r "/" < 0
  · simp only [hs, ↓reduceIte]
    refine ⟨⟨fun h => by simp at h, fun ⟨o, n, ho, _, he⟩ => ?_⟩, fun h => by simp at h⟩
    exfalso
    rw [← he, indexOf_join o n ((indexOf_neg_iff o).mp ho)] at hs
    omega
  · simp only [hs, ↓reduceIte]
    have hsplit := split_at_slash r (by omega)
    by_cases hn : JSString.indexOf (JSString.slice r (JSString.indexOf r "/" + 1) r.length) "/" ≥ 0
    · simp only [hn, ↓reduceIte]
      refine ⟨⟨fun h => by simp at h, fun ⟨o, n, ho, hn', he⟩ => ?_⟩, fun h => by simp at h⟩
      exfalso
      have hj := indexOf_join o n ((indexOf_neg_iff o).mp ho)
      rw [he] at hj
      have ht := slice_join_tail o n
      rw [he, ← hj] at ht
      rw [ht] at hn
      omega
    · simp only [hn, ↓reduceIte]
      exact ⟨⟨fun _ => ⟨_, _, (indexOf_neg_iff _).mpr hsplit.2, by omega, hsplit.1.symm⟩, fun _ => trivial⟩,
        fun _ => ⟨hsplit.1.symm, (indexOf_neg_iff _).mpr hsplit.2, by omega⟩⟩

/-- One step of the run of digits: a digit at `p` moves its end on to `p + 1`'s. -/
theorem digitsEnd_succ (s : String) (p : Nat) (h1 : p < s.length) (h2 : Pure.isDigit (JSString.slice s p (p + 1)) = true) :
    Pure.digitsEnd s (p + 1) = Pure.digitsEnd s p := by
  conv_rhs => rw [Pure.digitsEnd]
  simp [show ¬ (p ≥ s.length) by omega, h2]

/-- The run of digits ends at `p` when no digit is there. -/
theorem digitsEnd_self (s : String) (p : Nat) (h : p < s.length → ¬ Pure.isDigit (JSString.slice s p (p + 1)) = true) :
    Pure.digitsEnd s p = p := by
  rw [Pure.digitsEnd]
  by_cases hl : p ≥ s.length
  · simp [hl]
  · have hd := h (by omega)
    simp [hl, hd]

/-- The end of the run of digits from `p`: never before `p`, never past the text when `p` isn't, every character before
it from `p` a digit, and the character at it, if any, not one. -/
theorem digitsEnd_facts (s : String) : ∀ (n p : Nat), s.length - p ≤ n →
    p ≤ Pure.digitsEnd s p ∧ (p ≤ s.length → Pure.digitsEnd s p ≤ s.length) ∧
      (∀ k : Nat, p ≤ k → k < Pure.digitsEnd s p → Pure.isDigit (JSString.slice s k (k + 1)) = true) ∧
      (Pure.digitsEnd s p < s.length → ¬ Pure.isDigit (JSString.slice s (Pure.digitsEnd s p) (Pure.digitsEnd s p + 1)) = true) := by
  intro n
  induction n with
  | zero =>
    intro p hp
    have hl : p ≥ s.length := by omega
    rw [Pure.digitsEnd]
    simp only [hl, true_or, ↓reduceIte]
    exact ⟨le_refl _, fun h => by omega, fun k h1 h2 => by omega, fun h => by omega⟩
  | succ m ih =>
    intro p hp
    by_cases hstop : p ≥ s.length ∨ ¬ Pure.isDigit (JSString.slice s p (p + 1)) = true
    · rw [Pure.digitsEnd]
      simp only [hstop, ↓reduceIte]
      refine ⟨le_refl _, fun h => h, fun k h1 h2 => by omega, fun h => ?_⟩
      rcases hstop with h' | h'
      · omega
      · exact h'
    · simp only [not_or, not_not] at hstop
      have hnext := ih (p + 1) (by omega)
      have he : Pure.digitsEnd s p = Pure.digitsEnd s (p + 1) := by
        rw [Pure.digitsEnd]
        simp [show ¬ (p ≥ s.length) by omega, hstop.2]
      rw [he]
      refine ⟨by omega, fun _ => hnext.2.1 (by omega), fun k h1 h2 => ?_, hnext.2.2.2⟩
      by_cases hk : k = p
      · subst hk; exact hstop.2
      · exact hnext.2.2.1 k (by omega) h2

theorem digitsEnd_ge (s : String) (p : Nat) : p ≤ Pure.digitsEnd s p :=
  (digitsEnd_facts s _ p (le_refl _)).1

theorem digitsEnd_le (s : String) (p : Nat) (h : p ≤ s.length) : Pure.digitsEnd s p ≤ s.length :=
  (digitsEnd_facts s _ p (le_refl _)).2.1 h

theorem digitsEnd_digits (s : String) (p k : Nat) (h1 : p ≤ k) (h2 : k < Pure.digitsEnd s p) :
    Pure.isDigit (JSString.slice s k (k + 1)) = true :=
  (digitsEnd_facts s _ p (le_refl _)).2.2.1 k h1 h2

theorem digitsEnd_stop (s : String) (p : Nat) (h : Pure.digitsEnd s p < s.length) :
    ¬ Pure.isDigit (JSString.slice s (Pure.digitsEnd s p) (Pure.digitsEnd s p + 1)) = true :=
  (digitsEnd_facts s _ p (le_refl _)).2.2.2 h

/-- A run of digits from `p` up to `q`, with no digit at `q`, ends at `q`. -/
theorem digitsEnd_eq (s : String) (p q : Nat) (hpq : p ≤ q) (hq : q ≤ s.length)
    (hd : ∀ k : Nat, p ≤ k → k < q → Pure.isDigit (JSString.slice s k (k + 1)) = true)
    (hs : q < s.length → ¬ Pure.isDigit (JSString.slice s q (q + 1)) = true) : Pure.digitsEnd s p = q := by
  have h1 := digitsEnd_ge s p
  have h2 := digitsEnd_le s p (by omega)
  rcases Nat.lt_trichotomy (Pure.digitsEnd s p) q with h | h | h
  · exact absurd (hd _ h1 h) (digitsEnd_stop s p (by omega))
  · exact h
  · exact absurd (digitsEnd_digits s p q hpq h) (hs (by omega))

/-- A one-character slice that reads `.` starts inside the text: past its end a slice is empty. -/
theorem dot_lt_length (t : String) (m : Nat) (h : JSString.slice t m (m + 1) = ".") : m < t.length := by
  by_contra hm
  rw [slice_of_nonneg _ _ _ (by omega) (by omega)] at h
  have hd : t.toList.drop m = [] := List.drop_eq_nil_of_le (by simp [String.length_toList]; omega)
  simp [hd] at h

theorem dot_not_digit : ¬ Pure.isDigit "." = true := by decide

/-- The first character of a slice that reads `-rc` is `-`, which isn't a digit. -/
theorem rc_not_digit (t : String) (r : Nat) (h : JSString.slice t r (r + 3) = "-rc") :
    ¬ Pure.isDigit (JSString.slice t r (r + 1)) = true := by
  rw [slice_of_nonneg _ _ _ (by omega) (by omega)] at h ⊢
  simp only [Int.toNat_natCast, show ((r : Int) + 3).toNat = r + 3 by omega, Nat.add_sub_cancel_left] at h
  have ht : ((t.toList.drop r).take 3) = ['-', 'r', 'c'] := by
    have := congrArg String.toList h
    simpa using this
  have h1 : (t.toList.drop r).take 1 = ['-'] := by
    rw [show (1 : Nat) = min 1 3 by rfl, ← List.take_take, ht]; rfl
  simp only [Int.toNat_natCast, show ((r : Int) + 1).toNat = r + 1 by omega, Nat.add_sub_cancel_left]
  rw [h1]
  decide

/-- The release number rule as the code reads it, and as its contract states it. -/
theorem release_iff (t : String) : Pure.isReleaseNumber t = true ↔
    ∃ p q r : Nat, 0 < p ∧ p + 1 < q ∧ q + 1 < r ∧ r ≤ t.length ∧
      (∀ k : Nat, k < p → Pure.isDigit (JSString.slice t k (k + 1)) = true) ∧ JSString.slice t p (p + 1) = "." ∧
      (∀ k : Nat, p < k → k < q → Pure.isDigit (JSString.slice t k (k + 1)) = true) ∧ JSString.slice t q (q + 1) = "." ∧
      (∀ k : Nat, q < k → k < r → Pure.isDigit (JSString.slice t k (k + 1)) = true) ∧
      (r = t.length ∨ JSString.slice t r (r + 3) = "-rc" ∧ r + 3 < t.length ∧
        ∀ k : Nat, r + 3 ≤ k → k < t.length → Pure.isDigit (JSString.slice t k (k + 1)) = true) := by
  constructor
  · intro h
    unfold Pure.isReleaseNumber at h
    simp only at h
    have a0 := digitsEnd_ge t 0
    have b0 := digitsEnd_ge t (Pure.digitsEnd t 0 + 1)
    have c0 := digitsEnd_ge t (Pure.digitsEnd t (Pure.digitsEnd t 0 + 1) + 1)
    split_ifs at h with h1 h2 h3 h4
    all_goals (try simp only at h)
    all_goals simp only [not_or, ne_eq, not_not] at h1 h2
    all_goals have l1 := dot_lt_length t _ h1.2
    all_goals have l2 := dot_lt_length t _ h2.2
    all_goals have cl := digitsEnd_le t (Pure.digitsEnd t (Pure.digitsEnd t 0 + 1) + 1) (by omega)
    · exact ⟨_, _, _, by omega, by omega, by omega, cl, fun k hk => digitsEnd_digits t 0 k (by omega) hk, h1.2,
        fun k _ hk2 => digitsEnd_digits t _ k (by omega) hk2, h2.2,
        fun k _ hk2 => digitsEnd_digits t _ k (by omega) hk2, Or.inl h4⟩
    · simp only [decide_eq_true_eq] at h
      exact ⟨_, _, _, by omega, by omega, by omega, cl, fun k hk => digitsEnd_digits t 0 k (by omega) hk, h1.2,
        fun k _ hk2 => digitsEnd_digits t _ k (by omega) hk2, h2.2,
        fun k _ hk2 => digitsEnd_digits t _ k (by omega) hk2,
        Or.inr ⟨h.1, h.2.1, fun k hk1 hk2 => digitsEnd_digits t _ k hk1 (by omega)⟩⟩
  · rintro ⟨p, q, r, hp, hq, hr, hl, d1, s1, d2, s2, d3, tail⟩
    have e1 : Pure.digitsEnd t 0 = p :=
      digitsEnd_eq t 0 p (by omega) (by omega) (fun k _ hk => d1 k hk) (fun _ => by rw [s1]; exact dot_not_digit)
    have e2 : Pure.digitsEnd t (p + 1) = q :=
      digitsEnd_eq t (p + 1) q (by omega) (by omega) (fun k h1 h2 => d2 k (by omega) h2) (fun _ => by rw [s2]; exact dot_not_digit)
    have e3 : Pure.digitsEnd t (q + 1) = r := by
      refine digitsEnd_eq t (q + 1) r (by omega) hl (fun k h1 h2 => d3 k (by omega) h2) (fun hlt => ?_)
      rcases tail with h | h
      · omega
      · exact rc_not_digit t r h.1
    unfold Pure.isReleaseNumber
    simp only [e1, e2, e3]
    rw [ite_eq_right_of_eq_false _ _ (eq_false (by simp only [not_or]; refine ⟨by omega, by simp [s1]⟩))]
    rw [ite_eq_right_of_eq_false _ _ (eq_false (by simp only [not_or]; refine ⟨by omega, by simp [s2]⟩))]
    rw [ite_eq_right_of_eq_false _ _ (eq_false (by omega))]
    rcases tail with h | h
    · simp [h]
    · rw [ite_eq_right_of_eq_false _ _ (eq_false (by omega))]
      have e4 : Pure.digitsEnd t (r + 3) = t.length :=
        digitsEnd_eq t (r + 3) t.length (by omega) (le_refl _) h.2.2 (fun h' => by omega)
      simp [h.1, h.2.1, e4]

/-- Each name the settings rule sets after PATH is one the kept-variable rule drops, so no variable the environment
keeps is another spelling of one of them. -/
theorem settings_names_replaced (pathName path bin home toolchain lean folder : String) (windows : Bool) (k : Nat)
    (h1 : 1 ≤ k) (h7 : k < 7) :
    Pure.replacedName (Pure.pinnedSettings pathName path bin home toolchain lean folder windows)[k]!.name = true := by
  have : k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 := by omega
  rcases this with rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := { decide := true }) [Pure.pinnedSettings, Pure.replacedName, Pure.leanOverrides]

end ToolchainRules
