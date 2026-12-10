import «release-rules.types»

/-!
Lemmas for the proofs of `release-rules.ts`: one step of `Pure.moduleCount`, and `JSString.slice` on a tag, `v` and a
version.
-/

namespace ReleaseRules

theorem moduleCount_zero (e : Array ArchiveEntry) : Pure.moduleCount e 0 = 0 := by
  rw [Pure.moduleCount]; simp

theorem moduleCount_succ (e : Array ArchiveEntry) (k : Nat) (hk : k < e.size) :
    Pure.moduleCount e (k + 1) = Pure.moduleCount e k + (if Pure.isNativeModule e[k]! = true then 1 else 0) := by
  conv_lhs => rw [Pure.moduleCount]
  have h1 : ¬ (k + 1 = 0 ∨ k + 1 > e.size) := by omega
  simp only [h1, ↓reduceIte, Nat.add_sub_cancel]

theorem v_length : ("v" : String).length = 1 := by decide

theorem slice_v_head (v : String) : JSString.slice ("v" ++ v) 0 1 = "v" := by
  have e0 : (min ((1 + v.length : Nat) : Int) 0).toNat = 0 := by omega
  have e1 : (min ((1 + v.length : Nat) : Int) 1).toNat = 1 := by omega
  simp only [JSString.slice, String.toList_append, String.length_append, v_length,
    show ¬ ((1 : Int) < 0) by decide, show ¬ ((0 : Int) < 0) by decide, ↓reduceIte, e0, e1,
    show ("v" : String).toList = ['v'] by rfl]
  rfl

theorem slice_v_tail (v : String) : JSString.slice ("v" ++ v) 1 ↑("v" ++ v).length = v := by
  have e1 : (min ((1 + v.length : Nat) : Int) 1).toNat = 1 := by omega
  have hn : ¬ (((1 + v.length : Nat) : Int) < 0) := by omega
  have em : (min ((1 + v.length : Nat) : Int) ((1 + v.length : Nat) : Int)).toNat = 1 + v.length := by omega
  simp only [JSString.slice, String.toList_append, String.length_append, v_length,
    show ¬ ((1 : Int) < 0) by decide, hn, ↓reduceIte, e1, em]
  rw [List.take_of_length_le (by simp [String.length_toList])]
  simp

end ReleaseRules
