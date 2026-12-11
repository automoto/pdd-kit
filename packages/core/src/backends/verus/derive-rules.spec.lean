import «derive-rules.types»

/-!
Lemmas for the proofs of `derive-rules.ts`.
-/

namespace DeriveRules


theorem spacesEnd_eq (t : String) (p : Nat) :
    Pure.spacesEnd t p = if p < t.length ∧ Pure.isSpace (JSString.slice t p (p + 1)) = true then Pure.spacesEnd t (p + 1) else p := by
  rw [Pure.spacesEnd]
  by_cases h1 : p < t.length <;> by_cases h2 : Pure.isSpace (JSString.slice t p (p + 1)) = true <;> simp [h1, h2]

theorem digitsEnd_eq (t : String) (p : Nat) :
    Pure.digitsEnd t p = if p < t.length ∧ 0 ≤ Pure.digitOf (JSString.slice t p (p + 1)) then Pure.digitsEnd t (p + 1) else p := by
  rw [Pure.digitsEnd]
  by_cases h1 : p < t.length <;> by_cases h2 : 0 ≤ Pure.digitOf (JSString.slice t p (p + 1)) <;> simp [h1, h2]
  omega

theorem withoutSpaces_same (t : String) (f : Nat) : Pure.withoutSpaces t f f = "" := by
  rw [Pure.withoutSpaces]; simp

theorem withoutSpaces_succ (t : String) (f n : Nat) (h : f ≤ n) :
    Pure.withoutSpaces t f (n + 1) = if Pure.isSpace (JSString.slice t n (n + 1)) = true then Pure.withoutSpaces t f n else Pure.withoutSpaces t f n ++ JSString.slice t n (n + 1) := by
  rw [Pure.withoutSpaces]
  have : ¬ (n + 1 ≤ f) := by omega
  by_cases hs : Pure.isSpace (JSString.slice t n (n + 1)) = true <;> simp [this, hs]

theorem firstNonSpace_eq (t : String) (p e : Nat) :
    Pure.firstNonSpace t p e = if p < e ∧ Pure.isSpace (JSString.slice t p (p + 1)) = true then Pure.firstNonSpace t (p + 1) e else p := by
  rw [Pure.firstNonSpace]
  by_cases h1 : p < e <;> by_cases h2 : Pure.isSpace (JSString.slice t p (p + 1)) = true <;> simp [h1, h2]

theorem spacesStart_eq (t : String) (f b : Nat) :
    Pure.spacesStart t f b = if f < b ∧ Pure.isSpace (JSString.slice t (b - 1) b) = true then Pure.spacesStart t f (b - 1) else b := by
  rw [Pure.spacesStart]
  by_cases h1 : f < b <;> by_cases h2 : Pure.isSpace (JSString.slice t (b - 1) b) = true <;> simp [h1, h2]

theorem lastPieceFrom_eq (path : String) (i : Nat) (start : Int) :
    Pure.lastPieceFrom path i start = if i < path.length then (if JSString.slice path i (i + 2) = "::" then Pure.lastPieceFrom path (i + 2) (i + 2) else Pure.lastPieceFrom path (i + 1) start) else start := by
  rw [Pure.lastPieceFrom]
  by_cases h1 : i < path.length <;> simp [h1]

