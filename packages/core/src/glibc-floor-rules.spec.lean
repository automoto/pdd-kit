import «glibc-floor-rules.types»

/-!
Lemmas for the proofs of `glibc-floor-rules.ts`:
- one step of `Pure.fieldFrom`, `Pure.fieldEnd`, `Pure.fieldStart` and `Pure.atLeastFrom`, which the loops in `readField`,
  `nextStart` and `glibcAtLeast` follow, as in `install-rules.spec.lean`;
- the order's facts `floorIndex` rests on: a version that reads at every field is at least itself, of two such versions
  one is at least the other, and the order is transitive for any strings, compared under one bound (`geB`), since past
  a string's length every field is 0;
- one step of `Pure.versionEndFrom` and `Pure.versionsFrom`, which the loops in `versionEndOf` and `glibcVersions`
  follow, and that a version read from readelf's text is digits and dots, so every field of it reads.
-/

namespace GlibcFloorRules

theorem fieldFrom_stop (s : String) (i : Nat) (acc : Int)
    (h : ¬ (i < s.length ∧ JSString.slice s i (i + 1) ≠ ".")) : Pure.fieldFrom s i acc = acc := by
  rw [Pure.fieldFrom]
  by_cases hi : i < s.length
  · have hd : JSString.slice s i (i + 1) = "." := by
      by_contra hne; exact h ⟨hi, hne⟩
    simp [show ¬ (i ≥ s.length) by omega, hd]
  · simp [show i ≥ s.length by omega]

theorem fieldFrom_bad (s : String) (i : Nat) (acc : Int) (hi : i < s.length)
    (hd : JSString.slice s i (i + 1) ≠ ".") (hb : Pure.digitValue (JSString.slice s i (i + 1)) < 0) :
    Pure.fieldFrom s i acc = -1 := by
  rw [Pure.fieldFrom]
  simp [show ¬ (i ≥ s.length) by omega, hd, hb]

theorem fieldFrom_digit (s : String) (i : Nat) (acc : Int) (hi : i < s.length)
    (hd : JSString.slice s i (i + 1) ≠ ".") (hb : ¬ Pure.digitValue (JSString.slice s i (i + 1)) < 0) :
    Pure.fieldFrom s i acc = Pure.fieldFrom s (i + 1) (acc * 10 + Pure.digitValue (JSString.slice s i (i + 1))) := by
  conv_lhs => rw [Pure.fieldFrom]
  simp [show ¬ (i ≥ s.length) by omega, hd, hb]

theorem fieldEnd_stop (s : String) (i : Nat) (hi : i ≤ s.length)
    (h : ¬ (i < s.length ∧ JSString.slice s i (i + 1) ≠ ".")) : Pure.fieldEnd s i = i := by
  rw [Pure.fieldEnd]
  by_cases hl : i < s.length
  · have hd : JSString.slice s i (i + 1) = "." := by
      by_contra hne; exact h ⟨hl, hne⟩
    simp [show ¬ (i ≥ s.length) by omega, hd]
  · simp [show i ≥ s.length by omega]; omega

theorem fieldEnd_step (s : String) (i : Nat) (hi : i < s.length) (hd : JSString.slice s i (i + 1) ≠ ".") :
    Pure.fieldEnd s i = Pure.fieldEnd s (i + 1) := by
  conv_lhs => rw [Pure.fieldEnd]
  simp [show ¬ (i ≥ s.length) by omega, hd]

theorem fieldStart_succ (s : String) (k : Nat) :
    Pure.fieldStart s (k + 1) =
      if Pure.fieldStart s k > s.length then Pure.fieldStart s k else Pure.fieldEnd s (Pure.fieldStart s k) + 1 := by
  conv_lhs => rw [Pure.fieldStart]
  simp

theorem fieldAt_eq (s : String) (k : Nat) :
    (if Pure.fieldStart s k > s.length then 0 else Pure.fieldFrom s (Pure.fieldStart s k) 0) = Pure.fieldAt s k := by
  unfold Pure.fieldAt
  rfl

theorem atLeastFrom_end (h n : String) (k : Nat) (hk : h.length + n.length < k) :
    Pure.atLeastFrom h n k = true := by
  rw [Pure.atLeastFrom]
  simp [hk]

