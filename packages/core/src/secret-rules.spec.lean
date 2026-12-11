import «secret-rules.types»

/-! Facts the proofs of `secret-rules.ts` need: how an element of an array a push or an append makes reads. -/

namespace SecretRules

theorem push_getElem!_lt (a : Array Int) (x : Int) (k : Nat) (h : k < a.size) : (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k h]; exact Array.getElem_push_lt h

theorem push_getElem!_eq (a : Array Int) (x : Int) : (a.push x)[a.size]! = x := by
  rw [getElem!_pos (a.push x) a.size (by simp)]; simp

theorem append_getElem!_lt (u v : Array Int) (k : Nat) (h : k < u.size) : (u ++ v)[k]! = u[k]! := by
  rw [getElem!_pos (u ++ v) k (by simp; omega), getElem!_pos u k h]; exact Array.getElem_append_left h

theorem append_getElem!_ge (u v : Array Int) (k : Nat) (h1 : u.size ≤ k) (h2 : k < u.size + v.size) :
    (u ++ v)[k]! = v[k - u.size]! := by
  rw [getElem!_pos (u ++ v) k (by simp; omega), getElem!_pos v (k - u.size) (by omega)]
  exact Array.getElem_append_right h1

/-- lsc writes an array's size as an integer with `NatCast.natCast`, which `omega` reads only as a cast written `↑`. -/
theorem natCastInt (n : Nat) : (@NatCast.natCast Int instNatCastInt n) = ((n : Nat) : Int) := rfl

end SecretRules
