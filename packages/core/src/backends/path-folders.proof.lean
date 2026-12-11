import «path-folders.def»
import «path-folders.spec»

set_option velvet.semantics.termination "total"

prove_correct isTrimSpace by
  velvet_vcgen [isTrimSpace] with (expose_names; try finish)

prove_correct firstKept by
  velvet_vcgen [firstKept] with (expose_names; try finish)

prove_correct lastKept by
  velvet_vcgen [lastKept] with (expose_names; try finish)

prove_correct trimSpec by
  velvet_vcgen [trimSpec] with (expose_names; try finish)

prove_correct trimmed by
  velvet_vcgen [trimmed] with (expose_names; try finish)
  all_goals first
    | (unfold Pure.trimSpec; rw [h_done_with, h_done_with_1])
    | (refine invariant_6.symm.trans ?_
       apply PathFolders.lastKept_stop
       rintro ⟨_, _, h⟩
       subst ensures_1
       simp [h] at if_cond)
    | (refine Eq.trans ?_ invariant_6
       symm
       apply PathFolders.lastKept_succ text _ «end» (by omega) (by exact_mod_cast h_loop)
       subst ensures_1
       simpa using if_cond)
    | (refine Eq.trans ?_ invariant_2
       symm
       apply PathFolders.firstKept_succ text start h_loop
       subst ensures_1
       simpa using if_cond)
    | (refine invariant_2.symm.trans ?_
       apply PathFolders.firstKept_stop
       rintro ⟨_, h⟩
       subst ensures_1
       simp [h] at if_cond)
    | (refine invariant_2.symm.trans ?_
       apply PathFolders.firstKept_stop
       rintro ⟨h, _⟩
       omega)
    | (refine invariant_6.symm.trans ?_
       apply PathFolders.lastKept_stop
       intro hh
       obtain ⟨_, h2, _⟩ := hh
       exact absurd (by exact_mod_cast h2) h_loop)

prove_correct keptFolder by
  velvet_vcgen [keptFolder] with (expose_names; try finish)

prove_correct readWindowsFrom by
  velvet_vcgen [readWindowsFrom] with (expose_names; try finish)

prove_correct windowsPathFolders by
  velvet_vcgen [windowsPathFolders] with (expose_names; try finish)
  all_goals
    first
      | (rw [← invariant_2, PathFolders.rwf_end path i _ _ _ (by omega)]; clear invariant_2
         unfold Pure.keptFolder; subst_vars; simp_all)
      | (rw [← invariant_2, PathFolders.rwf_step path i _ _ _ h_loop]; clear invariant_2
         unfold Pure.keptFolder; subst_vars; simp_all)

prove_correct readPosixFrom by
  velvet_vcgen [readPosixFrom] with (expose_names; try finish)

prove_correct posixPathFolders by
  velvet_vcgen [posixPathFolders] with (expose_names; try finish)
  all_goals
    first
      | (rw [← invariant_2, PathFolders.rpf_end path i _ _ (by omega)]; clear invariant_2; simp_all)
      | (rw [← invariant_2, PathFolders.rpf_step path i _ _ h_loop]; clear invariant_2; simp_all)

prove_correct isSeparator by
  velvet_vcgen [isSeparator] with (expose_names; try finish)
  simp [Pure.isSeparator]

prove_correct isDriveLetter by
  velvet_vcgen [isDriveLetter] with (expose_names; try finish)
  simp [Pure.isDriveLetter]

prove_correct qualified by
  velvet_vcgen [qualified] with (expose_names; try finish)
  exact PathFolders.qualified_iff path

prove_correct rooted by
  velvet_vcgen [rooted] with (expose_names; try finish)
  simp [Pure.rooted]

prove_correct keptQualified by
  velvet_vcgen [keptQualified] with (expose_names; try finish)

prove_correct keptRooted by
  velvet_vcgen [keptRooted] with (expose_names; try finish)

