import «marketplace-rules.types»

namespace MarketplaceRules

theorem getElem!_push_lt (xs : Array Int) (x : Int) (k : Nat) (hk : k < xs.size) :
    (xs.push x)[k]! = xs[k]! := by
  rw [getElem!_pos (xs.push x) k (by simp; omega), getElem!_pos xs k hk, Array.getElem_push_lt hk]

theorem getElem!_push_size (xs : Array Int) (x : Int) :
    (xs.push x)[xs.size]! = x := by
  rw [getElem!_pos (xs.push x) xs.size (by simp), Array.getElem_push_eq]

end MarketplaceRules