theorem contextFrom_lt (text : String) (i : Nat) (state : Int) (digits : String) (h : i < text.length) :
    Pure.contextFrom text i state digits =
      let c := JSString.slice text i (i + 1)
      let digit := Pure.digitOf c
      let space := Pure.isSpace c
      if state = 0 ∧ space then
        Pure.contextFrom text (i + 1) 0 digits
      else
        if state = 0 ∧ c = "/" then
          Pure.contextFrom text (i + 1) 1 digits
        else
          if state = 1 ∧ c = "*" then
            Pure.contextFrom text (i + 1) 2 digits
          else
            if state = 2 ∧ space then
              Pure.contextFrom text (i + 1) 2 digits
            else
              if state = 2 ∧ digit ≥ 0 then
                Pure.contextFrom text (i + 1) 3 digits
              else
                if state = 3 ∧ digit ≥ 0 then
                  Pure.contextFrom text (i + 1) 3 digits
                else
                  if state = 3 ∧ c = "#" then
                    Pure.contextFrom text (i + 1) 4 digits
                  else
                    if state = 4 ∧ digit ≥ 0 then
                      Pure.contextFrom text (i + 1) 5 c
                    else
                      if state = 5 ∧ digit ≥ 0 then
                        Pure.contextFrom text (i + 1) 5 (digits ++ c)
                      else
                        if state = 5 ∧ space then
                          Pure.contextFrom text (i + 1) 6 digits
                        else
                          if state = 5 ∧ c = "*" then
                            Pure.contextFrom text (i + 1) 7 digits
                          else
                            if state = 6 ∧ space then
                              Pure.contextFrom text (i + 1) 6 digits
                            else
                              if state = 6 ∧ c = "*" then
                                Pure.contextFrom text (i + 1) 7 digits
                              else
                                if state = 7 ∧ c = "/" then
                                  Pure.contextFrom text (i + 1) 8 digits
                                else
                                  if state = 8 ∧ space then
                                    Pure.contextFrom text (i + 1) 8 digits
                                  else
                                    if state = 8 ∧ c = "]" then
                                      digits
                                    else
                                      "" := by
  rw [Pure.contextFrom]; simp only [Nat.not_le.mpr h, ↓reduceIte]

theorem contextFrom_ge (text : String) (i : Nat) (state : Int) (digits : String) (h : ¬ i < text.length) :
    Pure.contextFrom text i state digits = "" := by
  rw [Pure.contextFrom]; simp [Nat.le_of_not_lt h]

theorem slice_toList_in (s : String) (a b : Int) (ha : 0 ≤ a) (hab : a ≤ b) (hb : b ≤ s.length) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  unfold JSString.slice
  have h1 : ¬ a < 0 := by omega
  have h2 : ¬ b < 0 := by omega
  have h3 : min (s.length : Int) a = a := by omega
  have h4 : min (s.length : Int) b = b := by omega
  simp only [h1, h2, ↓reduceIte, h3, h4, String.toList_ofList]

theorem slice_length_in (s : String) (a b : Int) (ha : 0 ≤ a) (hab : a ≤ b) (hb : b ≤ s.length) :
    ((JSString.slice s a b).length : Int) = b - a := by
  rw [← String.length_toList, slice_toList_in s a b ha hab hb]
  simp only [List.length_take, List.length_drop, String.length_toList]
  omega

theorem slice_slice_one (s : String) (a b : Int) (k : Nat) (ha : 0 ≤ a) (hab : a + k < b) (hb : b ≤ s.length) :
    JSString.slice (JSString.slice s a b) k (k + 1) = JSString.slice s (a + k) (a + k + 1) := by
  have hl := slice_length_in s a b ha (by omega) hb
  apply String.toList_inj.mp
  rw [slice_toList_in _ k (k + 1) (by omega) (by omega) (by omega), slice_toList_in s a b ha (by omega) hb,
    slice_toList_in s (a + k) (a + k + 1) (by omega) (by omega) (by omega)]
  simp only [List.drop_take, List.take_take, List.drop_drop]
  have e1 : (k + 1 : Int).toNat - (k : Int).toNat = 1 := by omega
  have e2 : (a + k + 1).toNat - (a + k).toNat = 1 := by omega
  have e3 : (a + k).toNat = a.toNat + k := by omega
  rw [e1, e2, e3]
  have e4 : min 1 (b.toNat - a.toNat - k) = 1 := by omega
  simp only [Int.toNat_natCast, e4]

theorem slice_all (s : String) (a b : Int) (P : String → Prop) (ha : 0 ≤ a) (hab : a ≤ b) (hb : b ≤ s.length)
    (hall : ∀ k : Nat, a ≤ k → (k : Int) < b → P (JSString.slice s k (k + 1))) :
    ∀ k < (JSString.slice s a b).length, P (JSString.slice (JSString.slice s a b) k (k + 1)) := by
  intro k hk
  have hl := slice_length_in s a b ha hab hb
  rw [slice_slice_one s a b k ha (by omega) hb]
  have h := hall (a + k).toNat (by omega) (by omega)
  have e : (((a + k).toNat : Nat) : Int) = a + k := by omega
  rw [e] at h
  exact h

