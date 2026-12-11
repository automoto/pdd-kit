import «account-folder-rules.test.def»

set_option velvet.semantics.termination "total"

/-- What `contains` says of an array of names: one of its places holds the name. -/
theorem contains_get (a : Array String) (x : String) : a.contains x = true ↔ ∃ k < a.size, a[k]! = x := by
  rw [Array.contains_iff_mem, Array.mem_iff_getElem]
  constructor
  · rintro ⟨k, hk, e⟩; exact ⟨k, hk, by rw [getElem!_pos a k hk]; exact e⟩
  · rintro ⟨k, hk, e⟩; exact ⟨k, hk, by rw [getElem!_pos a k hk] at e; exact e⟩

prove_correct spotLinkRefused by
  velvet_vcgen [spotLinkRefused] with (expose_names; try finish)
  unfold Pure.spotLinkRefused
  grind

prove_correct spotMissingRefused by
  velvet_vcgen [spotMissingRefused] with (expose_names; try finish)
  unfold Pure.spotMissingRefused
  grind

prove_correct spotNoOwners by
  velvet_vcgen [spotNoOwners] with (expose_names; try finish)
  unfold Pure.spotNoOwners
  grind

prove_correct spotOwnPrivate by
  velvet_vcgen [spotOwnPrivate] with (expose_names; try finish)
  unfold Pure.spotOwnPrivate
  grind

prove_correct spotOwnOtherUser by
  velvet_vcgen [spotOwnOtherUser] with (expose_names; try finish)
  unfold Pure.spotOwnOtherUser
  grind

prove_correct spotOwnGroupRead by
  velvet_vcgen [spotOwnGroupRead] with (expose_names; try finish)
  unfold Pure.spotOwnGroupRead
  grind

prove_correct spotOwnSetGroupId by
  velvet_vcgen [spotOwnSetGroupId] with (expose_names; try finish)
  unfold Pure.spotOwnSetGroupId
  grind

prove_correct spotWayRoot by
  velvet_vcgen [spotWayRoot] with (expose_names; try finish)
  unfold Pure.spotWayRoot
  grind

prove_correct spotWayOtherUser by
  velvet_vcgen [spotWayOtherUser] with (expose_names; try finish)
  unfold Pure.spotWayOtherUser
  grind

prove_correct spotWayGroupWrite by
  velvet_vcgen [spotWayGroupWrite] with (expose_names; try finish)
  unfold Pure.spotWayGroupWrite
  grind

prove_correct spotWayOtherWrite by
  velvet_vcgen [spotWayOtherWrite] with (expose_names; try finish)
  unfold Pure.spotWayOtherWrite
  grind

prove_correct spotWaySticky by
  velvet_vcgen [spotWaySticky] with (expose_names; try finish)
  unfold Pure.spotWaySticky
  grind

prove_correct spotWayGroupRead by
  velvet_vcgen [spotWayGroupRead] with (expose_names; try finish)
  unfold Pure.spotWayGroupRead
  grind

prove_correct spotChainHoldsEveryFolder by
  velvet_vcgen [spotChainHoldsEveryFolder] with (expose_names; try finish)
  unfold Pure.spotChainHoldsEveryFolder
  obtain ⟨h1, -, -, -⟩ := chainOf_spec #["/", "/a", "/", "/b"] #[true, false, true, false] ⟨rfl, Or.inr rfl⟩
  exact (contains_get _ _).mpr (h1 3 (by decide))

prove_correct spotChainNothingElse by
  velvet_vcgen [spotChainNothingElse] with (expose_names; try finish)
  unfold Pure.spotChainNothingElse
  obtain ⟨-, h2, -, -⟩ := chainOf_spec #["/", "/a"] #[true, false] ⟨rfl, Or.inr rfl⟩
  apply Bool.eq_false_iff.mpr
  intro hc
  obtain ⟨k, hk, e⟩ := (contains_get _ _).mp hc
  obtain ⟨x, hx, ex⟩ := h2 k hk
  rw [e] at ex
  have : x = 0 ∨ x = 1 := by simp at hx; omega
  rcases this with rfl | rfl <;> simp at ex

prove_correct spotChainRootFirst by
  velvet_vcgen [spotChainRootFirst] with (expose_names; try finish)
  unfold Pure.spotChainRootFirst
  obtain ⟨h1, -, -, h4⟩ := chainOf_spec #["/", "/a"] #[true, false] ⟨rfl, Or.inr rfl⟩
  obtain ⟨k0, hk0, -⟩ := h1 0 (by decide)
  have hpos : (chainOf #["/", "/a"] #[true, false]).size > 0 := by omega
  obtain ⟨x, hx, -, e, hor⟩ := h4 0 hpos
  have : x = 0 ∨ x = 1 := by simp at hx; omega
  simp only [hpos, ↓reduceIte]
  rcases this with rfl | rfl
  · rw [e]; rfl
  · rcases hor with hs | ⟨y, -, m, hm, -⟩
    · simp at hs
    · omega

prove_correct spotMineItself by
  velvet_vcgen [spotMineItself] with (expose_names; try finish)
  unfold Pure.spotMineItself
  rw [Bool.eq_iff_iff, isMine_spec]
  decide +kernel

prove_correct spotMineBelow by
  velvet_vcgen [spotMineBelow] with (expose_names; try finish)
  unfold Pure.spotMineBelow
  rw [Bool.eq_iff_iff, isMine_spec]
  decide +kernel

prove_correct spotMineSibling by
  velvet_vcgen [spotMineSibling] with (expose_names; try finish)
  unfold Pure.spotMineSibling
  rw [Bool.eq_iff_iff, isMine_spec]
  decide +kernel

prove_correct spotMineAbove by
  velvet_vcgen [spotMineAbove] with (expose_names; try finish)
  unfold Pure.spotMineAbove
  rw [Bool.eq_iff_iff, isMine_spec]
  decide +kernel