prove_correct windowsAbsoluteFolders by
  velvet_vcgen [windowsAbsoluteFolders] with (expose_names; try finish)
  subst_vars; rfl

prove_correct posixAbsoluteFolders by
  velvet_vcgen [posixAbsoluteFolders] with (expose_names; try finish)
  subst_vars; rfl

prove_correct plainFolder by
  velvet_vcgen [plainFolder] with (expose_names; try finish)
  simp [Pure.plainFolder]

prove_correct quotedFolder by
  velvet_vcgen [quotedFolder] with (expose_names; try finish)
  simp [Pure.quotedFolder]

prove_correct windowsText by
  velvet_vcgen [windowsText] with (expose_names; try finish)

prove_correct windowsPathText by
  velvet_vcgen [windowsPathText] with (expose_names; try finish)
  · intro hp
    rw [PathFolders.windowsPathText_eq, PathFolders.readWindowsFrom_eq, List.drop_zero,
      PathFolders.readWin_textWin _ _ (PathFolders.forall_mem_of_index folders (fun f => Pure.plainFolder f = true) hp)]
    simp
  · exact PathFolders.windowsPathText_text folders

prove_correct posixText by
  velvet_vcgen [posixText] with (expose_names; try finish)

prove_correct posixPathText by
  velvet_vcgen [posixPathText] with (expose_names; try finish)
  · intro hne hp
    have hc := PathFolders.forall_mem_of_index folders
      (fun f => Pure.rooted f = true ∧ JSString.indexOf f ":" < 0) hp
    rw [PathFolders.posixPathText_eq, PathFolders.readPosixFrom_eq, List.drop_zero,
      PathFolders.readPos_textPos _ _ (by intro e; have := congrArg List.length e; rw [Array.length_toList, List.length_nil] at this; omega)
        (fun f hf => (PathFolders.indexOf_single_neg f ':').mp (by rw [← PathFolders.colon_lit]; exact (hc f hf).2))]
    simp
  · exact PathFolders.posixPathText_text folders


prove_correct absolutePathText by
  velvet_vcgen [absolutePathText] with (expose_names; try finish)
  · intro _
    rw [ensures_1_1 (by rw [ensures_1]; exact PathFolders.keptQualified_plain path), ensures_1]
  · simp only [if_cond, ↓reduceIte]
    rw [ensures_2_1, ← ensures_1, PathFolders.windowsText_eq',
      PathFolders.textWin_eq_empty _ (PathFolders.forall_mem_of_index a _ (fun k hk => PathFolders.qualified_ne _ (ensures_2 k hk)))]
    simp
  · intro _ hpos
    rw [ensures_1_1 (by rw [ensures_1]; exact hpos)
      (fun k hk => ⟨ensures_2 k hk, by rw [ensures_1] at hk ⊢; exact PathFolders.keptRooted_no_colon path k hk⟩), ensures_1]
  · simp only [if_cond]
    rw [ensures_2_1, ← ensures_1, PathFolders.posixText_eq',
      PathFolders.textPos_eq_empty _ (PathFolders.forall_mem_of_index a _ (fun k hk => PathFolders.rooted_ne _ (ensures_2 k hk)))]
    simp

/-! The SPOTs follow from the contracts above: the readers are computed, and `qualified` is decided by its contract. -/

/-- A path that starts with a drive letter, `:` and a separator is qualified. -/
theorem qualified_drive (path : String)
    (h : Pure.isDriveLetter (JSString.slice path 0 1) = true ∧ JSString.slice path 1 2 = ":" ∧
      Pure.isSeparator (JSString.slice path 2 3) = true) :
    Pure.qualified path = true :=
  (PathFolders.qualified_iff path).mpr (Or.inl h)

