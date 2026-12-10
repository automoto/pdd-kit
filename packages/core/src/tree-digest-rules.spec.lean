import «tree-digest-rules.types»

/-!
The facts the proofs of tree-digest-rules.ts use: what one entry's line is as a list of characters, and why two lists of
entries that can be written give the same text only when they are the same list. A line is its first part (a file's
SHA-256, or `not a file`), two spaces, its path and a line break; the line break ends it, since nothing before it holds
one, and the first part is told apart by its length and its first character.
-/

namespace TreeDigestRules

theorem slice_one (s : String) (j : Nat) (h : j < s.toList.length) :
    JSString.slice s (↑j) (↑j + 1) = String.ofList [s.toList[j]] := by
  have hl : s.toList.length = s.length := String.length_toList
  -- Both bounds are within the string, so slice takes them as they are: one character, the one at j.
  have lo : (if (↑j : Int) < 0 then max 0 ((↑s.length : Int) + ↑j) else min (↑s.length : Int) ↑j).toNat = j := by
    split <;> omega
  have hi : (if (↑j : Int) + 1 < 0 then max 0 ((↑s.length : Int) + (↑j + 1)) else min (↑s.length : Int) (↑j + 1)).toNat =
      j + 1 := by
    split <;> omega
  unfold JSString.slice
  simp only [lo, hi, show j + 1 - j = 1 by omega, List.drop_eq_getElem_cons h]
  rfl

theorem noLineBreakFrom (s : String) (k : Nat) :
    Pure.hasNoLineBreakFrom s k = true → ∀ c ∈ s.toList.drop k, c ≠ '\n' := by
  induction h : s.length - k generalizing k with
  | zero =>
    intro _ c hc
    have : s.toList.length ≤ k := by rw [String.length_toList]; omega
    simp [List.drop_eq_nil_of_le this] at hc
  | succ n ih =>
    rw [Pure.hasNoLineBreakFrom.eq_1]
    have hk : k < s.toList.length := by rw [String.length_toList]; omega
    have hnot : ¬ k ≥ s.length := by omega
    simp only [hnot, ↓reduceIte]
    split
    · simp
    · rename_i hslice
      intro hrest c hc
      rw [List.drop_eq_getElem_cons hk] at hc
      rcases List.mem_cons.mp hc with rfl | hc
      · intro hn
        apply hslice
        rw [slice_one s k hk, hn]
      · exact ih (k + 1) (by omega) hrest c hc

theorem hexFrom (s : String) (k : Nat) :
    Pure.isHexFrom s k = true → ∀ c ∈ s.toList.drop k, Pure.isHexDigit (String.ofList [c]) = true := by
  induction h : s.length - k generalizing k with
  | zero =>
    intro _ c hc
    have : s.toList.length ≤ k := by rw [String.length_toList]; omega
    simp [List.drop_eq_nil_of_le this] at hc
  | succ n ih =>
    rw [Pure.isHexFrom.eq_1]
    have hk : k < s.toList.length := by rw [String.length_toList]; omega
    have hnot : ¬ k ≥ s.length := by omega
    simp only [hnot, ↓reduceIte]
    split
    · simp
    · rename_i hslice
      intro hrest c hc
      rw [List.drop_eq_getElem_cons hk] at hc
      rcases List.mem_cons.mp hc with rfl | hc
      · rw [slice_one s k hk] at hslice
        simpa using hslice
      · exact ih (k + 1) (by omega) hrest c hc

/-- A hex digit is never a line break, a space or the `n` that starts `not a file`. -/
theorem hex_ne (c : Char) (h : Pure.isHexDigit (String.ofList [c]) = true) : c ≠ '\n' ∧ c ≠ ' ' ∧ c ≠ 'n' := by
  refine ⟨?_, ?_, ?_⟩ <;> (rintro rfl; revert h; decide)

/-- An entry's line without its line break. -/
def body (e : TreeEntry) : List Char :=
  (if e.isFile then e.digest else "not a file").toList ++ ' ' :: ' ' :: e.path.toList

theorem line_toList (e : TreeEntry) : (Pure.entryLine e).toList = body e ++ ['\n'] := by
  unfold Pure.entryLine body
  simp only [String.toList_append, List.append_assoc]
  rfl