theorem atLeastFrom_bad (h n : String) (k : Nat) (hk : k ≤ h.length + n.length)
    (hb : Pure.fieldAt h k < 0 ∨ Pure.fieldAt n k < 0) : Pure.atLeastFrom h n k = false := by
  rw [Pure.atLeastFrom]
  simp only [show ¬ (k > h.length + n.length) by omega, ↓reduceIte]
  simp [hb]

theorem atLeastFrom_diff (h n : String) (k : Nat) (hk : k ≤ h.length + n.length)
    (hg : ¬ (Pure.fieldAt h k < 0 ∨ Pure.fieldAt n k < 0)) (hd : Pure.fieldAt h k ≠ Pure.fieldAt n k) :
    Pure.atLeastFrom h n k = decide (Pure.fieldAt n k < Pure.fieldAt h k) := by
  rw [Pure.atLeastFrom]
  simp only [show ¬ (k > h.length + n.length) by omega, ↓reduceIte]
  simp [hg, hd]

theorem atLeastFrom_same (h n : String) (k : Nat) (hk : k ≤ h.length + n.length)
    (hg : ¬ (Pure.fieldAt h k < 0 ∨ Pure.fieldAt n k < 0)) (he : Pure.fieldAt h k = Pure.fieldAt n k) :
    Pure.atLeastFrom h n k = Pure.atLeastFrom h n (k + 1) := by
  conv_lhs => rw [Pure.atLeastFrom]
  have hn : ¬ Pure.fieldAt n k < 0 := fun hlt => hg (Or.inr hlt)
  simp only [show ¬ (k > h.length + n.length) by omega, ↓reduceIte]
  simp [he, hn]


theorem digitValue_nonneg (c : String) (h : Pure.isDigit c = true) : 0 ≤ Pure.digitValue c := by
  simp only [Pure.isDigit, decide_eq_true_eq] at h
  rcases h with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp [Pure.digitValue]

theorem readableFrom_step (s : String) (k : Nat) (h : Pure.readableFrom s k = true) (hk : k < s.length) :
    (Pure.isDigit (JSString.slice s k (k + 1)) = true ∨ JSString.slice s k (k + 1) = ".") ∧ Pure.readableFrom s (k + 1) = true := by
  rw [Pure.readableFrom] at h
  simp only [show ¬ (k ≥ s.length) by omega, ↓reduceIte] at h
  by_cases hc : Pure.isDigit (JSString.slice s k (k + 1)) = true ∨ JSString.slice s k (k + 1) = "."
  · have hn : ¬ (¬ Pure.isDigit (JSString.slice s k (k + 1)) = true ∧ JSString.slice s k (k + 1) ≠ ".") := by tauto
    simp only [hn, ↓reduceIte] at h
    exact ⟨hc, h⟩
  · have hn : (¬ Pure.isDigit (JSString.slice s k (k + 1)) = true ∧ JSString.slice s k (k + 1) ≠ ".") := by tauto
    simp [hn] at h

theorem readableFrom_mono (s : String) (k j : Nat) (h : Pure.readableFrom s k = true) (hk : k ≤ j) :
    Pure.readableFrom s j = true := by
  induction j, hk using Nat.le_induction with
  | base => exact h
  | succ n _ ih =>
    by_cases hn : n < s.length
    · exact (readableFrom_step s n ih hn).2
    · rw [Pure.readableFrom]; simp [show n + 1 ≥ s.length by omega]

theorem fieldFrom_nonneg (s : String) (i : Nat) (acc : Int) (hr : Pure.readableFrom s i = true) (ha : 0 ≤ acc) :
    0 ≤ Pure.fieldFrom s i acc := by
  by_cases hi : i < s.length
  · by_cases hd : JSString.slice s i (i + 1) = "."
    · rw [fieldFrom_stop s i acc (by tauto)]; exact ha
    · obtain ⟨hc, hr1⟩ := readableFrom_step s i hr hi
      have hdig : Pure.isDigit (JSString.slice s i (i + 1)) = true := by tauto
      have hv := digitValue_nonneg _ hdig
      rw [fieldFrom_digit s i acc hi hd (by omega)]
      exact fieldFrom_nonneg s (i + 1) _ hr1 (by omega)
  · rw [fieldFrom_stop s i acc (by tauto)]; exact ha