/-- A path that starts neither with a drive letter, `:` and a separator nor with two separators isn't. -/
theorem not_qualified_start (path : String)
    (hd : ¬ (Pure.isDriveLetter (JSString.slice path 0 1) = true ∧ JSString.slice path 1 2 = ":" ∧
      Pure.isSeparator (JSString.slice path 2 3) = true))
    (hs : ¬ (Pure.isSeparator (JSString.slice path 0 1) = true ∧ Pure.isSeparator (JSString.slice path 1 2) = true)) :
    Pure.qualified path = false := by
  rw [Bool.eq_false_iff]
  intro h
  rcases (PathFolders.qualified_iff path).mp h with h1 | ⟨h1, h2, _⟩
  · exact hd h1
  · exact hs ⟨h1, h2⟩

prove_correct spotWindowsOrder by
  velvet_vcgen [spotWindowsOrder] with (expose_names; try finish)
  have hr : Pure.readWindowsFrom "C:\\a;D:\\b" 0 false "" #[] = #["C:\\a", "D:\\b"] := by
    simp (config := { decide := true }) [Pure.readWindowsFrom, Pure.keptFolder, Pure.trimSpec, Pure.firstKept,
      Pure.lastKept, JSString.slice]
  rw [ensures_1, hr, Pure.keptQualified]
  simp [qualified_drive "C:\\a" (by decide), qualified_drive "D:\\b" (by decide)]

prove_correct spotQuotedSemicolon by
  velvet_vcgen [spotQuotedSemicolon] with (expose_names; try finish)
  have hr : Pure.readWindowsFrom "\"D:\\x;y\";C:\\z" 0 false "" #[] = #["D:\\x;y", "C:\\z"] := by
    simp (config := { decide := true }) [Pure.readWindowsFrom, Pure.keptFolder, Pure.trimSpec, Pure.firstKept,
      Pure.lastKept, JSString.slice]
  rw [ensures_1, hr, Pure.keptQualified]
  simp [qualified_drive "D:\\x;y" (by decide), qualified_drive "C:\\z" (by decide)]

prove_correct spotRelativeDropped by
  velvet_vcgen [spotRelativeDropped] with (expose_names; try finish)
  have hr : Pure.readWindowsFrom ".;tools;\\tools;C:tools;;" 0 false "" #[] = #[".", "tools", "\\tools", "C:tools"] := by
    simp (config := { decide := true }) [Pure.readWindowsFrom, Pure.keptFolder, Pure.trimSpec, Pure.firstKept,
      Pure.lastKept, JSString.slice]
  rw [ensures_1, hr, Pure.keptQualified]
  simp [not_qualified_start "." (by decide) (by decide), not_qualified_start "tools" (by decide) (by decide),
    not_qualified_start "\\tools" (by decide) (by decide), not_qualified_start "C:tools" (by decide) (by decide)]

prove_correct spotShareKept by
  velvet_vcgen [spotShareKept] with (expose_names; try finish)
  have hr : Pure.readWindowsFrom "\\\\server\\share\\bin" 0 false "" #[] = #["\\\\server\\share\\bin"] := by
    simp (config := { decide := true }) [Pure.readWindowsFrom, Pure.keptFolder, Pure.trimSpec, Pure.firstKept,
      Pure.lastKept, JSString.slice]
  have hq : Pure.qualified "\\\\server\\share\\bin" = true := by
    refine (PathFolders.qualified_iff _).mpr (Or.inr ⟨by decide, by decide, 8, by omega, by decide, ?_, by decide, by decide⟩)
    intro k h1 h2
    have : k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 := by omega
    rcases this with rfl | rfl | rfl | rfl | rfl | rfl <;> decide
  rw [ensures_1, hr, Pure.keptQualified]
  simp [hq]

prove_correct spotFolderTrimmed by
  velvet_vcgen [spotFolderTrimmed] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.readWindowsFrom, Pure.keptFolder, Pure.trimSpec, Pure.firstKept,
    Pure.lastKept, JSString.slice]

