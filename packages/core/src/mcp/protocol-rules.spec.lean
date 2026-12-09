import «protocol-rules.types»

/-! Facts the proof of `insideFolder` needs: its code asks `slice(0, 2) !== ".."`, its contract asks `indexOf("..") !== 0`,
and both say whether the path starts with `..`. -/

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

theorem indexOf_go_cons (c : Char) (cs sub : List Char) (k : Nat) :
    JSString.indexOf.go (c :: cs) sub k = if sub.isPrefixOf (c :: cs) then (k : Int) else JSString.indexOf.go cs sub (k + 1) := by
  simp only [JSString.indexOf.go]

theorem dotdot_toList : "..".toList = ['.', '.'] := rfl

theorem indexOf_dotdot_eq_zero_iff_slice (s : String) :
    JSString.indexOf s ".." = 0 ↔ JSString.slice s 0 2 = ".." := by
  unfold JSString.indexOf JSString.slice
  rw [dotdot_toList]
  constructor
  · intro h
    have hs : String.ofList (s.toList.take 2) = String.ofList ['.', '.'] → String.ofList (s.toList.take 2) = ".." := fun e => e
    apply hs
    congr 1
    match hl : s.toList with
    | [] => simp [hl, JSString.indexOf.go] at h
    | [a] =>
      rw [hl] at h
      simp [JSString.indexOf.go, List.isPrefixOf] at h
    | a :: b :: rest =>
      rw [hl, indexOf_go_cons] at h
      split at h
      · rename_i hp
        simp [List.isPrefixOf] at hp
        obtain ⟨h1, h2⟩ := hp
        subst h1
        subst h2
        rfl
      · exact absurd h (indexOf_go_ne_zero _ _ 1 (by omega))
  · intro h
    have h2 : s.toList.take 2 = ['.', '.'] := by
      have := congrArg String.toList h
      simpa [String.toList_ofList] using this
    match hl : s.toList with
    | [] => simp [hl] at h2
    | [a] => simp [hl] at h2
    | a :: b :: rest =>
      rw [hl] at h2
      simp at h2
      simp [JSString.indexOf.go, List.isPrefixOf, h2]

end ProtocolRules
