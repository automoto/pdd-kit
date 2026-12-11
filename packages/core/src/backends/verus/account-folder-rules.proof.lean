import «account-folder-rules.def»

set_option velvet.semantics.termination "total"

prove_correct folderVerdict by
  velvet_vcgen [folderVerdict] with (expose_names; finish [Pure.folderVerdict])

/-! chainOf's loop: what a push keeps and adds, and what `contains` says. -/

theorem push_get_lt (a : Array String) (x : String) (k : Nat) (h : k < a.size) : (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k h, Array.getElem_push_lt]

theorem push_get_last (a : Array String) (x : String) : (a.push x)[a.size]! = x := by
  rw [getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]

theorem contains_get (a : Array String) (x : String) : a.contains x = true ↔ ∃ k < a.size, a[k]! = x := by
  rw [Array.contains_iff_mem, Array.mem_iff_getElem]
  constructor
  · rintro ⟨k, hk, e⟩; exact ⟨k, hk, by rw [getElem!_pos a k hk]; exact e⟩
  · rintro ⟨k, hk, e⟩; exact ⟨k, hk, by rw [getElem!_pos a k hk] at e; exact e⟩

set_option maxHeartbeats 2000000 in
prove_correct chainOf by
  velvet_vcgen [chainOf] with (expose_names; try finish)
  all_goals first
    -- A folder already in the chain: every folder up to it is in the chain still.
    | (intro x hx
       by_cases hlt : x < i
       · exact invariant_2 x hlt
       · have hxi : x = i := by omega
         subst hxi
         have hc : chain.contains folders[x]! = true := by simpa using if_cond
         exact (contains_get chain _).mp hc)
    -- A folder pushed: every folder up to it is in the chain.
    | (intro x hx
       by_cases hlt : x < i
       · obtain ⟨k, hk, e⟩ := invariant_2 x hlt
         exact ⟨k, by simp; omega, by rw [push_get_lt chain _ k hk]; exact e⟩
       · have hxi : x = i := by omega
         subst hxi
         exact ⟨chain.size, by simp, push_get_last chain _⟩)
    -- A folder pushed comes after the folder before it on its path, unless it starts one.
    | (intro k hk
       simp only [Array.size_push] at hk
       by_cases hlt : k < chain.size
       · obtain ⟨x, hx, hxs, e, hor⟩ := invariant_3 k hlt
         refine ⟨x, by omega, hxs, by rw [push_get_lt chain _ k hlt]; exact e, ?_⟩
         rcases hor with hs | ⟨y, hy, m, hm, em⟩
         · exact Or.inl hs
         · exact Or.inr ⟨y, hy, m, hm, by rw [push_get_lt chain _ m (by omega)]; exact em⟩
       · have hk' : k = chain.size := by omega
         subst hk'
         refine ⟨i, by omega, by omega, push_get_last chain _, ?_⟩
         by_cases hs : starts[i]! = true
         · exact Or.inl hs
         · right
           have hi : i ≠ 0 := by
             intro h0; subst h0
             rcases require_2 with h | h
             · omega
             · exact hs h
           obtain ⟨m, hm, em⟩ := invariant_2 (i - 1) (by omega)
           exact ⟨i - 1, by omega, m, hm, by rw [push_get_lt chain _ m hm]; exact em⟩)

prove_correct isMine by
  velvet_vcgen [isMine] with (expose_names; finish [Pure.isMine])