termination_by s.length - i

theorem fieldEnd_ge (s : String) (i : Nat) (hi : i ≤ s.length) : i ≤ Pure.fieldEnd s i := by
  by_cases h : i < s.length ∧ JSString.slice s i (i + 1) ≠ "."
  · rw [fieldEnd_step s i h.1 h.2]
    have := fieldEnd_ge s (i + 1) (by omega)
    omega
  · rw [fieldEnd_stop s i hi h]
termination_by s.length - i

theorem fieldStart_ge (s : String) (k : Nat) : k ≤ Pure.fieldStart s k ∨ s.length < Pure.fieldStart s k := by
  induction k with
  | zero => left; simp
  | succ n ih =>
    rw [fieldStart_succ]
    split
    · right; omega
    · left
      have := fieldEnd_ge s (Pure.fieldStart s n) (by omega)
      omega

theorem fieldAt_past (s : String) (k : Nat) (hk : s.length < k) : Pure.fieldAt s k = 0 := by
  rw [← fieldAt_eq]
  have := fieldStart_ge s k
  simp [show Pure.fieldStart s k > s.length by omega]

theorem fieldAt_nonneg (s : String) (k : Nat) (hr : Pure.readableFrom s 0 = true) : 0 ≤ Pure.fieldAt s k := by
  rw [← fieldAt_eq]
  split
  · omega
  · exact fieldFrom_nonneg s _ 0 (readableFrom_mono s 0 _ hr (by omega)) (by omega)

/-- `Pure.atLeastFrom`'s comparison with the bound `M` in place of the two lengths: past both, every field is 0. -/
def geB (a b : String) (M k : Nat) : Bool :=
  if k > M then true
  else if Pure.fieldAt a k < 0 ∨ Pure.fieldAt b k < 0 then false
  else if Pure.fieldAt a k ≠ Pure.fieldAt b k then decide (Pure.fieldAt b k < Pure.fieldAt a k)
  else geB a b M (k + 1)
termination_by M + 1 - k

theorem atLeastFrom_geB (a b : String) (M k : Nat) (hM : a.length + b.length ≤ M) :
    Pure.atLeastFrom a b k = geB a b M k := by
  by_cases hk : k > M
  · rw [atLeastFrom_end a b k (by omega), geB]; simp [hk]
  · by_cases hk2 : k > a.length + b.length
    · rw [atLeastFrom_end a b k hk2, geB]
      have ha : Pure.fieldAt a k = 0 := fieldAt_past a k (by omega)
      have hb : Pure.fieldAt b k = 0 := fieldAt_past b k (by omega)
      simp only [hk, ha, hb, ↓reduceIte]
      have := atLeastFrom_geB a b M (k + 1) hM
      rw [atLeastFrom_end a b (k + 1) (by omega)] at this
      simp [← this]
    · rw [Pure.atLeastFrom, geB]
      simp only [show ¬ k > a.length + b.length by omega, hk, ↓reduceIte]
      rw [atLeastFrom_geB a b M (k + 1) hM]
termination_by M + 1 - k

theorem geB_trans (a b c : String) (M k : Nat) (h1 : geB a b M k = true) (h2 : geB b c M k = true) :
    geB a c M k = true := by
  rw [geB] at h1 h2 ⊢
  by_cases hk : k > M
  · simp [hk]
  · simp only [hk, ↓reduceIte] at h1 h2 ⊢
    have ih := fun h1 h2 => geB_trans a b c M (k + 1) h1 h2
    generalize Pure.fieldAt a k = x at *
    generalize Pure.fieldAt b k = y at *
    generalize Pure.fieldAt c k = z at *
    split_ifs at h1 h2 ⊢ <;> first | rfl | exact ih h1 h2 | (simp at *; omega)
termination_by M + 1 - k

theorem atLeastFrom_trans (a b c : String) (h1 : Pure.atLeastFrom a b 0 = true) (h2 : Pure.atLeastFrom b c 0 = true) :
    Pure.atLeastFrom a c 0 = true := by
  rw [atLeastFrom_geB a b (a.length + b.length + c.length) 0 (by omega)] at h1
  rw [atLeastFrom_geB b c (a.length + b.length + c.length) 0 (by omega)] at h2
  rw [atLeastFrom_geB a c (a.length + b.length + c.length) 0 (by omega)]
  exact geB_trans a b c _ 0 h1 h2