theorem writable_parts (e : TreeEntry) (h : Pure.isWritable e = true) :
    ('\n' ∉ e.path.toList) ∧ (e.isFile = true → e.digest.toList.length = 64 ∧
      ∀ c ∈ e.digest.toList, Pure.isHexDigit (String.ofList [c]) = true) ∧ (e.isFile = false → e.digest = "") := by
  unfold Pure.isWritable at h
  simp only [Bool.decide_and, Bool.and_eq_true, decide_eq_true_eq] at h
  obtain ⟨hpath, hdigest⟩ := h
  refine ⟨?_, ?_, ?_⟩
  · intro hn
    exact noLineBreakFrom e.path 0 hpath '\n' (by simpa using hn) rfl
  · intro hf
    simp only [hf, ↓reduceIte] at hdigest
    exact ⟨by rw [String.length_toList]; exact hdigest.1, fun c hc => hexFrom e.digest 0 hdigest.2 c (by simpa using hc)⟩
  · intro hf
    simpa [hf] using hdigest

theorem body_no_newline (e : TreeEntry) (h : Pure.isWritable e = true) : '\n' ∉ body e := by
  obtain ⟨hpath, hfile, _⟩ := writable_parts e h
  unfold body
  intro hn
  rcases List.mem_append.mp hn with hp | hp
  · cases hf : e.isFile
    · simp only [hf, Bool.false_eq_true, ↓reduceIte] at hp
      revert hp; decide
    · simp only [hf, ↓reduceIte] at hp
      exact (hex_ne '\n' ((hfile hf).2 '\n' hp)).1 rfl
  · simp only [List.mem_cons] at hp
    rcases hp with h1 | h1 | h1
    · exact absurd h1 (by decide)
    · exact absurd h1 (by decide)
    · exact hpath h1

theorem noLineBreakFrom_of (s : String) (k : Nat) :
    (∀ c ∈ s.toList.drop k, c ≠ '\n') → Pure.hasNoLineBreakFrom s k = true := by
  induction h : s.length - k generalizing k with
  | zero =>
    intro _
    rw [Pure.hasNoLineBreakFrom.eq_1]
    simp [show k ≥ s.length by omega]
  | succ n ih =>
    intro hall
    rw [Pure.hasNoLineBreakFrom.eq_1]
    have hk : k < s.toList.length := by rw [String.length_toList]; omega
    have hnot : ¬ k ≥ s.length := by omega
    have hd := List.drop_eq_getElem_cons hk
    simp only [hnot, ↓reduceIte]
    rw [slice_one s k hk]
    have hc : s.toList[k] ≠ '\n' := hall _ (by rw [hd]; exact List.mem_cons_self)
    have hne : String.ofList [s.toList[k]] ≠ "\n" := by
      intro he
      apply hc
      have := congrArg String.toList he
      simpa using this
    simp only [hne, ↓reduceIte]
    exact ih (k + 1) (by omega) (fun c hm => hall c (by rw [hd]; exact List.mem_cons_of_mem _ hm))

theorem hexFrom_of (s : String) (k : Nat) :
    (∀ c ∈ s.toList.drop k, Pure.isHexDigit (String.ofList [c]) = true) → Pure.isHexFrom s k = true := by
  induction h : s.length - k generalizing k with
  | zero =>
    intro _
    rw [Pure.isHexFrom.eq_1]
    simp [show k ≥ s.length by omega]
  | succ n ih =>
    intro hall
    rw [Pure.isHexFrom.eq_1]
    have hk : k < s.toList.length := by rw [String.length_toList]; omega
    have hnot : ¬ k ≥ s.length := by omega
    have hd := List.drop_eq_getElem_cons hk
    simp only [hnot, ↓reduceIte]
    rw [slice_one s k hk]
    have hc := hall _ (by rw [hd]; exact List.mem_cons_self)
    simp only [hc]
    exact ih (k + 1) (by omega) (fun c hm => hall c (by rw [hd]; exact List.mem_cons_of_mem _ hm))

/-- Whether an entry can be written, as a question `decide` answers on given entries. -/
theorem isWritable_eq (e : TreeEntry) :
    Pure.isWritable e = decide (('\n' ∉ e.path.toList) ∧
      (if e.isFile then e.digest.toList.length = 64 ∧ ∀ c ∈ e.digest.toList, Pure.isHexDigit (String.ofList [c]) = true
        else e.digest = "")) := by
  cases hw : Pure.isWritable e
  · symm
    rw [decide_eq_false_iff_not]
    rintro ⟨hpath, hrest⟩
    have : Pure.isWritable e = true := by
      unfold Pure.isWritable
      have h1 := noLineBreakFrom_of e.path 0 (fun c hc hn => hpath (hn ▸ by simpa using hc))
      cases hf : e.isFile
      · simp only [hf, Bool.false_eq_true, ↓reduceIte] at hrest
        simp [h1, hrest]
      · simp only [hf, ↓reduceIte] at hrest
        have h2 := hexFrom_of e.digest 0 (fun c hc => hrest.2 c (by simpa using hc))
        simp [h1, h2, String.length_toList ▸ hrest.1]
    rw [hw] at this
    exact absurd this (by decide)
  · symm
    rw [decide_eq_true_iff]
    obtain ⟨hpath, hfile, hother⟩ := writable_parts e hw
    refine ⟨hpath, ?_⟩
    cases hf : e.isFile
    · simpa [hf] using hother hf
    · simpa [hf] using hfile hf