theorem slice_append (s : String) (a b c : Int) (ha : 0 ≤ a) (hab : a ≤ b) (hbc : b ≤ c) (hc : c ≤ s.length) :
    JSString.slice s a b ++ JSString.slice s b c = JSString.slice s a c := by
  apply String.toList_inj.mp
  rw [String.toList_append, slice_toList_in s a b ha hab (by omega), slice_toList_in s b c (by omega) hbc hc,
    slice_toList_in s a c ha (by omega) hc]
  have e : c.toNat - a.toNat = (b.toNat - a.toNat) + (c.toNat - b.toNat) := by omega
  rw [e, List.take_add, List.drop_drop]
  have e2 : a.toNat + (b.toNat - a.toNat) = b.toNat := by omega
  rw [e2]

theorem slice_whole (s : String) : JSString.slice s 0 s.length = s := by
  apply String.toList_inj.mp
  rw [slice_toList_in s 0 s.length (by omega) (by omega) (by omega)]
  simp [String.length_toList]

theorem sorted_le (a : Array Int) (h : ∀ k : Nat, k + 1 < a.size → a[k]! ≤ a[k + 1]!) :
    ∀ (d j : Nat), j + d < a.size → a[j]! ≤ a[j + d]! := by
  intro d
  induction d with
  | zero => intro j _; exact le_refl _
  | succ d ih =>
    intro j hj
    have h1 := ih j (by omega)
    have h2 := h (j + d) (by omega)
    rw [show j + (d + 1) = j + d + 1 by omega]
    exact le_trans h1 h2

theorem countAtOrBefore_eq (starts : Array Int) (offset : Int) (a : Nat)
    (hlow : ∀ j : Nat, j < a → starts[j]! ≤ offset) (hhigh : ∀ j : Nat, a ≤ j → j < starts.size → offset < starts[j]!) :
    ∀ n : Nat, n ≤ starts.size → Pure.countAtOrBefore starts offset n = min (a : Int) n := by
  intro n
  induction n with
  | zero => intro _; rw [Pure.countAtOrBefore]; simp
  | succ n ih =>
    intro hn
    rw [Pure.countAtOrBefore]
    simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
    by_cases hna : n < a
    · rw [if_pos ⟨hn, hlow n hna⟩, ih (by omega)]; omega
    · have := hhigh n (by omega) (by omega)
      rw [if_neg (fun h => absurd h.2 (by omega)), ih (by omega)]; omega

/-- The goals the generator writes cast a `Nat` to an `Int` through `NatCast.natCast` itself, and a lemma's statement
through `Nat.cast`: one value that `omega` reads as two. Rewriting with this makes them one. -/
theorem natCast_int (n : Nat) : (NatCast.natCast n : Int) = (n : Int) := rfl

theorem push_lt (r : Array Int) (x : Int) (i : Nat) (h : i < r.size) : (r.push x)[i]! = r[i]! := by
  rw [getElem!_pos (r.push x) i (by simp; omega), getElem!_pos r i h]
  simp [Array.getElem_push, h]

theorem push_at (r : Array Int) (x : Int) (i : Nat) (h : i = r.size) : (r.push x)[i]! = x := by
  rw [getElem!_pos (r.push x) i (by simp; omega)]
  simp [Array.getElem_push, h]

theorem toNat_natCast (k : Nat) : ((k : Int)).toNat = k := by omega