theorem atLeastFrom_refl (a : String) (k : Nat) (hr : Pure.readableFrom a 0 = true) : Pure.atLeastFrom a a k = true := by
  by_cases hk : k > a.length + a.length
  · exact atLeastFrom_end a a k hk
  · have hx := fieldAt_nonneg a k hr
    rw [atLeastFrom_same a a k (by omega) (by omega) rfl]
    exact atLeastFrom_refl a (k + 1) hr
termination_by a.length + a.length + 1 - k

theorem atLeastFrom_total (a b : String) (k : Nat) (ha : Pure.readableFrom a 0 = true) (hb : Pure.readableFrom b 0 = true) :
    Pure.atLeastFrom a b k = true ∨ Pure.atLeastFrom b a k = true := by
  by_cases hk : k > a.length + b.length
  · exact Or.inl (atLeastFrom_end a b k hk)
  · have hx := fieldAt_nonneg a k ha
    have hy := fieldAt_nonneg b k hb
    by_cases he : Pure.fieldAt a k = Pure.fieldAt b k
    · rw [atLeastFrom_same a b k (by omega) (by omega) he, atLeastFrom_same b a k (by omega) (by omega) he.symm]
      exact atLeastFrom_total a b (k + 1) ha hb
    · rw [atLeastFrom_diff a b k (by omega) (by omega) he, atLeastFrom_diff b a k (by omega) (by omega) (Ne.symm he)]
      simp; omega
termination_by a.length + b.length + 1 - k

theorem slice_past (s : String) (i : Nat) (h : s.length ≤ i) : JSString.slice s i (i + 1) = "" := by
  unfold JSString.slice
  simp
  omega

theorem slice_toList (s : String) (p e : Nat) (h1 : p ≤ e) (h2 : e ≤ s.length) :
    (JSString.slice s p e).toList = (s.toList.drop p).take (e - p) := by
  unfold JSString.slice
  simp
  have hp0 : ¬ ((p : Int) < 0) := by omega
  have he0 : ¬ ((e : Int) < 0) := by omega
  have hp : min (s.length : Int) p = p := by omega
  have he : min (s.length : Int) e = e := by omega
  simp only [hp0, he0, ↓reduceIte, hp, he, Int.toNat_natCast]

theorem slice_length (s : String) (p e : Nat) (h1 : p ≤ e) (h2 : e ≤ s.length) :
    (JSString.slice s p e).length = e - p := by
  rw [← String.length_toList, slice_toList s p e h1 h2]
  simp [String.length_toList]
  omega

theorem slice_slice (s : String) (p e j : Nat) (h1 : p ≤ e) (h2 : e ≤ s.length) (hj : j < e - p) :
    JSString.slice (JSString.slice s p e) j (j + 1) = JSString.slice s (p + j) (p + j + 1) := by
  have hl := slice_length s p e h1 h2
  have ht := slice_toList s p e h1 h2
  apply String.toList_injective
  rw [show ((j : Int) + 1) = ((j + 1 : Nat) : Int) by omega, show ((p : Int) + (j : Int)) = ((p + j : Nat) : Int) by omega,
    show ((p + j : Nat) : Int) + 1 = ((p + j + 1 : Nat) : Int) by omega]
  rw [slice_toList _ j (j + 1) (by omega) (by omega), slice_toList s (p + j) (p + j + 1) (by omega) (by omega), ht]
  simp [List.drop_take, List.take_take, List.drop_drop]
  omega

theorem readableFrom_of (t : String) (k : Nat)
    (h : ∀ j, k ≤ j → j < t.length → Pure.isDigit (JSString.slice t j (j + 1)) = true ∨ JSString.slice t j (j + 1) = ".") :
    Pure.readableFrom t k = true := by
  rw [Pure.readableFrom]
  by_cases hk : k ≥ t.length
  · simp [hk]
  · have hc := h k (by omega) (by omega)
    have hn : ¬ (¬ Pure.isDigit (JSString.slice t k (k + 1)) = true ∧ JSString.slice t k (k + 1) ≠ ".") := by tauto
    simp only [hk, hn, ↓reduceIte]
    exact readableFrom_of t (k + 1) (fun j hj hl => h j (by omega) hl)
