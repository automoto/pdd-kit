import «protocol-rules.types»

/-! Facts the proof of `insideFolder` needs: its code compares `slice(0, 3)` with `../` and `..\`, its contract asks
whether `indexOf` of each is 0, and both say whether the path starts with that text. -/

namespace ProtocolRules

/-- A search that starts past index 0 never answers 0. -/
theorem indexOf_go_ne_zero (l sub : List Char) (k : Nat) (hk : 0 < k) : JSString.indexOf.go l sub k ≠ 0 := by
  induction l generalizing k with
  | nil => simp [JSString.indexOf.go]
  | cons c cs ih =>
    simp only [JSString.indexOf.go]
    split
    · omega
    · exact ih (k + 1) (by omega)

/-- `indexOf` answers 0 exactly when the text it looks for, which isn't empty, is a prefix. -/
theorem indexOf_eq_zero_iff_isPrefixOf (s sub : String) (h : sub.toList ≠ []) :
    JSString.indexOf s sub = 0 ↔ sub.toList.isPrefixOf s.toList = true := by
  unfold JSString.indexOf
  cases hsub : sub.toList with
  | nil => exact absurd hsub h
  | cons d ds =>
    simp only []
    match hl : s.toList with
    | [] => simp [JSString.indexOf.go, List.isPrefixOf]
    | c :: cs =>
      simp only [JSString.indexOf.go]
      split
      · rename_i hp
        simp [hp]
      · rename_i hp
        simp only [hp, Bool.false_eq_true, iff_false]
        exact indexOf_go_ne_zero cs (d :: ds) 1 (by omega)

/-- `slice(0, n)` is a text of length `n` exactly when that text is a prefix. -/
theorem slice_zero_eq_iff_isPrefixOf (s t : String) (n : Int) (hn0 : 0 ≤ n) (hn : n.toNat = t.toList.length) :
    JSString.slice s 0 n = t ↔ t.toList.isPrefixOf s.toList = true := by
  have hs : (JSString.slice s 0 n).toList = s.toList.take t.toList.length := by
    have hn' : ¬ (n < 0) := by omega
    have h0 : (min (s.length : Int) 0).toNat = 0 := by omega
    simp only [JSString.slice, if_neg hn', lt_irrefl, if_false, String.toList_ofList, h0, List.drop_zero, Nat.sub_zero]
    rw [List.take_eq_take_iff, String.length_toList]
    omega
  rw [List.isPrefixOf_iff_prefix, List.prefix_iff_eq_take]
  constructor
  · intro e
    have := congrArg String.toList e
    rw [hs] at this
    exact this.symm
  · intro e
    apply String.ext
    rw [hs, ← e]

/-- For a text of three characters, `indexOf` answers 0 exactly when `slice(0, 3)` is that text. -/
theorem indexOf_eq_zero_iff_slice (s t : String) (ht : t.toList.length = 3) :
    JSString.indexOf s t = 0 ↔ JSString.slice s 0 3 = t := by
  rw [indexOf_eq_zero_iff_isPrefixOf s t (fun e => by simp [e] at ht), slice_zero_eq_iff_isPrefixOf s t 3 (by decide) (by simp [ht])]

theorem indexOf_dotdot_slash_eq_zero_iff (s : String) : JSString.indexOf s "../" = 0 ↔ JSString.slice s 0 3 = "../" :=
  indexOf_eq_zero_iff_slice s "../" rfl

theorem indexOf_dotdot_backslash_eq_zero_iff (s : String) :
    JSString.indexOf s "..\\" = 0 ↔ JSString.slice s 0 3 = "..\\" :=
  indexOf_eq_zero_iff_slice s "..\\" rfl

end ProtocolRules