theorem seg_slice (text p s q : String) (h : text = p ++ s ++ q) (i j : Int) (hi : 0 ≤ i) (hij : i ≤ j)
    (hj : j ≤ s.length) : JSString.slice text (↑p.length + i) (↑p.length + j) = JSString.slice s i j := by
  have hl : text.length = p.length + s.length + q.length := by rw [h]; simp [String.length_append]
  apply String.toList_inj.mp
  rw [slice_toList_in text _ _ (by omega) (by omega) (by omega), slice_toList_in s i j hi hij hj]
  rw [h, String.toList_append, String.toList_append]
  have hp : p.toList.length = p.length := String.length_toList
  have hs : s.toList.length = s.length := String.length_toList
  have e1 : (↑p.length + i).toNat = p.toList.length + i.toNat := by omega
  have e2 : (↑p.length + j).toNat - (p.toList.length + i.toNat) = j.toNat - i.toNat := by omega
  rw [e1, e2, List.append_assoc]
  have key : List.drop (p.toList.length + i.toNat) (p.toList ++ (s.toList ++ q.toList)) =
      List.drop i.toNat (s.toList ++ q.toList) := by
    rw [← List.drop_drop, List.drop_left]
  rw [key, List.drop_append_of_le_length (by omega), List.take_append_of_le_length (by simp; omega)]

theorem digitsEnd_all (s : String) : ∀ m i : Nat, s.length - i = m → Pure.digitsEnd s i = s.length →
    ∀ k : Nat, i ≤ k → k < s.length → 0 ≤ Pure.digitOf (JSString.slice s ↑k (↑k + 1)) := by
  intro m
  induction m with
  | zero => intro i hm _ k h1 h2; omega
  | succ m ih =>
    intro i hm he k h1 h2
    rw [digitsEnd_eq] at he
    by_cases hc : i < s.length ∧ 0 ≤ Pure.digitOf (JSString.slice s ↑i (↑i + 1))
    · rw [ite_eq_left hc] at he
      by_cases hk : k = i
      · subst hk; exact hc.2
      · exact ih (i + 1) (by omega) he k (by omega) h2
    · rw [ite_eq_right hc] at he; omega

theorem digitsEnd_of_all (s : String) : ∀ m i : Nat, s.length - i = m → i ≤ s.length →
    (∀ k : Nat, i ≤ k → k < s.length → 0 ≤ Pure.digitOf (JSString.slice s ↑k (↑k + 1))) →
    Pure.digitsEnd s i = s.length := by
  intro m
  induction m with
  | zero => intro i hm hi _; rw [digitsEnd_eq, ite_eq_right (by omega)]; omega
  | succ m ih =>
    intro i hm hi hall
    rw [digitsEnd_eq, ite_eq_left ⟨by omega, hall i (le_refl _) (by omega)⟩]
    exact ih (i + 1) (by omega) (by omega) (fun k h1 h2 => hall k (by omega) h2)

theorem allDigits_chars (s : String) (h : Pure.allDigits s = true) :
    0 < s.length ∧ ∀ k : Nat, k < s.length → 0 ≤ Pure.digitOf (JSString.slice s ↑k (↑k + 1)) := by
  simp only [Pure.allDigits, decide_eq_true_eq] at h
  refine ⟨h.1, fun k hk => digitsEnd_all s _ 0 rfl ?_ k (by omega) hk⟩
  omega

theorem allDigits_slice (text : String) (a b : Int) (ha : 0 ≤ a) (hab : a < b) (hb : b ≤ text.length)
    (h : ∀ k : Nat, a ≤ ↑k → ↑k < b → 0 ≤ Pure.digitOf (JSString.slice text ↑k (↑k + 1))) :
    Pure.allDigits (JSString.slice text a b) = true := by
  have hl := slice_length_in text a b ha (by omega) hb
  simp only [Pure.allDigits, decide_eq_true_eq]
  refine ⟨by omega, ?_⟩
  have := digitsEnd_of_all (JSString.slice text a b) _ 0 rfl (by omega)
    (fun k _ hk => slice_all text a b (fun c => 0 ≤ Pure.digitOf c) ha (by omega) hb h k hk)
  omega

