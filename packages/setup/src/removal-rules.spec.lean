import «removal-rules.types»

namespace RemovalRules

/-- `JSString.slice` read as a list, for bounds that aren't negative, as the proofs take it. -/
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

theorem take_eq_iff_prefix (l m : List Char) :
    l.take m.length = m ↔ ∃ r, l = m ++ r := by
  constructor
  · intro h
    exact ⟨l.drop m.length, by conv_lhs => rw [← List.take_append_drop m.length l]; rw [h]⟩
  · rintro ⟨r, rfl⟩
    simp

theorem slice_zero_eq_iff (s t : String) :
    JSString.slice s 0 (t.length : Int) = t ↔ ∃ r, s = t ++ r := by
  rw [String.ext_iff, slice_toList _ _ _ (by omega) (by omega)]
  simp only [Int.toNat_zero, List.drop_zero, Int.toNat_natCast, Nat.sub_zero]
  rw [← String.length_toList, take_eq_iff_prefix]
  constructor
  · rintro ⟨r, hr⟩
    exact ⟨String.ofList r, by rw [String.ext_iff, String.toList_append, String.toList_ofList, hr]⟩
  · rintro ⟨r, rfl⟩
    exact ⟨r.toList, by simp⟩

/-- A list is a head, a nonempty middle, and a tail exactly when its length, its start and its end say so; the middle is then the part between them. -/
theorem list_split_iff (l hl tl : List Char) (R : List Char → Prop) :
    (∃ m, 0 < m.length ∧ R m ∧ l = hl ++ m ++ tl) ↔
      (hl.length + tl.length < l.length ∧ l.take hl.length = hl ∧
        (l.drop (l.length - tl.length)).take (l.length - (l.length - tl.length)) = tl ∧
        0 < ((l.drop hl.length).take (l.length - tl.length - hl.length)).length ∧
        R ((l.drop hl.length).take (l.length - tl.length - hl.length))) := by
  constructor
  · rintro ⟨m, hm, hR, rfl⟩
    have hmid : ((hl ++ m ++ tl).drop hl.length).take ((hl ++ m ++ tl).length - tl.length - hl.length) = m := by
      simp only [List.append_assoc, List.length_append]
      rw [List.drop_left' rfl]
      have : hl.length + (m.length + tl.length) - tl.length - hl.length = m.length := by omega
      rw [this, List.take_left' rfl]
    refine ⟨by simp; omega, by simp, ?_, by rw [hmid]; exact hm, by rw [hmid]; exact hR⟩
    have : (hl ++ m ++ tl).length - tl.length = (hl ++ m).length := by simp; omega
    rw [this, List.drop_left' rfl]
    (simp; omega)
  · rintro ⟨hlen, hhead, htail, hpos, hR⟩
    refine ⟨(l.drop hl.length).take (l.length - tl.length - hl.length), hpos, hR, ?_⟩
    have htl : l.drop (l.length - tl.length) = tl := by
      have hfull : (l.drop (l.length - tl.length)).take (l.length - (l.length - tl.length)) = l.drop (l.length - tl.length) :=
        List.take_of_length_le (by simp)
      rw [hfull] at htail
      exact htail
    conv_lhs => rw [← List.take_append_drop hl.length l]
    rw [hhead, List.append_assoc]
    congr 1
    conv_lhs => rw [← List.take_append_drop (l.length - tl.length - hl.length) (l.drop hl.length)]
    rw [List.drop_drop]
    have : hl.length + (l.length - tl.length - hl.length) = l.length - tl.length := by omega
    rw [this, htl]

/-- The string form of `list_split_iff`, with the slices `isMarkFor` takes. -/
theorem split_iff (text h t : String) (R : String → Prop) :
    (∃ id, 0 < id.length ∧ R id ∧ text = h ++ id ++ t) ↔
      (h.length + t.length < text.length ∧ JSString.slice text 0 (h.length : Int) = h ∧
        JSString.slice text ((text.length : Int) - (t.length : Int)) (text.length : Int) = t ∧
        0 < (JSString.slice text (h.length : Int) ((text.length : Int) - (t.length : Int))).length ∧
        R (JSString.slice text (h.length : Int) ((text.length : Int) - (t.length : Int)))) := by
  -- Shorter than a head and a close, neither side holds; otherwise every bound of the slices is at least 0.
  by_cases hlt : h.length + t.length < text.length
  swap
  · constructor
    · rintro ⟨id, hpos, _, rfl⟩
      simp only [String.length_append] at hlt
      omega
    · rintro ⟨h1, _⟩
      exact absurd h1 hlt
  have hh : JSString.slice text 0 (h.length : Int) = h ↔ text.toList.take h.toList.length = h.toList := by
    rw [String.ext_iff, slice_toList _ _ _ (by omega) (by omega)]; simp [String.length_toList]
  have ht : JSString.slice text ((text.length : Int) - (t.length : Int)) (text.length : Int) = t ↔
      (text.toList.drop (text.toList.length - t.toList.length)).take
        (text.toList.length - (text.toList.length - t.toList.length)) = t.toList := by
    rw [String.ext_iff, slice_toList _ _ _ (by omega) (by omega)]; simp [String.length_toList]
  have hm : JSString.slice text (h.length : Int) ((text.length : Int) - (t.length : Int)) =
      String.ofList ((text.toList.drop h.toList.length).take (text.toList.length - t.toList.length - h.toList.length)) := by
    rw [String.ext_iff, slice_toList _ _ _ (by omega) (by omega), String.toList_ofList]; simp [String.length_toList]
  have hl : h.length + t.length < text.length ↔ h.toList.length + t.toList.length < text.toList.length := by
    simp [String.length_toList]
  rw [hl, hh, ht, hm, String.length_ofList]
  rw [← list_split_iff text.toList h.toList t.toList (fun m => R (String.ofList m))]
  constructor
  · rintro ⟨id, hpos, hR, rfl⟩
    exact ⟨id.toList, by rw [String.length_toList]; exact hpos, by simpa using hR, by simp⟩
  · rintro ⟨m, hpos, hR, hm⟩
    refine ⟨String.ofList m, by simpa using hpos, hR, ?_⟩
    rw [String.ext_iff]
    simp [hm]

theorem slice_length (s : String) (a b : Nat) (hb : b ≤ s.length) :
    (JSString.slice s (a : Int) (b : Int)).length = b - a := by
  rw [← String.length_toList, slice_toList _ _ _ (by omega) (by omega)]
  simp [String.length_toList]
  omega

theorem slice_length_min (s : String) (a : Nat) (b : Int) (hb : 0 ≤ b) :
    (JSString.slice s (a : Int) b).length = min (b.toNat - a) (s.length - a) := by
  rw [← String.length_toList, slice_toList _ _ _ (by omega) hb]
  simp [String.length_toList]

theorem slice_split (s : String) (a b : Nat) (hab : a ≤ b) :
    JSString.slice s 0 (b : Int) = JSString.slice s 0 (a : Int) ++ JSString.slice s (a : Int) (b : Int) := by
  rw [String.ext_iff, String.toList_append, slice_toList s 0 b (by omega) (by omega), slice_toList s 0 a (by omega) (by omega),
    slice_toList s a b (by omega) (by omega)]
  simp only [Int.toNat_zero, List.drop_zero, Int.toNat_natCast, Nat.sub_zero]
  have : b = a + (b - a) := by omega
  conv_lhs => rw [this]
  rw [List.take_add]

theorem slice_rest (s : String) (a : Nat) :
    s = JSString.slice s 0 (a : Int) ++ JSString.slice s (a : Int) (s.length : Int) := by
  rw [String.ext_iff, String.toList_append, slice_toList s 0 a (by omega) (by omega),
    slice_toList s a s.length (by omega) (by omega)]
  simp only [Int.toNat_zero, List.drop_zero, Int.toNat_natCast, Nat.sub_zero]
  rw [List.take_of_length_le (l := List.drop a s.toList) (by simp [String.length_toList])]
  simp

/-- What comes before a separator in `path`, other than its last character, is a folder that holds the rest. -/
theorem ancestor_at (path sep : String) (e : Nat) (he : e + 1 < path.length)
    (hat : JSString.slice path (e : Int) ((e : Int) + 1) = sep) :
    ∃ rest, 0 < rest.length ∧ path = JSString.slice path 0 (e : Int) ++ sep ++ rest := by
  refine ⟨JSString.slice path ((e + 1 : Nat) : Int) (path.length : Int), ?_, ?_⟩
  · rw [slice_length _ _ _ (Nat.le_refl _)]
    omega
  · rw [← hat, ← Nat.cast_succ, ← slice_split path e (e + 1) (by omega)]
    exact slice_rest path (e + 1)

/-- A prefix of `path` longer than `data` and its separator is `data`, the separator, and something more. -/
theorem inside_at (data path sep : String) (e : Nat) (hsep : sep.length = 1)
    (hpath : ∃ rest, path = data ++ sep ++ rest) (he : e ≤ path.length) (hd : data.length + 1 < e) :
    ∃ inner, 0 < inner.length ∧ JSString.slice path 0 (e : Int) = data ++ sep ++ inner := by
  obtain ⟨rest, hrest⟩ := hpath
  refine ⟨JSString.slice path ((data.length + 1 : Nat) : Int) (e : Int), ?_, ?_⟩
  · rw [slice_length _ _ _ he]
    omega
  · rw [slice_split path (data.length + 1) e (by omega)]
    congr 1
    have hlen : (data ++ sep).length = data.length + 1 := by simp [String.length_append, hsep]
    rw [← hlen, slice_zero_eq_iff]
    exact ⟨rest, hrest⟩

/-- A folder of `path` strictly inside `data` sits at a separator of `path`, past `data` and its separator. -/
theorem position_of (data path sep folder : String) (hsep : sep.length = 1)
    (hp : ∃ rest, 0 < rest.length ∧ path = folder ++ sep ++ rest)
    (hi : ∃ inner, 0 < inner.length ∧ folder = data ++ sep ++ inner) :
    data.length + 1 < folder.length ∧ folder.length + 1 < path.length ∧
      JSString.slice path (folder.length : Int) ((folder.length : Int) + 1) = sep ∧
      JSString.slice path 0 (folder.length : Int) = folder := by
  obtain ⟨rest, hrestpos, hrest⟩ := hp
  obtain ⟨inner, hinner, hfolder⟩ := hi
  have hfl : folder.length = data.length + 1 + inner.length := by
    rw [hfolder]; simp [String.length_append, hsep]
  have hpl : path.length = folder.length + 1 + rest.length := by
    rw [hrest]; simp [String.length_append, hsep]
  refine ⟨by omega, by omega, ?_, ?_⟩
  · rw [String.ext_iff, slice_toList _ _ _ (by omega) (by omega), hrest]
    simp only [Int.toNat_natCast, Int.toNat_natCast_add_one, Nat.add_sub_cancel_left, String.toList_append,
      List.append_assoc]
    rw [List.drop_left' (by simp [String.length_toList])]
    rw [List.take_append_of_le_length (by simp [String.length_toList, hsep])]
    exact List.take_of_length_le (by simp [String.length_toList, hsep])
  · rw [slice_zero_eq_iff]
    exact ⟨sep ++ rest, by rw [hrest, String.append_assoc]⟩

/-- A string doesn't start with `t` when its characters don't. -/
theorem not_starts_with (s t : String) (h : ¬ (t.toList <+: s.toList)) : ¬ ∃ r, s = t ++ r := by
  rintro ⟨r, rfl⟩
  exact h ⟨r.toList, by simp⟩

theorem length_inside (data path sep : String) (hsep : sep.length = 1)
    (hpath : ∃ rest, path = data ++ sep ++ rest) : data.length + 1 ≤ path.length := by
  obtain ⟨rest, rfl⟩ := hpath
  simp [String.length_append, hsep]

theorem getElem!_append_lt (xs : Array String) (x : String) (k : Nat) (hk : k < xs.size) :
    (xs ++ #[x])[k]! = xs[k]! := by
  rw [getElem!_pos (xs ++ #[x]) k (by simp; omega), getElem!_pos xs k hk, Array.getElem_append_left hk]

theorem getElem!_append_size (xs : Array String) (x : String) :
    (xs ++ #[x])[xs.size]! = x := by
  rw [getElem!_pos (xs ++ #[x]) xs.size (by simp), Array.getElem_append_right (by omega)]
  simp

end RemovalRules