termination_by t.length - k

theorem vef_digit (s : String) (i f q : Nat) (g : Bool) (hi : i < s.length)
    (hd : Pure.isDigit (JSString.slice s i (i + 1)) = true) :
    Pure.versionEndFrom s i f q g = Pure.versionEndFrom s (i + 1) f q g := by
  conv_lhs => rw [Pure.versionEndFrom]
  simp [hi, hd]

theorem vef_more (s : String) (i f q : Nat) (g : Bool)
    (h1 : i + 1 < s.length) (h2 : JSString.slice s i (i + 1) = ".") (h3 : Pure.isDigit (JSString.slice s (i + 1) (i + 2)) = true) :
    Pure.versionEndFrom s i f q g = if g then Pure.versionEndFrom s (i + 1) f i true else Pure.versionEndFrom s (i + 1) i i true := by
  have hdot : Pure.isDigit "." = false := by decide
  conv_lhs => rw [Pure.versionEndFrom]
  cases g <;> simp [hdot, h1, h2, h3]

theorem vef_stop (s : String) (i f q : Nat) (g : Bool) (hd : ¬ (i < s.length ∧ Pure.isDigit (JSString.slice s i (i + 1)) = true))
    (hm : ¬ (i + 1 < s.length ∧ JSString.slice s i (i + 1) = "." ∧ Pure.isDigit (JSString.slice s (i + 1) (i + 2)) = true)) :
    Pure.versionEndFrom s i f q g =
      if g then (if Pure.isWordChar (JSString.slice s i (i + 1)) then (if q > f then (q : Int) else -1) else (i : Int)) else -1 := by
  rw [Pure.versionEndFrom]
  simp only [hd, hm, ↓reduceIte]
  cases g <;> simp
  cases Pure.isWordChar (JSString.slice s i (i + 1)) <;> simp

theorem vef_end (s : String) (i f q : Nat) (g : Bool) (hi : s.length ≤ i) :
    Pure.versionEndFrom s i f q g = if g then (i : Int) else -1 := by
  rw [vef_stop s i f q g (by omega) (by omega), slice_past s i hi]
  have : Pure.isWordChar "" = false := by simp [Pure.isWordChar]
  simp [this]

