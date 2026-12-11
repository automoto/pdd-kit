import «glibc-floor-rules.def»
import «glibc-floor-rules.spec»

set_option velvet.semantics.termination "total"

open GlibcFloorRules

prove_correct isDigit by
  velvet_vcgen [isDigit] with (expose_names; try finish)

prove_correct isWordChar by
  velvet_vcgen [isWordChar] with (expose_names; try finish)

prove_correct versionEndFrom by
  velvet_vcgen [versionEndFrom] with (expose_names; try finish)

prove_correct versionEnd by
  velvet_vcgen [versionEnd] with (expose_names; try finish)

prove_correct versionsFrom by
  velvet_vcgen [versionsFrom] with (expose_names; try finish)

prove_correct readableFrom by
  velvet_vcgen [readableFrom] with (expose_names; try finish)

prove_correct versionEndOf by
  velvet_vcgen [versionEndOf] with (expose_names; try finish)
  all_goals first
    | (have hl := h_loop
       simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at hl
       obtain ⟨hv, ha⟩ := invariant_3 (by simp [hl.2])
       intro _
       first
         | (refine ⟨?_, by simp_all⟩
            rw [← hv]
            conv_rhs => rw [Pure.versionEndFrom]
            simp_all)
         | (rw [← hv]
            conv_rhs => rw [Pure.versionEndFrom]
            simp_all
            all_goals (split <;> simp_all)))
    | (unfold Pure.versionEnd; simp_all; done)
    | (rcases Nat.lt_or_ge i s.length with h | h
       · have hdn : done = true := by simpa [h] using h_done_with
         simp_all
       · by_cases hdn : done = true
         · simp_all
         · obtain ⟨hv, ha⟩ := invariant_3 hdn
           rw [vef_end s i first prev inGroup h] at hv
           cases inGroup <;> simp_all)

prove_correct glibcVersions by
  velvet_vcgen [glibcVersions] with expose_names
  all_goals (try subst_vars)
  all_goals first
    | omega
    | (simp; done)
    | exact invariant_3
    | (rw [← invariant_2]
       conv_rhs => rw [Pure.versionsFrom]
       simp [show i ≥ text.length by omega])
    | (rw [← invariant_2, versionsFrom_step text i h_loop]
       simp [if_cond, if_cond_1])
    | (rw [← invariant_2, versionsFrom_step text i h_loop]
       simp [if_cond])
    | (intro k hk
       have hv := version_readable text (i + 12) if_cond_1
       push_cast at hv
       simp at hk
       by_cases hkf : k < found.size
       · rw [push_lt found _ k hkf]
         exact invariant_3 k hkf
       · rw [show k = found.size by omega, push_eq]
         exact hv)

prove_correct digitValue by
  velvet_vcgen [digitValue] with finish

prove_correct fieldFrom by
  velvet_vcgen [fieldFrom] with finish

prove_correct fieldEnd by
  velvet_vcgen [fieldEnd] with finish

prove_correct fieldStart by
  velvet_vcgen [fieldStart] with finish

prove_correct fieldAt by
  velvet_vcgen [fieldAt] with finish

prove_correct atLeastFrom by
  velvet_vcgen [atLeastFrom] with finish

prove_correct readField by
  velvet_vcgen [readField] with expose_names
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_done_with)
  all_goals (try subst_vars)
  case h_done_with => simpa using h_loop
  all_goals first
    | omega
    | (intro hf; simp at hf; done)
    | (simp [if_cond]; done)
    | (intro _; rw [← invariant_3 h_loop.1.1, fieldFrom_bad s i acc h_loop.1.2 h_loop.2 if_cond_1])
    | (intro _; rw [← invariant_3 h_loop.1.1, fieldFrom_digit s i acc h_loop.1.2 h_loop.2 if_cond_1])
    | (by_cases hr : readable = true
       · have hs : ¬ (i < s.length ∧ JSString.slice s i (i + 1) ≠ ".") := fun hc => h_done_with ⟨⟨hr, hc.1⟩, hc.2⟩
         simp [hr, if_cond, ← invariant_3 hr, fieldFrom_stop s i acc hs]
       · simp [hr, if_cond, invariant_4 hr])

