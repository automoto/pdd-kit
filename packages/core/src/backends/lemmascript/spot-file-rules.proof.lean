import «spot-file-rules.def»

set_option velvet.semantics.termination "total"

/-! selectSpotFiles's loops: a file pushed is the list's last, the ones before it stay, and a list holds a file at a place. -/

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
prove_correct selectSpotFiles by
  velvet_vcgen [selectSpotFiles] with (expose_names; try finish)
  all_goals first
    -- A unit file that is there, pushed: it and every one before it are read.
    | (intro x hx hp
       by_cases hlt : x < i
       · obtain ⟨k, hk, e⟩ := invariant_4 x hlt hp
         exact ⟨k, by simp; omega, by rw [push_get_lt files _ k hk]; exact e⟩
       · have hxi : x = i := by omega
         subst hxi
         exact ⟨files.size, by simp, push_get_last files _⟩)
    -- A unit file not pushed: it isn't there, or it is read already.
    | (intro x hx hp
       by_cases hlt : x < i
       · exact invariant_4 x hlt hp
       · have hxi : x = i := by omega
         subst hxi
         have hc : files.contains found[x]!.file = true := by simp_all
         exact (contains_get files _).mp hc)
    -- A marked beside file that isn't a unit file, pushed: it and every one before it are read.
    | (intro x hx hm hnot
       by_cases hlt : x < j
       · obtain ⟨k, hk, e⟩ := invariant_11 x hlt hm hnot
         exact ⟨k, by simp; omega, by rw [push_get_lt files _ k hk]; exact e⟩
       · have hxj : x = j := by omega
         subst hxj
         exact ⟨files.size, by simp, push_get_last files _⟩)
    -- A beside file not pushed: it isn't marked, it is a unit file, or it is read already.
    | (intro x hx hm hnot
       by_cases hlt : x < j
       · exact invariant_11 x hlt hm hnot
       · have hxj : x = j := by omega
         subst hxj
         simp only [Bool.and_eq_true, Bool.not_eq_true', not_and, Bool.not_eq_false] at if_cond
         by_cases hn : names.contains found[x]!.beside = true
         · obtain ⟨m, hm', e⟩ := (contains_get names _).mp hn
           exact absurd (by rw [← invariant_9 m (by omega)]; exact e) (hnot m (by omega))
         · have hc : files.contains found[x]!.beside = true := by
             by_contra hf; simp_all
           exact (contains_get files _).mp hc)
    -- A beside file pushed: it is the marked one at j, which no unit file is.
    | (intro k hk
       simp only [Array.size_push] at hk
       by_cases hlt : k < files.size
       · obtain ⟨x, hx, h⟩ := invariant_12 k hlt
         refine ⟨x, hx, ?_⟩
         rw [push_get_lt files _ k hlt]
         rcases h with h | ⟨h1, h2, h3, h4⟩
         · exact Or.inl h
         · exact Or.inr ⟨by omega, h2, h3, h4⟩
       · have hk' : k = files.size := by omega
         subst hk'
         simp only [Bool.and_eq_true, Bool.not_eq_true'] at if_cond
         refine ⟨j, h_loop, Or.inr ⟨by omega, if_cond.1.1, ?_, push_get_last files _⟩⟩
         intro m hm e
         have hn : names.contains found[j]!.beside = true :=
           (contains_get names _).mpr ⟨m, by omega, by rw [invariant_9 m hm]; exact e⟩
         simp_all)
    -- Nothing pushed: each file read is one it was.
    | (intro k hk
       obtain ⟨x, hx, h⟩ := invariant_12 k hk
       refine ⟨x, hx, ?_⟩
       rcases h with h | ⟨h1, h2, h3, h4⟩
       · exact Or.inl h
       · exact Or.inr ⟨by omega, h2, h3, h4⟩)

prove_correct spotRefutesOnly by
  velvet_vcgen [spotRefutesOnly] with (expose_names; try finish)
  exact ensures_2 0 (by decide) (by decide) (by decide)

prove_correct spotUnmarked by
  velvet_vcgen [spotUnmarked] with (expose_names; try finish)

prove_correct spotUnitThere by
  velvet_vcgen [spotUnitThere] with (expose_names; try finish)
  exact ensures_1 0 (by decide) (by decide)

prove_correct spotUnitMissing by
  velvet_vcgen [spotUnitMissing] with (expose_names; try finish)

set_option maxHeartbeats 2000000 in
prove_correct spotBesideListed by
  velvet_vcgen [spotBesideListed] with (expose_names; try finish)
  intro k hk he
  obtain ⟨x, hx, h⟩ := ensures_3 k hk
  have hx2 : x = 0 ∨ x = 1 := by simp at hx; omega
  rcases hx2 with rfl | rfl
  · rcases h with ⟨_, e⟩ | ⟨_, hn, _⟩
    · rw [he] at e; exact absurd e (by decide)
    · exact hn 1 (by decide) (by decide)
  · rcases h with ⟨hp, _⟩ | ⟨hm, _⟩
    · exact absurd hp (by decide)
    · exact absurd hm (by decide)

set_option maxHeartbeats 2000000 in
prove_correct spotSharedBeside by
  velvet_vcgen [spotSharedBeside] with (expose_names; try finish)
