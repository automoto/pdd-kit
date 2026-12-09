import «protocol-rules.def»
import «protocol-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct negotiateVersion by
  velvet_vcgen [negotiateVersion] with (expose_names; try finish)
  · rintro ⟨i, hi, he⟩
    have hmem : requested ∈ versions := by
      rw [getElem!_pos versions i hi] at he
      exact he ▸ Array.getElem_mem hi
    simp only [Pure.negotiateVersion, Array.contains_iff_mem.mpr hmem, ite_true]
  · intro hn
    have hnot : ¬ requested ∈ versions := by
      intro hmem
      obtain ⟨i, hi, he⟩ := Array.mem_iff_getElem.mp hmem
      exact hn ⟨i, hi, by rw [getElem!_pos versions i hi]; exact he⟩
    have hc : versions.contains requested = false := by
      cases h : versions.contains requested with
      | false => rfl
      | true => exact absurd (Array.contains_iff_mem.mp h) hnot
    simp only [Pure.negotiateVersion, hc, Bool.false_eq_true, ite_false]
  · by_cases hmem : requested ∈ versions
    · obtain ⟨i, hi, he⟩ := Array.mem_iff_getElem.mp hmem
      refine ⟨i, hi, ?_⟩
      rw [getElem!_pos versions i hi, he]
      simp only [Pure.negotiateVersion, Array.contains_iff_mem.mpr hmem, ite_true]
    · have hc : versions.contains requested = false := by
        cases h : versions.contains requested with
        | false => rfl
        | true => exact absurd (Array.contains_iff_mem.mp h) hmem
      refine ⟨0, require_1, ?_⟩
      simp only [Pure.negotiateVersion, hc, Bool.false_eq_true, ite_false]

prove_correct insideFolder by
  velvet_vcgen [insideFolder] with (expose_names; try finish)
  all_goals
    simp only [Pure.insideFolder, ProtocolRules.indexOf_dotdot_slash_eq_zero_iff,
      ProtocolRules.indexOf_dotdot_backslash_eq_zero_iff, decide_eq_true_eq]
    cases isAbsolute <;> simp
