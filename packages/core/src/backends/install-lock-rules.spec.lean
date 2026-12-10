import «install-lock-rules.types»
import LemmaScript.JSString

/-! Facts the proofs of the install lock's rules need: what `slice` reads from a string and from joined strings, where
the run of decimal digits that starts a record ends, and that reading the digits `decimal` writes gives the number back. -/

namespace InstallLockRules

theorem toList_slice (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  simp only [JSString.slice, String.toList_ofList, show ¬a < 0 by omega, show ¬b < 0 by omega, ↓reduceIte]
  have hl : s.toList.length = s.length := String.length_toList
  by_cases h : a ≤ s.length
  · rw [show (min (s.length : Int) a).toNat = a.toNat by omega, List.take_eq_take_iff, List.length_drop]
    omega
  · rw [List.drop_of_length_le (l := s.toList) (by omega), List.drop_of_length_le (l := s.toList) (by omega)]
    simp

theorem slice_eq_iff (s : String) (a b : Int) (t : String) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    JSString.slice s a b = t ↔ (s.toList.drop a.toNat).take (b.toNat - a.toNat) = t.toList := by
  rw [← String.toList_inj, toList_slice s a b ha hb]

/-- The character at index `k` of `s`, as a one-character string. -/
theorem slice_one (s : String) (k : Nat) (hk : k < s.length) :
    JSString.slice s (k : Int) ((k : Int) + 1) = String.singleton (s.toList[k]'(by rw [String.length_toList]; exact hk)) := by
  rw [slice_eq_iff _ _ _ _ (by omega) (by omega)]
  have hk' : k < s.toList.length := by rw [String.length_toList]; exact hk
  have e : ((k : Int) + 1).toNat - (k : Int).toNat = 1 := by omega
  rw [e, Int.toNat_natCast, List.drop_eq_getElem_cons hk', List.take_succ_cons, List.take_zero]
  simp only [String.toList_singleton]

/-! The job name's form, read one character at a time. -/

theorem jobNameFrom_end (name : String) (p : Nat) (part count : Int) (h : name.length ≤ p) :
    Pure.jobNameFrom name p part count = decide (part = 2 ∧ count = 16) := by
  rw [Pure.jobNameFrom]
  simp [show p ≥ name.length by omega]

theorem jobNameFrom_hex (name : String) (p : Nat) (part count : Int) (h : p < name.length)
    (hc : Pure.isHexDigit (JSString.slice name (p : Int) ((p : Int) + 1)) = true) :
    Pure.jobNameFrom name p part count = (!decide (part = 2 ∧ count = 16) && Pure.jobNameFrom name (p + 1) part (count + 1)) := by
  conv => lhs; rw [Pure.jobNameFrom]
  simp [show ¬p ≥ name.length by omega, hc]

theorem jobNameFrom_other (name : String) (p : Nat) (part count : Int) (h : p < name.length)
    (hc : Pure.isHexDigit (JSString.slice name (p : Int) ((p : Int) + 1)) = false) :
    Pure.jobNameFrom name p part count =
      (decide (JSString.slice name (p : Int) ((p : Int) + 1) = "-" ∧ part < 2 ∧ 0 < count) && Pure.jobNameFrom name (p + 1) (part + 1) 0) := by
  conv => lhs; rw [Pure.jobNameFrom]
  simp [show ¬p ≥ name.length by omega, hc, Bool.and_assoc]

theorem slice_prefix_length (s t : String) (n : Nat) (h : JSString.slice s 0 (n : Int) = t) (ht : t.length = n) :
    n ≤ s.length := by
  rw [slice_eq_iff _ _ _ _ (by omega) (by omega)] at h
  have := congrArg List.length h
  simp only [List.length_take, List.length_drop, Int.toNat_zero, Nat.sub_zero, Int.toNat_natCast, String.length_toList] at this
  omega

theorem isHexDigit_dash : Pure.isHexDigit "-" = false := by decide

theorem jobNamePrefix_length : ("Local\\pdd-kit-install-" : String).length = 22 := by decide

/-! Decimal digits. -/

theorem indexOf_digit (c : Char) (h1 : 48 ≤ c.toNat) (h2 : c.toNat ≤ 57) :
    JSString.indexOf "0123456789" (String.singleton c) = ((c.toNat - 48 : Nat) : Int) := by
  have hc : c = Char.ofNat c.toNat := (Char.ofNat_toNat c).symm
  generalize hk : c.toNat = k at *
  subst hc
  have : k = 48 ∨ k = 49 ∨ k = 50 ∨ k = 51 ∨ k = 52 ∨ k = 53 ∨ k = 54 ∨ k = 55 ∨ k = 56 ∨ k = 57 := by omega
  rcases this with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> decide

theorem digit_bounds (n : Nat) : ∀ c ∈ (Nat.repr n).toList, 48 ≤ c.toNat ∧ c.toNat ≤ 57 := by
  intro c hc
  rw [Nat.toList_repr] at hc
  exact Char.isDigit_iff_toNat.mp (Nat.isDigit_of_mem_toDigits (by decide) (by decide) hc)

theorem isDigit_of_bounds (c : Char) (h1 : 48 ≤ c.toNat) (h2 : c.toNat ≤ 57) : Pure.isDigit (String.singleton c) = true := by
  unfold Pure.isDigit
  rw [indexOf_digit c h1 h2]
  have : String.singleton c ≠ "" := by
    intro h
    have := congrArg String.length h
    simp at this
  simp [this]

theorem isDigit_space : Pure.isDigit " " = false := by decide

theorem digitsValueFrom_digits (s : String) (hs : ∀ c ∈ s.toList, 48 ≤ c.toNat ∧ c.toNat ≤ 57) :
    ∀ k i (acc : Nat), s.length - i = k → Pure.digitsValueFrom s i acc = (Nat.ofDigitChars 10 (s.toList.drop i) acc : Int) := by
  intro k
  induction k with
  | zero =>
    intro i acc hk
    rw [Pure.digitsValueFrom]
    have : s.length ≤ i := by omega
    simp only [this, ↓reduceIte]
    rw [List.drop_of_length_le (by rw [String.length_toList]; exact this)]
    simp
  | succ k ih =>
    intro i acc hk
    have hi : i < s.length := by omega
    have hi' : i < s.toList.length := by rw [String.length_toList]; exact hi
    rw [Pure.digitsValueFrom]
    simp only [show ¬ (i ≥ s.length) by omega, ↓reduceIte]
    have hc := hs _ (List.getElem_mem hi')
    rw [slice_one s i hi, indexOf_digit _ hc.1 hc.2]
    rw [List.drop_eq_getElem_cons hi', Nat.ofDigitChars_cons]
    have := ih (i + 1) (10 * acc + (s.toList[i].toNat - '0'.toNat)) (by omega)
    rw [show (('0' : Char).toNat) = 48 by rfl] at this ⊢
    rw [← this]
    congr 1
    push_cast
    omega

theorem decimal_of_nonneg (n : Int) (h : 0 ≤ n) : Pure.decimal n = Nat.repr n.toNat := by
  unfold Pure.decimal
  obtain ⟨m, rfl⟩ := Int.eq_ofNat_of_zero_le h
  simp [Int.toNat_natCast]
  rfl

theorem digitsValue_decimal (n : Nat) : Pure.digitsValueFrom (Pure.decimal n) 0 0 = n := by
  rw [decimal_of_nonneg n (by omega), Int.toNat_natCast]
  have := digitsValueFrom_digits _ (digit_bounds n) _ 0 0 rfl
  simp only [Nat.cast_zero, List.drop_zero, Nat.toList_repr, Nat.ofDigitChars_ten_toDigits] at this
  exact this

theorem decimal_length (n : Nat) (h : n ≤ 4294967295) : 1 ≤ (Pure.decimal n).length ∧ (Pure.decimal n).length ≤ 10 := by
  rw [decimal_of_nonneg n (by omega), Int.toNat_natCast]
  refine ⟨Nat.length_repr_pos, (Nat.length_repr_le_iff (by decide)).mpr ?_⟩
  omega

theorem decimal_digits (n : Nat) : ∀ c ∈ (Pure.decimal n).toList, 48 ≤ c.toNat ∧ c.toNat ≤ 57 := by
  rw [decimal_of_nonneg n (by omega), Int.toNat_natCast]
  exact digit_bounds n

/-! What `slice` reads from a record of the form an install writes, `d ++ " " ++ n ++ "\n"`. -/

theorem record_toList (d n : String) : (d ++ " " ++ n ++ "\n").toList = d.toList ++ ' ' :: (n.toList ++ ['\n']) := by
  simp [String.toList_append]

theorem record_length (d n : String) : (d ++ " " ++ n ++ "\n").length = d.length + n.length + 2 := by
  have h1 : (" " : String).length = 1 := by decide
  have h2 : ("\n" : String).length = 1 := by decide
  simp only [String.length_append, h1, h2]; omega

theorem record_digits (d n : String) : JSString.slice (d ++ " " ++ n ++ "\n") 0 (d.length : Int) = d := by
  rw [slice_eq_iff _ _ _ _ (by omega) (by omega), record_toList]
  simp only [Int.toNat_zero, List.drop_zero, Nat.sub_zero, Int.toNat_natCast]
  rw [List.take_left' (by simp [String.length_toList])]

theorem record_space (d n : String) : JSString.slice (d ++ " " ++ n ++ "\n") (d.length : Int) ((d.length : Int) + 1) = " " := by
  rw [slice_eq_iff _ _ _ _ (by omega) (by omega), record_toList]
  rw [show ((d.length : Int) + 1).toNat - (d.length : Int).toNat = 1 by omega, Int.toNat_natCast,
    List.drop_left' (by simp [String.length_toList])]
  simp

theorem record_name (d n : String) :
    JSString.slice (d ++ " " ++ n ++ "\n") ((d.length : Int) + 1) (((d ++ " " ++ n ++ "\n").length : Int) - 1) = n := by
  rw [slice_eq_iff _ _ _ _ (by omega) (by rw [record_length]; omega), record_toList, record_length]
  rw [show ((d.length : Int) + 1).toNat = d.length + 1 by omega,
    show (((d.length + n.length + 2 : Nat) : Int) - 1).toNat - (d.length + 1) = n.length by omega]
  have : d.toList ++ ' ' :: (n.toList ++ ['\n']) = (d.toList ++ [' ']) ++ (n.toList ++ ['\n']) := by simp
  rw [this, List.drop_left' (by simp [String.length_toList]), List.take_left' (by simp [String.length_toList])]

theorem record_newline (d n : String) :
    JSString.slice (d ++ " " ++ n ++ "\n") (((d ++ " " ++ n ++ "\n").length : Int) - 1) ((d ++ " " ++ n ++ "\n").length : Int) = "\n" := by
  rw [slice_eq_iff _ _ _ _ (by rw [record_length]; omega) (by omega), record_toList, record_length]
  rw [show (((d.length + n.length + 2 : Nat) : Int) - 1).toNat = d.length + n.length + 1 by omega, Int.toNat_natCast,
    show d.length + n.length + 2 - (d.length + n.length + 1) = 1 by omega]
  have : d.toList ++ ' ' :: (n.toList ++ ['\n']) = (d.toList ++ ' ' :: n.toList) ++ ['\n'] := by simp
  rw [this, List.drop_left' (by simp [String.length_toList]; omega)]
  simp

theorem record_char (d n : String) (k : Nat) (hk : k < d.length) :
    JSString.slice (d ++ " " ++ n ++ "\n") (k : Int) ((k : Int) + 1) = String.singleton (d.toList[k]'(by rw [String.length_toList]; exact hk)) := by
  rw [slice_one _ k (by rw [record_length]; omega)]
  congr 1
  simp only [record_toList]
  rw [List.getElem_append_left]

/-- Where the run of digits that starts a record of the form an install writes ends: at its space. -/
theorem digits_end (d n : String) (a : Int) (hd : ∀ c ∈ d.toList, 48 ≤ c.toNat ∧ c.toNat ≤ 57)
    (h0 : 0 ≤ a) (hle : a ≤ (d ++ " " ++ n ++ "\n").length)
    (hall : ∀ k : Nat, (k : Int) < a → Pure.isDigit (JSString.slice (d ++ " " ++ n ++ "\n") (k : Int) ((k : Int) + 1)) = true)
    (hstop : a = (d ++ " " ++ n ++ "\n").length ∨ ¬Pure.isDigit (JSString.slice (d ++ " " ++ n ++ "\n") a (a + 1)) = true) :
    a = d.length := by
  rw [record_length] at hle hstop
  by_cases hlt : a < d.length
  · exfalso
    obtain ⟨m, rfl⟩ := Int.eq_ofNat_of_zero_le h0
    have hm : m < d.length := by omega
    have hdm := hd _ (List.getElem_mem (by rw [String.length_toList]; exact hm))
    rcases hstop with h | h
    · omega
    · rw [record_char d n m hm] at h
      exact h (isDigit_of_bounds _ hdm.1 hdm.2)
  · by_cases hgt : (d.length : Int) < a
    · exfalso
      have := hall d.length hgt
      rw [record_space, isDigit_space] at this
      exact Bool.false_ne_true this
    · omega

/-- A record that holds a space at `a` and a newline last is its digits, the space, the name between, and the newline. -/
theorem record_split (t : String) (a : Int) (h0 : 0 ≤ a)
    (hs : JSString.slice t a (a + 1) = " ") (hn : JSString.slice t ((t.length : Int) - 1) (t.length : Int) = "\n") :
    t = JSString.slice t 0 a ++ " " ++ JSString.slice t (a + 1) ((t.length : Int) - 1) ++ "\n" := by
  obtain ⟨m, rfl⟩ := Int.eq_ofNat_of_zero_le h0
  have hl : t.toList.length = t.length := String.length_toList
  rw [slice_eq_iff _ _ _ _ (by omega) (by omega)] at hs
  have hm : m < t.length := by
    by_contra hc
    rw [List.drop_of_length_le (by omega)] at hs
    simp at hs
  have hn1 : 1 ≤ t.length := by omega
  rw [slice_eq_iff _ _ _ _ (by omega) (by omega)] at hn
  rw [show ((t.length : Int) - 1).toNat = t.length - 1 by omega, Int.toNat_natCast,
    show t.length - (t.length - 1) = 1 by omega] at hn
  rw [show ((m : Int) + 1).toNat - (m : Int).toNat = 1 by omega, Int.toNat_natCast] at hs
  have hm2 : m + 1 ≤ t.length - 1 := by
    by_contra hc
    have : m = t.length - 1 := by omega
    subst this
    rw [hs] at hn
    simp at hn
  rw [← String.toList_inj]
  simp only [String.toList_append, toList_slice _ _ _ (by omega : (0 : Int) ≤ 0) (by omega : (0 : Int) ≤ m),
    toList_slice _ _ _ (by omega : (0 : Int) ≤ m + 1) (by omega : (0 : Int) ≤ (t.length : Int) - 1),
    Int.toNat_zero, List.drop_zero, Nat.sub_zero, Int.toNat_natCast]
  rw [show ((m : Int) + 1).toNat = m + 1 by omega, show ((t.length : Int) - 1).toNat = t.length - 1 by omega]
  have e1 : t.toList = t.toList.take m ++ t.toList.drop m := (List.take_append_drop _ _).symm
  have hlen : m < t.toList.length := by omega
  have hd1 : t.toList.drop m = ' ' :: t.toList.drop (m + 1) := by
    rw [List.drop_eq_getElem_cons hlen] at hs ⊢
    simp only [List.take_succ_cons, List.take_zero] at hs
    have : t.toList[m] = ' ' := by simpa using hs
    rw [this]
  have hlast : t.toList.drop (m + 1) = (t.toList.drop (m + 1)).take (t.length - 1 - (m + 1)) ++ ['\n'] := by
    have e2 := List.take_append_drop (t.length - 1 - (m + 1)) (t.toList.drop (m + 1))
    rw [List.drop_drop, show m + 1 + (t.length - 1 - (m + 1)) = t.length - 1 by omega] at e2
    have e3 : t.toList.drop (t.length - 1) = ['\n'] := by
      have := List.take_of_length_le (l := t.toList.drop (t.length - 1)) (i := 1) (by simp [hl]; omega)
      rw [← this, hn]; simp
    rw [e3] at e2
    exact e2.symm
  conv => lhs; rw [e1, hd1, hlast]
  simp

theorem slice_of_prefix (t : String) (a k : Nat) (hk : k < a) :
    JSString.slice (JSString.slice t 0 (a : Int)) (k : Int) ((k : Int) + 1) = JSString.slice t (k : Int) ((k : Int) + 1) := by
  rw [← String.toList_inj, toList_slice _ _ _ (by omega) (by omega), toList_slice _ _ _ (by omega) (by omega),
    toList_slice _ _ _ (by omega) (by omega)]
  simp only [Int.toNat_zero, List.drop_zero, Nat.sub_zero, Int.toNat_natCast, List.drop_take]
  rw [List.take_take]
  congr 1
  omega

theorem slice_prefix_len (t : String) (a : Nat) (ha : a ≤ t.length) : (JSString.slice t 0 (a : Int)).length = a := by
  rw [← String.length_toList, toList_slice _ _ _ (by omega) (by omega)]
  simp only [Int.toNat_zero, List.drop_zero, Nat.sub_zero, Int.toNat_natCast, List.length_take, String.length_toList]
  omega

theorem digitsValueFrom_nonneg (s : String) (h : ∀ k : Nat, k < s.length → Pure.isDigit (JSString.slice s (k : Int) ((k : Int) + 1)) = true) :
    ∀ m i (acc : Int), s.length - i = m → 0 ≤ acc → 0 ≤ Pure.digitsValueFrom s i acc := by
  intro m
  induction m with
  | zero =>
    intro i acc hm hacc
    rw [Pure.digitsValueFrom]
    simp only [show i ≥ s.length by omega, ↓reduceIte]
    exact hacc
  | succ m ih =>
    intro i acc hm hacc
    rw [Pure.digitsValueFrom]
    simp only [show ¬ i ≥ s.length by omega, ↓reduceIte]
    apply ih (i + 1) _ (by omega)
    have hd := h i (by omega)
    unfold Pure.isDigit at hd
    simp only [decide_eq_true_eq] at hd
    omega

/-- A record of the form an install writes, as jobRecordOf reads it once its run of digits is known to end at `a`. -/
theorem record_read (s : Nat) (n : String) (hs : s ≤ 4294967295) (a : Int)
    (h0 : 0 ≤ a) (hle : a ≤ (Pure.decimal s ++ " " ++ n ++ "\n").length)
    (hall : ∀ k : Nat, (k : Int) < a → Pure.isDigit (JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") (k : Int) ((k : Int) + 1)) = true)
    (hstop : a = (Pure.decimal s ++ " " ++ n ++ "\n").length ∨ ¬Pure.isDigit (JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") a (a + 1)) = true) :
    a = (Pure.decimal s).length ∧ 1 ≤ a ∧ a ≤ 10 ∧
      JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") a (a + 1) = " " ∧
      JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") (((Pure.decimal s ++ " " ++ n ++ "\n").length : Int) - 1) ((Pure.decimal s ++ " " ++ n ++ "\n").length : Int) = "\n" ∧
      JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") 0 a = Pure.decimal s ∧
      JSString.slice (Pure.decimal s ++ " " ++ n ++ "\n") (a + 1) (((Pure.decimal s ++ " " ++ n ++ "\n").length : Int) - 1) = n := by
  have ha := digits_end (Pure.decimal s) n a (decimal_digits s) h0 hle hall hstop
  have hl := decimal_length s hs
  subst ha
  exact ⟨rfl, by omega, by omega, record_space _ _, record_newline _ _, record_digits _ _, record_name _ _⟩

/-! Reading a record back to its session and name. -/

theorem split_space (d1 d2 r1 r2 : List Char) (h1 : ' ' ∉ d1) (h2 : ' ' ∉ d2) (h : d1 ++ ' ' :: r1 = d2 ++ ' ' :: r2) :
    d1 = d2 ∧ r1 = r2 := by
  induction d1 generalizing d2 with
  | nil =>
    cases d2 with
    | nil => simp_all
    | cons c cs =>
      simp only [List.nil_append, List.cons_append, List.cons.injEq] at h
      exact absurd (h.1 ▸ List.mem_cons_self) h2
  | cons c cs ih =>
    cases d2 with
    | nil =>
      simp only [List.nil_append, List.cons_append, List.cons.injEq] at h
      exact absurd (h.1 ▸ List.mem_cons_self) h1
    | cons c' cs' =>
      simp only [List.cons_append, List.cons.injEq] at h
      obtain ⟨rfl, h⟩ := h
      have := ih cs' (by simp_all) (by simp_all) h
      simp [this]

theorem decimal_no_space (s : Nat) : ' ' ∉ (Pure.decimal s).toList := by
  intro h
  have := decimal_digits s ' ' h
  simp at this

/-- A record of the form an install writes, read back: its digits and its name are the ones written. -/
theorem record_eq (s : Nat) (x D X : String) (hD : ' ' ∉ D.toList)
    (h : Pure.decimal s ++ " " ++ x ++ "\n" = D ++ " " ++ X ++ "\n") : Pure.decimal s = D ∧ x = X := by
  have := congrArg String.toList h
  rw [record_toList, record_toList] at this
  obtain ⟨hd, hr⟩ := split_space _ _ _ _ (decimal_no_space s) hD this
  refine ⟨String.toList_inj.mp hd, String.toList_inj.mp (List.append_cancel_right hr)⟩

theorem decimal_inj (s k : Nat) (h : Pure.decimal s = Pure.decimal k) : s = k := by
  have := congrArg (fun t => Pure.digitsValueFrom t 0 0) h
  simp only [digitsValue_decimal] at this
  exact_mod_cast this

theorem record_has_newline (d x : String) : '\n' ∈ (d ++ " " ++ x ++ "\n").toList := by
  rw [record_toList]; simp

end InstallLockRules