prove_correct nextStart by
  velvet_vcgen [nextStart] with expose_names
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_done_with)
  all_goals first
    | omega
    | (simp [if_cond]; done)
    | (rw [← invariant_3, fieldEnd_step s i h_loop.1 h_loop.2])
    | (simp only [if_cond, ↓reduceIte]
       rw [← invariant_3, fieldEnd_stop s i invariant_2 h_done_with])
    | simpa using h_loop

prove_correct glibcAtLeast by
  velvet_vcgen [glibcAtLeast] with expose_names
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, not_and] at h_done_with)
  all_goals (try simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond)
  all_goals (try subst_vars)
  all_goals (try simp only [fieldAt_eq] at *)
  case h_done_with => simpa using h_loop
  all_goals first
    | omega
    | (intro hf; simp at hf; done)
    | (rw [fieldStart_succ])
    | (rw [Pure.fieldStart]; simp)
    | (by_cases ho : «open» = true
       · obtain ⟨ha, hk⟩ := invariant_3 ho
         rw [atLeastFrom_end version floor k (by have := h_done_with ho; omega)] at hk
         rw [ha, hk]
       · exact invariant_4 ho)
    | (intro _
       obtain ⟨_, hk⟩ := invariant_3 h_loop.1
       rw [← hk, atLeastFrom_bad version floor k h_loop.2 if_cond])
    | (intro _
       obtain ⟨_, hk⟩ := invariant_3 h_loop.1
       rw [← hk, atLeastFrom_diff version floor k h_loop.2 if_cond if_cond_1])
    | (intro ho
       obtain ⟨ha, hk⟩ := invariant_3 ho
       exact ⟨ha, by rw [← hk, atLeastFrom_same version floor k h_loop.2 if_cond (by simpa using if_cond_1)]⟩)
    | simp

prove_correct floorIndex by
  velvet_vcgen [floorIndex] with (expose_names; try finish)
  case ensures_6 =>
    intro hb h
    have h3 : best < (k : Int) := invariant_3
    have hk : k = versions.size := by omega
    have hbs : best.toNat < versions.size := by omega
    constructor
    · intro hh j hj
      exact atLeastFrom_trans _ _ _ hh (invariant_6 hb j (by omega))
    · intro hall
      exact hall _ hbs
  case invariant_6 =>
    intro _ j hj
    simp only [Int.toNat_natCast]
    have hb : 0 ≤ best := by simp at if_cond; omega
    have h3 : best < (k : Int) := invariant_3
    have hbs : best.toNat < versions.size := by omega
    have hna : Pure.atLeastFrom versions[best.toNat]! versions[k]! 0 = false := by
      rw [← invariant_5 hb, ← ensures_1]; simpa using if_cond_1
    have hkb : Pure.atLeastFrom versions[k]! versions[best.toNat]! 0 = true := by
      rcases atLeastFrom_total versions[best.toNat]! versions[k]! 0 (require_1 _ hbs) (require_1 _ h_loop) with h | h
      · rw [hna] at h; exact absurd h (by simp)
      · exact h
    by_cases hjk : j < k
    · exact atLeastFrom_trans _ _ _ hkb (invariant_6 hb j hjk)
    · rw [show j = k by omega]
      exact atLeastFrom_refl _ 0 (require_1 _ h_loop)
  case invariant_7 =>
    intro _ j hj hjk
    have hj' : j < k := by exact_mod_cast hj
    simp only [Int.toNat_natCast] at hjk
    have hb : 0 ≤ best := by simp at if_cond; omega
    have hna : Pure.atLeastFrom versions[best.toNat]! versions[k]! 0 = false := by
      rw [← invariant_5 hb, ← ensures_1]; simpa using if_cond_1
    have := atLeastFrom_trans _ _ _ (invariant_6 hb j hj') hjk
    rw [hna] at this
    simp at this
  case invariant_6 =>
    intro _ j hj
    simp only [Int.toNat_natCast]
    have hb : best < 0 := by simpa using if_cond_1
    have hk0 : k = 0 := invariant_4.mp hb
    rw [show j = k by omega]
    exact atLeastFrom_refl _ 0 (require_1 _ h_loop)

prove_correct machineOf by
  velvet_vcgen [machineOf] with (expose_names; try finish)

prove_correct platformOf by
  velvet_vcgen [platformOf] with (expose_names; try finish)
  simp [Pure.platformOf]

prove_correct spotVersionsInOrder by
  velvet_vcgen [spotVersionsInOrder] with expose_names
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.versionsFrom, Pure.versionEnd, Pure.versionEndFrom])

