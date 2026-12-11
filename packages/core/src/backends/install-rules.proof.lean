import «install-rules.def»
import «install-rules.spec»

set_option velvet.semantics.termination "total"

open InstallRules

prove_correct isOneFolder by
  velvet_vcgen [isOneFolder] with finish [Pure.isOneFolder]

prove_correct isPortableChar by
  velvet_vcgen [isPortableChar] with finish

prove_correct isLetter by
  velvet_vcgen [isLetter] with finish

prove_correct isDeviceStem by
  velvet_vcgen [isDeviceStem] with finish

prove_correct stemOf by
  velvet_vcgen [stemOf] with finish

prove_correct isPortableName by
  velvet_vcgen [isPortableName] with finish [Pure.isPortableChar, Pure.isDeviceStem, Pure.stemOf]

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

prove_correct glibcAllows by
  velvet_vcgen [glibcAllows] with finish

prove_correct installRemedy by
  velvet_vcgen [installRemedy] with expose_names
  all_goals
    intro h
    unfold Pure.installRemedy
    cases windows <;> simp at h
  case ensures_1.false => simp
  case ensures_2.true => simp [← String.append_assoc]

prove_correct spotFolders by
  velvet_vcgen [spotFolders] with expose_names
  all_goals (simp (config := { decide := true }) at * <;> simp_all)

prove_correct spotPortableNames by
  velvet_vcgen [spotPortableNames] with expose_names
  all_goals (simp (config := { decide := true }) at * <;> simp_all)

prove_correct spotNewerAndOlder by
  velvet_vcgen [spotNewerAndOlder] with expose_names
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue])

prove_correct spotNumbersNotText by
  velvet_vcgen [spotNumbersNotText] with expose_names
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue])

prove_correct spotMissingFieldIsZero by
  velvet_vcgen [spotMissingFieldIsZero] with expose_names
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue])

prove_correct spotUnreadableFieldFails by
  velvet_vcgen [spotUnreadableFieldFails] with expose_names
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue])

prove_correct spotNoFloors by
  velvet_vcgen [spotNoFloors] with expose_names
  all_goals simp_all

prove_correct spotNoGlibcFound by
  velvet_vcgen [spotNoGlibcFound] with expose_names
  all_goals simp_all

prove_correct spotEveryFloor by
  velvet_vcgen [spotEveryFloor] with expose_names
  all_goals
    have e1 : Pure.atLeastFrom "2.38" "2.17" 0 = true := by simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue]
    have e2 : Pure.atLeastFrom "2.38" "2.38" 0 = true := by simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue]
    have e3 : Pure.atLeastFrom "2.35" "2.38" 0 = false := by simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue]
    have e4 : Pure.atLeastFrom "2.39" "2.38" 0 = true := by simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue]
    have e5 : Pure.atLeastFrom "2.39" "2.17" 0 = true := by simp (config := { decide := true }) [Pure.atLeastFrom, Pure.fieldAt, Pure.fieldStart, Pure.fieldEnd, Pure.fieldFrom, Pure.digitValue]
    simp at * <;> (simp only [forall_le_one] at *; simp_all)

prove_correct spotRemedyElsewhere by
  velvet_vcgen [spotRemedyElsewhere] with expose_names
  all_goals simp_all

prove_correct spotOwnRemedy by
  velvet_vcgen [spotOwnRemedy] with expose_names
  all_goals simp_all

prove_correct spotRemedyOnWindows by
  velvet_vcgen [spotRemedyOnWindows] with expose_names
  all_goals simp_all