theorem allDigits_of (s : String) (h0 : 0 < s.length)
    (h : ∀ k : Nat, k < s.length → 0 ≤ Pure.digitOf (JSString.slice s ↑k (↑k + 1))) : Pure.allDigits s = true := by
  simp only [Pure.allDigits, decide_eq_true_eq]
  exact ⟨h0, digitsEnd_of_all s _ 0 rfl (by omega) (fun k _ hk => h k hk)⟩

/-- What `digitRunStart` promises of `r`, for a run that ends at `to`. -/
def RunAt (text : String) (stop r : Int) : Prop :=
  0 ≤ r ∧ r ≤ stop ∧ (∀ k : Nat, r ≤ ↑k → ↑k < stop → 0 ≤ Pure.digitOf (JSString.slice text ↑k (↑k + 1))) ∧
    (r = 0 ∨ Pure.digitOf (JSString.slice text (r - 1) r) < 0)

theorem run_pin (text : String) (stop r s : Int) (hr : RunAt text stop r) (hs0 : 0 < s) (hst : s ≤ stop)
    (hsrun : ∀ k : Nat, s ≤ ↑k → ↑k < stop → 0 ≤ Pure.digitOf (JSString.slice text ↑k (↑k + 1)))
    (hsstop : Pure.digitOf (JSString.slice text (s - 1) s) < 0) : r = s := by
  obtain ⟨hr0, hrt, hrun, hstop⟩ := hr
  rcases lt_trichotomy r s with h | h | h
  · have h1 := hrun (s - 1).toNat (by omega) (by omega)
    rw [show (((s - 1).toNat : Nat) : Int) = s - 1 by omega, show s - 1 + 1 = s by omega] at h1
    omega
  · exact h
  · have h1 := hsrun (r - 1).toNat (by omega) (by omega)
    rw [show (((r - 1).toNat : Nat) : Int) = r - 1 by omega, show r - 1 + 1 = r by omega] at h1
    rcases hstop with h2 | h2 <;> omega

theorem seg_at (text p s q : String) (h : text = p ++ s ++ q) (lo hi i j : Int) (hi0 : 0 ≤ i) (hij : i ≤ j)
    (hj : j ≤ s.length) (hlo : lo = ↑p.length + i) (hhi : hi = ↑p.length + j) :
    JSString.slice text lo hi = JSString.slice s i j := by
  rw [hlo, hhi]; exact seg_slice text p s q h i j hi0 hij hj

theorem seg_char (text p s q : String) (h : text = p ++ s ++ q) (k : Nat) (h1 : ↑p.length ≤ (k : Int))
    (h2 : (k : Int) < ↑p.length + ↑s.length) :
    JSString.slice text ↑k (↑k + 1) = JSString.slice s ↑(k - p.length) (↑(k - p.length) + 1) :=
  seg_at text p s q h _ _ _ _ (by omega) (by omega) (by omega) (by omega) (by omega)

theorem seg_digits (text p s q : String) (h : text = p ++ s ++ q) (hs : Pure.allDigits s = true) (k : Nat)
    (h1 : ↑p.length ≤ (k : Int)) (h2 : (k : Int) < ↑p.length + ↑s.length) :
    0 ≤ Pure.digitOf (JSString.slice text ↑k (↑k + 1)) := by
  rw [seg_char text p s q h k h1 h2]
  exact (allDigits_chars s hs).2 _ (by omega)