prove_correct spotNamesRefused by
  velvet_vcgen [spotNamesRefused] with expose_names
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.versionsFrom, Pure.versionEnd, Pure.versionEndFrom])

prove_correct spotLastGroupDropped by
  velvet_vcgen [spotLastGroupDropped] with expose_names
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.versionsFrom, Pure.versionEnd, Pure.versionEndFrom])

prove_correct spotWordCharacters by
  velvet_vcgen [spotWordCharacters] with expose_names
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.versionsFrom, Pure.versionEnd, Pure.versionEndFrom])

prove_correct spotTrailingDot by
  velvet_vcgen [spotTrailingDot] with expose_names
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.versionsFrom, Pure.versionEnd, Pure.versionEndFrom])

prove_correct spotNewestByNumber by
  velvet_vcgen [spotNewestByNumber] with expose_names
  case require_1 =>
    intro j hj
    simp at hj
    rcases (by omega : j = 0 ∨ j = 1 ∨ j = 2) with rfl | rfl | rfl <;> simp (config := { decide := true }) [Pure.readableFrom]
  case ensures_1 =>
    have e1 : Pure.atLeastFrom "2.4" "2.34" 0 = false := by simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue]
    have e2 : Pure.atLeastFrom "2.17" "2.34" 0 = false := by simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue]
    have h0 : 0 ≤ a := by simp at ensures_3; omega
    have hlt : a < 3 := by simpa using ensures_2
    rcases (by omega : a = 0 ∨ a = 1 ∨ a = 2) with rfl | rfl | rfl
    · have := ensures_4 h0 1 (by simp); simp [e1] at this
    · rfl
    · have := ensures_4 h0 1 (by simp); simp [e2] at this

prove_correct spotFirstOfEqual by
  velvet_vcgen [spotFirstOfEqual] with expose_names
  case require_1 =>
    intro j hj
    simp at hj
    rcases (by omega : j = 0 ∨ j = 1 ∨ j = 2) with rfl | rfl | rfl <;> simp (config := { decide := true }) [Pure.readableFrom]
  case ensures_1 =>
    have e1 : Pure.atLeastFrom "2.38" "2.038" 0 = true := by simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue]
    have e2 : Pure.atLeastFrom "2.4" "2.38" 0 = false := by simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue]
    have h0 : 0 ≤ a := by simp at ensures_3; omega
    have hlt : a < 3 := by simpa using ensures_2
    rcases (by omega : a = 0 ∨ a = 1 ∨ a = 2) with rfl | rfl | rfl
    · rfl
    · have := ensures_5 h0 0 (by simp); simp [e1] at this
    · have := ensures_4 h0 0 (by simp); simp [e2] at this

prove_correct spotThirdField by
  velvet_vcgen [spotThirdField] with expose_names
  case require_1 =>
    intro j hj
    simp at hj
    rcases (by omega : j = 0 ∨ j = 1) with rfl | rfl <;> simp (config := { decide := true }) [Pure.readableFrom]
  case ensures_1 =>
    have e1 : Pure.atLeastFrom "2.17" "2.17.1" 0 = false := by simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue]
    have h0 : 0 ≤ a := by simp at ensures_3; omega
    have hlt : a < 2 := by simpa using ensures_2
    rcases (by omega : a = 0 ∨ a = 1) with rfl | rfl
    · have := ensures_4 h0 1 (by simp); simp [e1] at this
    · rfl

prove_correct spotNoVersions by
  velvet_vcgen [spotNoVersions] with (expose_names; try finish)

prove_correct spotPlatforms by
  velvet_vcgen [spotPlatforms] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotMachines by
  velvet_vcgen [spotMachines] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotDigitValues by
  velvet_vcgen [spotDigitValues] with (expose_names; try finish)
  all_goals simp (config := { decide := true })