/-- A line break at `k` ends the check there, refused. -/
theorem noBreak_at (s : String) (k : Nat) (h : k < s.length) (hb : JSString.slice s (↑k) (↑k + 1) = "\n") :
    Pure.hasNoLineBreakFrom s k = false := by
  rw [Pure.hasNoLineBreakFrom.eq_1]
  simp [show ¬ k ≥ s.length by omega, hb]

/-- Any other character at `k` leaves the check to the rest. -/
theorem noBreak_skip (s : String) (k : Nat) (h : k < s.length) (hb : ¬ JSString.slice s (↑k) (↑k + 1) = "\n") :
    Pure.hasNoLineBreakFrom s k = Pure.hasNoLineBreakFrom s (k + 1) := by
  rw [Pure.hasNoLineBreakFrom.eq_1]
  simp [show ¬ k ≥ s.length by omega, hb]

theorem noBreak_done (s : String) (k : Nat) (h : s.length ≤ k) : Pure.hasNoLineBreakFrom s k = true := by
  rw [Pure.hasNoLineBreakFrom.eq_1]
  simp [show k ≥ s.length by omega]

/-- A character at `k` that isn't a hex digit ends the check there, refused. -/
theorem hex_at (s : String) (k : Nat) (h : k < s.length) (hb : Pure.isHexDigit (JSString.slice s (↑k) (↑k + 1)) = false) :
    Pure.isHexFrom s k = false := by
  rw [Pure.isHexFrom.eq_1]
  simp [show ¬ k ≥ s.length by omega, hb]

/-- A hex digit at `k` leaves the check to the rest. -/
theorem hex_skip (s : String) (k : Nat) (h : k < s.length) (hb : Pure.isHexDigit (JSString.slice s (↑k) (↑k + 1)) = true) :
    Pure.isHexFrom s k = Pure.isHexFrom s (k + 1) := by
  rw [Pure.isHexFrom.eq_1]
  simp [show ¬ k ≥ s.length by omega, hb]

theorem hex_done (s : String) (k : Nat) (h : s.length ≤ k) : Pure.isHexFrom s k = true := by
  rw [Pure.isHexFrom.eq_1]
  simp [show k ≥ s.length by omega]

/-- Two lines end at their first line break, so equal text splits into equal lines and equal rests. -/
theorem split_newline : ∀ (x y r s : List Char), '\n' ∉ x → '\n' ∉ y →
    x ++ '\n' :: r = y ++ '\n' :: s → x = y ∧ r = s
  | [], [], r, s, _, _, h => by simpa using h
  | [], b :: y, r, s, _, hy, h => by
    simp only [List.nil_append, List.cons_append, List.cons.injEq] at h
    exact absurd (h.1 ▸ List.mem_cons_self) hy
  | a :: x, [], r, s, hx, _, h => by
    simp only [List.nil_append, List.cons_append, List.cons.injEq] at h
    exact absurd (h.1 ▸ List.mem_cons_self) hx
  | a :: x, b :: y, r, s, hx, hy, h => by
    simp only [List.cons_append, List.cons.injEq] at h
    obtain ⟨rfl, h⟩ := h
    have := split_newline x y r s (fun hm => hx (List.mem_cons_of_mem _ hm)) (fun hm => hy (List.mem_cons_of_mem _ hm)) h
    exact ⟨by rw [this.1], this.2⟩