set_option linter.unusedSimpArgs false in
theorem span_parts (text file a b c d x : String)
    (h : text = file ++ ":" ++ a ++ ":" ++ b ++ ": " ++ c ++ ":" ++ d ++ " (#" ++ x ++ ")")
    (hf : 0 < file.length) (hfl : ∀ k < file.length, ¬Pure.isLineEnd (JSString.slice file ↑k (↑k + 1)) = true)
    (ha : Pure.allDigits a = true) (hb : Pure.allDigits b = true) (hc : Pure.allDigits c = true)
    (hd : Pure.allDigits d = true) (hx : Pure.allDigits x = true) :
    ∃ E F L T C : Int,
      (text.length : Int) = C + x.length + 1 ∧ C = T + d.length + 3 ∧ T = L + c.length + 1 ∧
      L = F + b.length + 2 ∧ F = E + a.length + 1 ∧ E = file.length + 1 ∧ 0 < file.length ∧ 0 < a.length ∧
      0 < b.length ∧ 0 < c.length ∧ 0 < d.length ∧ 0 < x.length ∧
      JSString.slice text (↑text.length - 1) ↑text.length = ")" ∧
      (∀ r, RunAt text (↑text.length - 1) r → r = C) ∧ JSString.slice text (C - 3) C = " (#" ∧
      (∀ r, RunAt text (C - 3) r → r = T) ∧ JSString.slice text (T - 1) T = ":" ∧
      (∀ r, RunAt text (T - 1) r → r = L) ∧ JSString.slice text (L - 2) L = ": " ∧
      (∀ r, RunAt text (L - 2) r → r = F) ∧ JSString.slice text (F - 1) F = ":" ∧
      (∀ r, RunAt text (F - 1) r → r = E) ∧ JSString.slice text (E - 1) E = ":" ∧
      (∀ k : Nat, ↑k < E - 1 → ¬Pure.isLineEnd (JSString.slice text ↑k (↑k + 1)) = true) ∧
      JSString.slice text 0 (E - 1) = file ∧ JSString.slice text E (F - 1) = a ∧
      JSString.slice text F (L - 2) = b ∧ JSString.slice text L (T - 1) = c ∧ JSString.slice text T (C - 3) = d ∧
      JSString.slice text C (↑text.length - 1) = x := by
  have l1 : (":" : String).length = 1 := by decide
  have l2 : (": " : String).length = 2 := by decide
  have l3 : (" (#" : String).length = 3 := by decide
  have l4 : (")" : String).length = 1 := by decide
  have l5 : ("" : String).length = 0 := by decide
  have ha' := allDigits_chars a ha
  have hb' := allDigits_chars b hb
  have hc' := allDigits_chars c hc
  have hd' := allDigits_chars d hd
  have hx' := allDigits_chars x hx
  have hn : text.length = file.length + a.length + b.length + c.length + d.length + x.length + 9 := by
    rw [h]; simp only [String.length_append, l1, l2, l3, l4]; omega
  have s_file : text = ("") ++ file ++ (":" ++ a ++ ":" ++ b ++ ": " ++ c ++ ":" ++ d ++ " (#" ++ x ++ ")") := by rw [h]; try simp only [String.append_assoc, String.empty_append]
  have s_filel : ("").length = 0 := by simp only [String.length_append, l1, l2, l3, l5]
  have s_c1 : text = (file) ++ ":" ++ (a ++ ":" ++ b ++ ": " ++ c ++ ":" ++ d ++ " (#" ++ x ++ ")") := by rw [h]; try simp only [String.append_assoc]
  have s_c1l : (file).length = file.length := by simp only [String.length_append, l1, l2, l3, l5]
  have s_a : text = (file ++ ":") ++ a ++ (":" ++ b ++ ": " ++ c ++ ":" ++ d ++ " (#" ++ x ++ ")") := by rw [h]; try simp only [String.append_assoc]
  have s_al : (file ++ ":").length = file.length + 1 := by simp only [String.length_append, l1, l2, l3, l5]
  have s_c2 : text = (file ++ ":" ++ a) ++ ":" ++ (b ++ ": " ++ c ++ ":" ++ d ++ " (#" ++ x ++ ")") := by rw [h]; try simp only [String.append_assoc]
  have s_c2l : (file ++ ":" ++ a).length = file.length + 1 + a.length := by simp only [String.length_append, l1, l2, l3, l5]
  have s_b : text = (file ++ ":" ++ a ++ ":") ++ b ++ (": " ++ c ++ ":" ++ d ++ " (#" ++ x ++ ")") := by rw [h]; try simp only [String.append_assoc]
  have s_bl : (file ++ ":" ++ a ++ ":").length = file.length + 1 + a.length + 1 := by simp only [String.length_append, l1, l2, l3, l5]
  have s_cs : text = (file ++ ":" ++ a ++ ":" ++ b) ++ ": " ++ (c ++ ":" ++ d ++ " (#" ++ x ++ ")") := by rw [h]; try simp only [String.append_assoc]
  have s_csl : (file ++ ":" ++ a ++ ":" ++ b).length = file.length + 1 + a.length + 1 + b.length := by simp only [String.length_append, l1, l2, l3, l5]
  have s_c : text = (file ++ ":" ++ a ++ ":" ++ b ++ ": ") ++ c ++ (":" ++ d ++ " (#" ++ x ++ ")") := by rw [h]; try simp only [String.append_assoc]
  have s_cl : (file ++ ":" ++ a ++ ":" ++ b ++ ": ").length = file.length + 1 + a.length + 1 + b.length + 2 := by simp only [String.length_append, l1, l2, l3, l5]
  have s_c3 : text = (file ++ ":" ++ a ++ ":" ++ b ++ ": " ++ c) ++ ":" ++ (d ++ " (#" ++ x ++ ")") := by rw [h]; try simp only [String.append_assoc]
  have s_c3l : (file ++ ":" ++ a ++ ":" ++ b ++ ": " ++ c).length = file.length + 1 + a.length + 1 + b.length + 2 + c.length := by simp only [String.length_append, l1, l2, l3, l5]
  have s_d : text = (file ++ ":" ++ a ++ ":" ++ b ++ ": " ++ c ++ ":") ++ d ++ (" (#" ++ x ++ ")") := by rw [h]; try simp only [String.append_assoc]
  have s_dl : (file ++ ":" ++ a ++ ":" ++ b ++ ": " ++ c ++ ":").length = file.length + 1 + a.length + 1 + b.length + 2 + c.length + 1 := by simp only [String.length_append, l1, l2, l3, l5]
  have s_h : text = (file ++ ":" ++ a ++ ":" ++ b ++ ": " ++ c ++ ":" ++ d) ++ " (#" ++ (x ++ ")") := by rw [h]; try simp only [String.append_assoc]
  have s_hl : (file ++ ":" ++ a ++ ":" ++ b ++ ": " ++ c ++ ":" ++ d).length = file.length + 1 + a.length + 1 + b.length + 2 + c.length + 1 + d.length := by simp only [String.length_append, l1, l2, l3, l5]
  have s_x : text = (file ++ ":" ++ a ++ ":" ++ b ++ ": " ++ c ++ ":" ++ d ++ " (#") ++ x ++ (")") := by rw [h]; try simp only [String.append_assoc]
  have s_xl : (file ++ ":" ++ a ++ ":" ++ b ++ ": " ++ c ++ ":" ++ d ++ " (#").length = file.length + 1 + a.length + 1 + b.length + 2 + c.length + 1 + d.length + 3 := by simp only [String.length_append, l1, l2, l3, l5]
  have s_p : text = (file ++ ":" ++ a ++ ":" ++ b ++ ": " ++ c ++ ":" ++ d ++ " (#" ++ x) ++ ")" ++ ("") := by rw [h]; try simp only [String.append_assoc, String.append_empty]
  have s_pl : (file ++ ":" ++ a ++ ":" ++ b ++ ": " ++ c ++ ":" ++ d ++ " (#" ++ x).length = file.length + 1 + a.length + 1 + b.length + 2 + c.length + 1 + d.length + 3 + x.length := by simp only [String.length_append, l1, l2, l3, l5]
  refine ⟨↑file.length + 1, ↑file.length + 1 + ↑a.length + 1, ↑file.length + 1 + ↑a.length + 1 + ↑b.length + 2,
    ↑file.length + 1 + ↑a.length + 1 + ↑b.length + 2 + ↑c.length + 1,
    ↑file.length + 1 + ↑a.length + 1 + ↑b.length + 2 + ↑c.length + 1 + ↑d.length + 3,
    by omega, rfl, rfl, rfl, rfl, rfl, hf, ha'.1, hb'.1, hc'.1, hd'.1, hx'.1, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_⟩
  · rw [seg_at text _ ")" "" s_p _ _ 0 1 (by omega) (by omega) (by simp only [l4]; decide) (by omega) (by omega)]; decide
  · intro r hr
    exact run_pin text _ r _ hr (by omega) (by omega)
      (fun k h1 h2 => seg_digits text _ x _ s_x hx k (by omega) (by omega))
      (by rw [seg_at text _ " (#" _ s_h _ _ 2 3 (by omega) (by omega) (by simp only [l3]; omega) (by omega) (by omega)]; decide)
  · rw [seg_at text _ " (#" _ s_h _ _ 0 3 (by omega) (by omega) (by simp only [l3]; omega) (by omega) (by omega)]; decide
  · intro r hr
    exact run_pin text _ r _ hr (by omega) (by omega)
      (fun k h1 h2 => seg_digits text _ d _ s_d hd k (by omega) (by omega))
      (by rw [seg_at text _ ":" _ s_c3 _ _ 0 1 (by omega) (by omega) (by simp only [l1]; omega) (by omega) (by omega)]; decide)
  · rw [seg_at text _ ":" _ s_c3 _ _ 0 1 (by omega) (by omega) (by simp only [l1]; omega) (by omega) (by omega)]; decide
  · intro r hr
    exact run_pin text _ r _ hr (by omega) (by omega)
      (fun k h1 h2 => seg_digits text _ c _ s_c hc k (by omega) (by omega))
      (by rw [seg_at text _ ": " _ s_cs _ _ 1 2 (by omega) (by omega) (by simp only [l2]; omega) (by omega) (by omega)]; decide)
  · rw [seg_at text _ ": " _ s_cs _ _ 0 2 (by omega) (by omega) (by simp only [l2]; omega) (by omega) (by omega)]; decide
  · intro r hr
    exact run_pin text _ r _ hr (by omega) (by omega)
      (fun k h1 h2 => seg_digits text _ b _ s_b hb k (by omega) (by omega))
      (by rw [seg_at text _ ":" _ s_c2 _ _ 0 1 (by omega) (by omega) (by simp only [l1]; omega) (by omega) (by omega)]; decide)
  · rw [seg_at text _ ":" _ s_c2 _ _ 0 1 (by omega) (by omega) (by simp only [l1]; omega) (by omega) (by omega)]; decide
  · intro r hr
    exact run_pin text _ r _ hr (by omega) (by omega)
      (fun k h1 h2 => seg_digits text _ a _ s_a ha k (by omega) (by omega))
      (by rw [seg_at text _ ":" _ s_c1 _ _ 0 1 (by omega) (by omega) (by simp only [l1]; omega) (by omega) (by omega)]; decide)
  · rw [seg_at text _ ":" _ s_c1 _ _ 0 1 (by omega) (by omega) (by simp only [l1]; omega) (by omega) (by omega)]; decide
  · intro k hk
    rw [seg_char text "" file _ s_file k (by simp only [l5]; omega) (by simp only [l5]; omega)]
    simp only [l5, Nat.sub_zero]
    exact hfl k (by omega)
  · rw [seg_at text "" file _ s_file _ _ 0 file.length (by omega) (by omega) (by omega) (by simp only [l5]; omega) (by simp only [l5]; omega)]
    exact slice_whole file
  · rw [seg_at text _ a _ s_a _ _ 0 a.length (by omega) (by omega) (by omega) (by omega) (by omega)]; exact slice_whole a
  · rw [seg_at text _ b _ s_b _ _ 0 b.length (by omega) (by omega) (by omega) (by omega) (by omega)]; exact slice_whole b
  · rw [seg_at text _ c _ s_c _ _ 0 c.length (by omega) (by omega) (by omega) (by omega) (by omega)]; exact slice_whole c
  · rw [seg_at text _ d _ s_d _ _ 0 d.length (by omega) (by omega) (by omega) (by omega) (by omega)]; exact slice_whole d
  · rw [seg_at text _ x _ s_x _ _ 0 x.length (by omega) (by omega) (by omega) (by omega) (by omega)]; exact slice_whole x

end DeriveRules
