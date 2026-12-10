import «site-rules.types»
import LemmaScript.JSString

/-! Facts the proofs of the site rules need: how long a slice is, what its first character is, and that a run of
white space ends at one place, so the first character that isn't white space is the same however it is found. -/

namespace SiteRules

theorem slice_toList (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  have ha0 : ¬ (a < 0) := by omega
  have hb0 : ¬ (b < 0) := by omega
  simp only [JSString.slice, ha0, hb0, ↓reduceIte, String.toList_ofList]
  rcases Int.le_total a s.length with h | h
  · have hlo : (min (s.length : Int) a).toNat = a.toNat := by omega
    rw [hlo, List.take_eq_take_iff, List.length_drop, String.length_toList]
    omega
  · have hlo : (min (s.length : Int) a).toNat = s.length := by omega
    rw [hlo, List.drop_eq_nil_of_le (Nat.le_of_eq String.length_toList),
      List.drop_eq_nil_of_le (by rw [String.length_toList]; omega)]
    simp

theorem slice_length (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).length = min (b.toNat - a.toNat) (s.length - a.toNat) := by
  rw [← String.length_toList, slice_toList s a b ha hb]
  simp [List.length_take, List.length_drop, String.length_toList]

/-- A slice equal to a text of `n` characters, `n` at least one, ends inside the text it was taken from. -/
theorem slice_fits (t u : String) (a : Int) (n : Nat) (ha : 0 ≤ a) (hpos : 0 < n) (h : JSString.slice t a (a + n) = u)
    (hn : u.length = n) : a + n ≤ t.length := by
  have hl := congrArg String.length h
  rw [slice_length t a (a + n) ha (by omega), hn] at hl
  have he : (a + n).toNat - a.toNat = n := by omega
  rw [he] at hl
  have hm := Nat.min_le_right n (t.length - a.toNat)
  rw [hl] at hm
  omega

/-- The first character of a slice is the first character of the text it equals. -/
theorem slice_head (t u : String) (a : Int) (n : Nat) (ha : 0 ≤ a) (hn : 0 < n)
    (h : JSString.slice t a (a + n) = u) : JSString.slice t a (a + 1) = JSString.slice u 0 1 := by
  have hl := congrArg String.toList h
  rw [slice_toList t a (a + n) ha (by omega)] at hl
  apply String.toList_inj.mp
  rw [slice_toList t a (a + 1) ha (by omega), slice_toList u 0 1 (by omega) (by omega), ← hl]
  simp only [Int.toNat_zero, List.drop_zero, List.take_take]
  congr 1
  omega

theorem spaceChars_points : Pure.spaceChars.toList.map Char.toNat =
    [32, 9, 10, 13, 11, 12, 160, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8232, 8233,
      8239, 8287, 12288, 65279] := by
  decide

theorem slash_not_space : Pure.isSpace (JSString.slice "//" 0 1) = false := by decide

theorem t_not_space : Pure.isSpace (JSString.slice "TRUSTED:" 0 1) = false := by decide

/-- Two slashes at `a` end inside the text, and the first of them isn't white space. -/
theorem slash_at (t : String) (a : Int) (ha : 0 ≤ a) (h : JSString.slice t a (a + 2) = "//") :
    a + 2 ≤ t.length ∧ Pure.isSpace (JSString.slice t a (a + 1)) = false := by
  have h' : JSString.slice t a (a + ((2 : Nat) : Int)) = "//" := by simpa using h
  refine ⟨by simpa using slice_fits t "//" a 2 ha (by decide) h' (by decide), ?_⟩
  rw [slice_head t "//" a 2 ha (by decide) h']
  exact slash_not_space

/-- `TRUSTED:` at `a` ends inside the text, and its first character isn't white space. -/
theorem trusted_at (t : String) (a : Int) (ha : 0 ≤ a) (h : JSString.slice t a (a + 8) = "TRUSTED:") :
    a + 8 ≤ t.length ∧ Pure.isSpace (JSString.slice t a (a + 1)) = false := by
  have h' : JSString.slice t a (a + ((8 : Nat) : Int)) = "TRUSTED:" := by simpa using h
  refine ⟨by simpa using slice_fits t "TRUSTED:" a 8 ha (by decide) h' (by decide), ?_⟩
  rw [slice_head t "TRUSTED:" a 8 ha (by decide) h']
  exact t_not_space

/-- Two places where a run of white space from `p` ends, one at `x` and one at a character `y` that isn't white
space, are the same place. -/
theorem first_unique (text : String) (p x : Int) (y : Nat) (hp : 0 ≤ p) (hx1 : p ≤ x)
    (hx3 : ∀ k : Nat, p ≤ k → (k : Int) < x → Pure.isSpace (JSString.slice text k (k + 1)) = true)
    (hx4 : x = text.length ∨ ¬Pure.isSpace (JSString.slice text x (x + 1)) = true)
    (hy1 : p ≤ y) (hy2 : y < text.length)
    (hy3 : ∀ k : Nat, p ≤ k → k < y → Pure.isSpace (JSString.slice text k (k + 1)) = true)
    (hy4 : ¬Pure.isSpace (JSString.slice text y (y + 1)) = true) : x = y := by
  rcases lt_trichotomy x y with h | h | h
  · have hs := hy3 x.toNat (by omega) (by omega)
    have hc : ((x.toNat : Nat) : Int) = x := by omega
    rw [hc] at hs
    rcases hx4 with h4 | h4
    · omega
    · exact absurd hs h4
  · exact h
  · exact absurd (hx3 y hy1 h) hy4

/-- A run of white space from `a` that a character `i` past `a` isn't in ends at or before `i`. -/
theorem run_ends_by (text : String) (a w i : Nat)
    (hw : ∀ k : Nat, a ≤ k → k < w → Pure.isSpace (JSString.slice text (↑k) (↑k + 1)) = true) (hai : a ≤ i)
    (hi : Pure.isSpace (JSString.slice text (↑i) (↑i + 1)) = false) : w ≤ i := by
  by_contra h
  have := hw i hai (by omega)
  rw [hi] at this
  exact Bool.false_ne_true this

/-- `j` starts the run of backslashes that ends just before `k`, in a literal whose opening quote is at `o`. -/
abbrev RunStart (text : String) (o j k : Nat) : Prop :=
  o < j ∧ j ≤ k ∧ (∀ m : Nat, j ≤ m → m < k → JSString.slice text (↑m) (↑m + 1) = "\\") ∧
    (j = o + 1 ∨ ¬JSString.slice text (↑j - 1) ↑j = "\\")

theorem slice_prev (text : String) (j : Nat) (hj : 1 ≤ j) :
    JSString.slice text (↑(j - 1)) (↑(j - 1) + 1) = JSString.slice text (↑j - 1) ↑j := by
  have h1 : ((j - 1 : Nat) : Int) = (j : Int) - 1 := by omega
  rw [h1, show (j : Int) - 1 + 1 = j by omega]

/-- The run of backslashes before `k` starts at one place. -/
theorem runStart_unique (text : String) (o j1 j2 k : Nat) (h1 : RunStart text o j1 k) (h2 : RunStart text o j2 k) :
    j1 = j2 := by
  obtain ⟨a1, b1, c1, d1⟩ := h1
  obtain ⟨a2, b2, c2, d2⟩ := h2
  rcases Nat.lt_trichotomy j1 j2 with h | h | h
  · exfalso
    have hs := c1 (j2 - 1) (by omega) (by omega)
    rw [slice_prev text j2 (by omega)] at hs
    rcases d2 with e | e
    · omega
    · exact e hs
  · exact h
  · exfalso
    have hs := c2 (j1 - 1) (by omega) (by omega)
    rw [slice_prev text j1 (by omega)] at hs
    rcases d1 with e | e
    · omega
    · exact e hs

/-- Two backslashes more extend the run before `e` to the run before `e + 2`. -/
theorem runStart_extend (text : String) (o j e : Nat) (h : RunStart text o j e)
    (h1 : JSString.slice text (↑e) (↑e + 1) = "\\") (h2 : JSString.slice text (↑(e + 1)) (↑(e + 1) + 1) = "\\") :
    RunStart text o j (e + 2) := by
  obtain ⟨a, b, c, d⟩ := h
  refine ⟨a, by omega, fun m hm1 hm2 => ?_, d⟩
  rcases Nat.lt_or_ge m e with hl | hl
  · exact c m hm1 hl
  · rcases Nat.eq_or_lt_of_le hl with he | he
    · subst he; exact h1
    · have hm : m = e + 1 := by omega
      subst hm; exact h2

/-- Past a backslash at `e`, the run before `e + 1` starts where the run before `e` does. -/
theorem runStart_after (text : String) (o j0 e j : Nat) (h0 : RunStart text o j0 e) (he : o < e)
    (hb : JSString.slice text (↑e) (↑e + 1) = "\\") (h : RunStart text o j (e + 1)) : j = j0 := by
  obtain ⟨a, b, c, d⟩ := h
  have hj : j ≤ e := by
    by_contra hne
    have hje : j - 1 = e := by omega
    rcases d with d | d
    · omega
    · apply d
      rw [← slice_prev text j (by omega), hje]
      exact hb
  exact runStart_unique text o j j0 e ⟨a, hj, fun m h1 h2 => c m h1 (by omega), d⟩ h0

end SiteRules