/-- An entry that can be written is the only one whose line is its line. -/
theorem body_inj (a b : TreeEntry) (ha : Pure.isWritable a = true) (hb : Pure.isWritable b = true)
    (h : body a = body b) : a.path = b.path ∧ a.isFile = b.isFile ∧ a.digest = b.digest := by
  obtain ⟨_, haf, han⟩ := writable_parts a ha
  obtain ⟨_, hbf, hbn⟩ := writable_parts b hb
  unfold body at h
  cases hfa : a.isFile <;> cases hfb : b.isFile <;> simp only [hfa, hfb, Bool.false_eq_true, ↓reduceIte] at h
  · -- Neither is a file: both start `not a file`, and have no SHA-256.
    have hp := List.append_cancel_left h
    simp only [List.cons.injEq, true_and] at hp
    exact ⟨String.ext hp, rfl, by rw [han hfa, hbn hfb]⟩
  · -- `a` isn't a file and `b` is: b's line starts with a hex digit, never the `n` of `not a file`.
    obtain ⟨hlen, hhex⟩ := hbf hfb
    obtain ⟨c, rest, hc⟩ : ∃ c rest, b.digest.toList = c :: rest := by
      cases hd : b.digest.toList with
      | nil => rw [hd] at hlen; simp at hlen
      | cons c rest => exact ⟨c, rest, rfl⟩
    rw [hc] at h
    have hcn : c = 'n' := by
      have := congrArg List.head? h
      simpa using this.symm
    exact absurd hcn (hex_ne c (hhex c (by rw [hc]; exact List.mem_cons_self))).2.2
  · -- `a` is a file and `b` isn't: the same, the other way round.
    obtain ⟨hlen, hhex⟩ := haf hfa
    obtain ⟨c, rest, hc⟩ : ∃ c rest, a.digest.toList = c :: rest := by
      cases hd : a.digest.toList with
      | nil => rw [hd] at hlen; simp at hlen
      | cons c rest => exact ⟨c, rest, rfl⟩
    rw [hc] at h
    have hcn : c = 'n' := by
      have := congrArg List.head? h
      simpa using this
    exact absurd hcn (hex_ne c (hhex c (by rw [hc]; exact List.mem_cons_self))).2.2
  · -- Both are files: their SHA-256s have the same length, 64, so the parts line up.
    have hl : a.digest.toList.length = b.digest.toList.length := by rw [(haf hfa).1, (hbf hfb).1]
    obtain ⟨hd, hp⟩ := List.append_inj h hl
    simp only [List.cons.injEq, true_and] at hp
    exact ⟨String.ext hp, rfl, String.ext hd⟩

theorem lines_cons (a : Array TreeEntry) (i : Nat) (h : i < a.size) :
    (Pure.linesFrom a i).toList = body a[i]! ++ '\n' :: (Pure.linesFrom a (i + 1)).toList := by
  rw [Pure.linesFrom.eq_1]
  have : ¬ i ≥ a.size := by omega
  simp only [this, ↓reduceIte, String.toList_append, line_toList, List.append_assoc, List.cons_append,
    List.nil_append]

theorem lines_end (a : Array TreeEntry) (i : Nat) (h : a.size ≤ i) : Pure.linesFrom a i = "" := by
  rw [Pure.linesFrom.eq_1]
  simp [show i ≥ a.size from h]

theorem lines_ne_empty (a : Array TreeEntry) (i : Nat) (h : i < a.size) : Pure.linesFrom a i ≠ "" := by
  intro he
  have := lines_cons a i h
  rw [he] at this
  simp at this

/-- From the entry at `i` on, two lists of entries that can be written give the same text only when they hold the same entries there. -/
theorem lines_inj (a b : Array TreeEntry) (ha : ∀ i < a.size, Pure.isWritable a[i]! = true)
    (hb : ∀ i < b.size, Pure.isWritable b[i]! = true) :
    ∀ n i, a.size - i = n → Pure.linesFrom a i = Pure.linesFrom b i →
      a.size - i = b.size - i ∧ ∀ t, i ≤ t → t < a.size →
        a[t]!.path = b[t]!.path ∧ a[t]!.isFile = b[t]!.isFile ∧ a[t]!.digest = b[t]!.digest := by
  intro n
  induction n with
  | zero =>
    intro i hn heq
    have hai : a.size ≤ i := by omega
    have hbi : b.size ≤ i := by
      by_contra hlt
      exact lines_ne_empty b i (by omega) (by rw [← heq, lines_end a i hai])
    exact ⟨by omega, fun t ht ht' => absurd ht' (by omega)⟩
  | succ n ih =>
    intro i hn heq
    have hai : i < a.size := by omega
    have hbi : i < b.size := by
      by_contra hge
      exact lines_ne_empty a i hai (by rw [heq, lines_end b i (by omega)])
    have hl := congrArg String.toList heq
    rw [lines_cons a i hai, lines_cons b i hbi] at hl
    obtain ⟨hbody, hrest⟩ := split_newline _ _ _ _ (body_no_newline _ (ha i hai)) (body_no_newline _ (hb i hbi)) hl
    have here := body_inj _ _ (ha i hai) (hb i hbi) hbody
    obtain ⟨hsize, hfields⟩ := ih (i + 1) (by omega) (String.ext hrest)
    refine ⟨by omega, fun t ht ht' => ?_⟩
    rcases Nat.eq_or_lt_of_le ht with rfl | hlt
    · exact here
    · exact hfields t hlt ht'

end TreeDigestRules