prove_correct spotTrimmed by
  velvet_vcgen [spotTrimmed] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.trimSpec, Pure.firstKept, Pure.lastKept, JSString.slice]

prove_correct spotDriveSlash by
  velvet_vcgen [spotDriveSlash] with (expose_names; try finish)
  unfold Pure.spotDriveSlash
  exact qualified_drive "C:/x" (by decide)

prove_correct spotDriveRelative by
  velvet_vcgen [spotDriveRelative] with (expose_names; try finish)
  unfold Pure.spotDriveRelative
  exact not_qualified_start "C:x" (by decide) (by decide)

prove_correct spotServerOnly by
  velvet_vcgen [spotServerOnly] with (expose_names; try finish)
  unfold Pure.spotServerOnly
  rw [Bool.eq_false_iff]
  intro h
  rcases (PathFolders.qualified_iff _).mp h with ⟨h1, _, _⟩ | ⟨_, _, j, _, hs, _⟩
  · revert h1; decide
  · obtain ⟨hl, hc⟩ := (PathFolders.isSep_at _ j).mp hs
    have : j < 8 := by simpa using hl
    have : j = 0 ∨ j = 1 ∨ j = 2 ∨ j = 3 ∨ j = 4 ∨ j = 5 ∨ j = 6 ∨ j = 7 := by omega
    rcases this with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> first | omega | simp at hc

prove_correct spotShareEmpty by
  velvet_vcgen [spotShareEmpty] with (expose_names; try finish)
  unfold Pure.spotShareEmpty
  rw [Bool.eq_false_iff]
  intro h
  rcases (PathFolders.qualified_iff _).mp h with ⟨h1, _, _⟩ | ⟨_, _, j, hj, hs, hall, _, hns⟩
  · revert h1; decide
  · by_cases h8 : j ≤ 8
    · have : j = 3 ∨ j = 4 ∨ j = 5 ∨ j = 6 ∨ j = 7 ∨ j = 8 := by omega
      rcases this with rfl | rfl | rfl | rfl | rfl | rfl
      all_goals first | (revert hs; decide) | (revert hns; decide)
    · exact hall 8 (by omega) (by omega) (by decide)

prove_correct spotPosixFolders by
  velvet_vcgen [spotPosixFolders] with (expose_names; try finish)
  have hr : Pure.readPosixFrom "/usr/bin::.:rel:/opt/a b " 0 "" #[] = #["/usr/bin", "", ".", "rel", "/opt/a b "] := by
    simp (config := { decide := true }) [Pure.readPosixFrom, JSString.slice]
  rw [ensures_1, hr, Pure.keptRooted]
  simp (config := { decide := true })

prove_correct spotPosixTrailingColon by
  velvet_vcgen [spotPosixTrailingColon] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.readPosixFrom, JSString.slice]

prove_correct spotWindowsText by
  velvet_vcgen [spotWindowsText] with (expose_names; try finish)
  unfold Pure.spotWindowsText
  rw [PathFolders.windowsPathText_text]
  simp (config := { decide := true }) [Pure.windowsText, Pure.quotedFolder]

prove_correct spotWindowsRoundTrip by
  velvet_vcgen [spotWindowsRoundTrip] with (expose_names; try finish)
  have hp : ∀ k < #["C:\\a", "D:\\x;y"].size, Pure.plainFolder #["C:\\a", "D:\\x;y"][k]! = true := by
    intro k hk
    have : k = 0 ∨ k = 1 := by simp at hk; omega
    rcases this with rfl | rfl <;> decide
  rw [ensures_1_1, ensures_1 hp, Pure.keptQualified]
  simp [qualified_drive "C:\\a" (by decide), qualified_drive "D:\\x;y" (by decide)]

prove_correct spotPosixText by
  velvet_vcgen [spotPosixText] with (expose_names; try finish)
  unfold Pure.spotPosixText
  rw [PathFolders.posixPathText_text]
  simp (config := { decide := true }) [Pure.posixText]