theorem vef_range (s : String) (p i f q : Nat) (g : Bool) (hpi : p + 1 ≤ i) (hi : i ≤ s.length)
    (hc : ∀ j, p ≤ j → j < i → Pure.isDigit (JSString.slice s j (j + 1)) = true ∨ JSString.slice s j (j + 1) = ".")
    (hg : g = true → p + 1 ≤ q ∧ q ≤ i) (hr : 0 ≤ Pure.versionEndFrom s i f q g) :
    (p : Int) < Pure.versionEndFrom s i f q g ∧ Pure.versionEndFrom s i f q g ≤ s.length ∧
      ∀ j : Nat, p ≤ j → (j : Int) < Pure.versionEndFrom s i f q g →
        Pure.isDigit (JSString.slice s j (j + 1)) = true ∨ JSString.slice s j (j + 1) = "." := by
  by_cases hd : i < s.length ∧ Pure.isDigit (JSString.slice s i (i + 1)) = true
  · rw [vef_digit s i f q g hd.1 hd.2] at hr ⊢
    exact vef_range s p (i + 1) f q g (by omega) (by omega)
      (fun j h1 h2 => if hj : j < i then hc j h1 hj else by rw [show j = i by omega]; exact Or.inl hd.2)
      (fun h => ⟨(hg h).1, by have := (hg h).2; omega⟩) hr
  · by_cases hm : i + 1 < s.length ∧ JSString.slice s i (i + 1) = "." ∧ Pure.isDigit (JSString.slice s (i + 1) (i + 2)) = true
    · have hnd : Pure.isDigit (JSString.slice s i (i + 1)) = false := by
        cases h : Pure.isDigit (JSString.slice s i (i + 1)) with
        | false => rfl
        | true => exact absurd ⟨by omega, h⟩ hd
      have hc' : ∀ j, p ≤ j → j < i + 1 → Pure.isDigit (JSString.slice s j (j + 1)) = true ∨ JSString.slice s j (j + 1) = "." :=
        fun j h1 h2 => if hj : j < i then hc j h1 hj else by rw [show j = i by omega]; exact Or.inr hm.2.1
      rw [vef_more s i f q g hm.1 hm.2.1 hm.2.2] at hr ⊢
      cases g
      · exact vef_range s p (i + 1) i i true (by omega) (by omega) hc' (fun _ => ⟨by omega, by omega⟩) hr
      · exact vef_range s p (i + 1) f i true (by omega) (by omega) hc' (fun _ => ⟨by omega, by omega⟩) hr
    · rw [vef_stop s i f q g hd hm] at hr ⊢
      cases g
      · simp at hr
      · have hq := hg rfl
        by_cases hw : Pure.isWordChar (JSString.slice s i (i + 1)) = true
        · by_cases hf : q > f
          · simp only [hw, hf, ↓reduceIte]
            exact ⟨by omega, by omega, fun j h1 h2 => hc j h1 (by omega)⟩
          · simp [hw, hf] at hr
        · have hw' : Pure.isWordChar (JSString.slice s i (i + 1)) = false := by simpa using hw
          simp only [hw', Bool.false_eq_true, ↓reduceIte]
          exact ⟨by omega, by omega, fun j h1 h2 => hc j h1 (by omega)⟩
termination_by s.length - i

theorem versionEnd_range (s : String) (p : Nat) (hr : 0 ≤ Pure.versionEnd s p) :
    (p : Int) < Pure.versionEnd s p ∧ Pure.versionEnd s p ≤ s.length ∧
      ∀ j : Nat, p ≤ j → (j : Int) < Pure.versionEnd s p →
        Pure.isDigit (JSString.slice s j (j + 1)) = true ∨ JSString.slice s j (j + 1) = "." := by
  unfold Pure.versionEnd at hr ⊢
  by_cases hd : p < s.length ∧ Pure.isDigit (JSString.slice s p (p + 1)) = true
  · simp only [hd, and_self, ↓reduceIte] at hr ⊢
    rw [vef_digit s p 0 0 false hd.1 hd.2] at hr ⊢
    exact vef_range s p (p + 1) 0 0 false (by omega) (by omega)
      (fun j h1 h2 => by rw [show j = p by omega]; exact Or.inl hd.2) (by simp) hr
  · simp [hd] at hr

theorem versionsFrom_step (text : String) (i : Nat) (hi : i < text.length) :
    Pure.versionsFrom text i =
      if JSString.slice text i (i + 12) = "Name: GLIBC_" ∧ 0 ≤ Pure.versionEnd text (i + 12) then
        #[JSString.slice text (i + 12) (Pure.versionEnd text (i + 12))] ++ Pure.versionsFrom text (i + 1)
      else Pure.versionsFrom text (i + 1) := by
  conv_lhs => rw [Pure.versionsFrom]
  simp [show ¬ i ≥ text.length by omega]

theorem version_readable (s : String) (p : Nat) (hr : 0 ≤ Pure.versionEnd s p) :
    Pure.readableFrom (JSString.slice s p (Pure.versionEnd s p)) 0 = true ∧ JSString.slice s p (Pure.versionEnd s p) ≠ "" := by
  obtain ⟨h1, h2, h3⟩ := versionEnd_range s p hr
  obtain ⟨e, he⟩ : ∃ e : Nat, Pure.versionEnd s p = e := ⟨_, (Int.toNat_of_nonneg hr).symm⟩
  rw [he] at h1 h2 h3 ⊢
  have hpe : p < e := by omega
  have hes : e ≤ s.length := by omega
  have hl := slice_length s p e (by omega) hes
  constructor
  · apply readableFrom_of
    intro j _ hj
    rw [hl] at hj
    rw [slice_slice s p e j (by omega) hes hj]
    have := h3 (p + j) (by omega) (by omega)
    push_cast at this
    exact this
  · intro h
    rw [h] at hl
    simp at hl
    omega

theorem push_lt (a : Array String) (x : String) (k : Nat) (hk : k < a.size) : (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k hk, Array.getElem_push_lt hk]

theorem push_eq (a : Array String) (x : String) : (a.push x)[a.size]! = x := by
  simp

end GlibcFloorRules