prove_correct spotPosixRoundTrip by
  velvet_vcgen [spotPosixRoundTrip] with (expose_names; try finish)
  have hp : ∀ k < #["/a", "/b c"].size,
      Pure.rooted #["/a", "/b c"][k]! = true ∧ JSString.indexOf #["/a", "/b c"][k]! ":" < 0 := by
    intro k hk
    have : k = 0 ∨ k = 1 := by simp at hk; omega
    rcases this with rfl | rfl <;> decide
  rw [ensures_1_1, ensures_1 (by decide) hp]

prove_correct spotPosixOneFolder by
  velvet_vcgen [spotPosixOneFolder] with (expose_names; try finish)
  have hp : ∀ k < #["/a"].size, Pure.rooted #["/a"][k]! = true ∧ JSString.indexOf #["/a"][k]! ":" < 0 := by
    intro k hk
    have : k = 0 := by simp at hk; omega
    subst this; decide
  rw [ensures_1_1, ensures_1 (by decide) hp]

prove_correct spotPosixEmpty by
  velvet_vcgen [spotPosixEmpty] with (expose_names; try finish)
  unfold Pure.spotPosixEmpty
  rw [PathFolders.posixPathText_text]
  simp [Pure.posixText]

prove_correct spotChildPathWindows by
  velvet_vcgen [spotChildPathWindows] with (expose_names; try finish)
  have hr : Pure.readWindowsFrom "C:\\a;tools;\"D:\\x;y\";;" 0 false "" #[] = #["C:\\a", "tools", "D:\\x;y"] := by
    simp (config := { decide := true }) [Pure.readWindowsFrom, Pure.keptFolder, Pure.trimSpec, Pure.firstKept,
      Pure.lastKept, JSString.slice]
  rw [ensures_4]
  simp only [↓reduceIte]
  rw [hr, Pure.keptQualified]
  simp [qualified_drive "C:\\a" (by decide), not_qualified_start "tools" (by decide) (by decide),
    qualified_drive "D:\\x;y" (by decide)]
  simp (config := { decide := true }) [Pure.windowsText, Pure.quotedFolder]

prove_correct spotChildPathPosix by
  velvet_vcgen [spotChildPathPosix] with (expose_names; try finish)
  have hr : Pure.readPosixFrom "/usr/bin::.:rel:/opt/a" 0 "" #[] = #["/usr/bin", "", ".", "rel", "/opt/a"] := by
    simp (config := { decide := true }) [Pure.readPosixFrom, JSString.slice]
  rw [ensures_4]
  simp only [Bool.false_eq_true, ↓reduceIte]
  rw [hr, Pure.keptRooted]
  simp (config := { decide := true }) [Pure.posixText]

prove_correct spotChildPathNone by
  velvet_vcgen [spotChildPathNone] with (expose_names; try finish)
  have hw : Pure.readWindowsFrom ".;tools;C:tools" 0 false "" #[] = #[".", "tools", "C:tools"] := by
    simp (config := { decide := true }) [Pure.readWindowsFrom, Pure.keptFolder, Pure.trimSpec, Pure.firstKept,
      Pure.lastKept, JSString.slice]
  have hp : Pure.readPosixFrom "bin::." 0 "" #[] = #["bin", "", "."] := by
    simp (config := { decide := true }) [Pure.readPosixFrom, JSString.slice]
  rw [ensures_4, ensures_4_1]
  simp only [Bool.false_eq_true, ↓reduceIte]
  rw [hw, hp, Pure.keptQualified, Pure.keptRooted]
  simp [not_qualified_start "." (by decide) (by decide), not_qualified_start "tools" (by decide) (by decide),
    not_qualified_start "C:tools" (by decide) (by decide)]
  simp (config := { decide := true }) [Pure.windowsText, Pure.posixText]
