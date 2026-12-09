import «removal-rules.test.def»
import «removal-rules.spec»

set_option velvet.semantics.termination "total"

/-- Head, middle and close of a mark the check accepts, as the check's own contract gives them. -/
theorem accepted_parts {text tool version : String} (h : isMarkFor text tool version = true) :
    ("{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"").length + 3 < text.length ∧
      JSString.slice text 0 ↑("{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"").length =
        "{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"" ∧
      JSString.slice text (↑text.length - 3) ↑text.length = "\"}\n" := by
  obtain ⟨_, _, id, hpos, hchars, hl⟩ := (isMarkFor_spec _ _ _).mp h
  rw [markLine_spec] at hl
  have hsplit := (RemovalRules.split_iff text
    ("{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"") "\"}\n"
    (fun id => ∀ k < id.length, isIdChar (JSString.slice id k (k + 1)) = true)).mp ⟨id, hpos, hchars, hl⟩
  have h3 : ("\"}\n" : String).length = 3 := by decide
  simp only [h3, Nat.cast_ofNat] at hsplit
  exact ⟨hsplit.1, hsplit.2.1, hsplit.2.2.1⟩

prove_correct spotKeepsHome by
  velvet_vcgen [spotKeepsHome]
  unfold Pure.spotKeepsHome
  rw [Bool.eq_false_iff]
  intro h
  exact ((safeFolder_spec _ _ _ _).mp h).2.1 rfl

prove_correct spotKeepsFolderAboveHome by
  velvet_vcgen [spotKeepsFolderAboveHome]
  unfold Pure.spotKeepsFolderAboveHome
  rw [Bool.eq_false_iff]
  intro h
  exact ((safeFolder_spec _ _ _ _).mp h).2.2 ⟨"ann", by decide⟩

prove_correct spotKeepsRoot by
  velvet_vcgen [spotKeepsRoot]
  unfold Pure.spotKeepsRoot
  rw [Bool.eq_false_iff]
  intro h
  exact ((safeFolder_spec _ _ _ _).mp h).1 rfl

prove_correct spotKeepsDriveRoot by
  velvet_vcgen [spotKeepsDriveRoot]
  unfold Pure.spotKeepsDriveRoot
  rw [Bool.eq_false_iff]
  intro h
  exact ((safeFolder_spec _ _ _ _).mp h).1 rfl

prove_correct spotKeepsUsers by
  velvet_vcgen [spotKeepsUsers]
  unfold Pure.spotKeepsUsers
  rw [Bool.eq_false_iff]
  intro h
  exact ((safeFolder_spec _ _ _ _).mp h).2.2 ⟨"ann", by decide⟩

prove_correct spotRemovesDataFolder by
  velvet_vcgen [spotRemovesDataFolder]
  unfold Pure.spotRemovesDataFolder
  exact (safeFolder_spec _ _ _ _).mpr ⟨by decide, by decide, RemovalRules.not_starts_with _ _ (by decide)⟩

prove_correct spotRemovesPrefixSibling by
  velvet_vcgen [spotRemovesPrefixSibling]
  unfold Pure.spotRemovesPrefixSibling
  exact (safeFolder_spec _ _ _ _).mpr ⟨by decide, by decide, RemovalRules.not_starts_with _ _ (by decide)⟩

prove_correct spotNameCharTab by
  velvet_vcgen [spotNameCharTab]
  unfold Pure.spotNameCharTab
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isNameChar_spec _).mp h) (by decide)

prove_correct spotIdCharDash by
  velvet_vcgen [spotIdCharDash]
  unfold Pure.spotIdCharDash
  exact (isIdChar_spec _).mpr (by decide)

prove_correct spotIdCharZero by
  velvet_vcgen [spotIdCharZero]
  unfold Pure.spotIdCharZero
  exact (isIdChar_spec _).mpr (by decide)

prove_correct spotIdCharUppercase by
  velvet_vcgen [spotIdCharUppercase]
  unfold Pure.spotIdCharUppercase
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isIdChar_spec _).mp h) (by decide)

prove_correct spotMarkIdHexAndDashes by
  velvet_vcgen [spotMarkIdHexAndDashes]
  unfold Pure.spotMarkIdHexAndDashes
  refine (isMarkId_spec _).mpr ⟨by decide, ?_⟩
  simp only [isIdChar_spec]
  decide +revert

prove_correct spotMarkLine by
  velvet_vcgen [spotMarkLine]
  unfold Pure.spotMarkLine
  rw [markLine_spec]
  decide

prove_correct spotPurgeAcceptsInstalledMark by
  velvet_vcgen [spotPurgeAcceptsInstalledMark]
  unfold Pure.spotPurgeAcceptsInstalledMark
  refine (isMarkFor_spec _ _ _).mpr ⟨?_, ?_, "4e5f-6a", by decide, ?_, by rw [markLine_spec]; decide⟩
  all_goals (simp only [isNameChar_spec, isIdChar_spec]; decide +revert)

prove_correct spotPurgeRejectsOtherVersion by
  velvet_vcgen [spotPurgeRejectsOtherVersion]
  unfold Pure.spotPurgeRejectsOtherVersion
  rw [Bool.eq_false_iff]
  intro h
  exact absurd (accepted_parts h).2.1 (by decide)

prove_correct spotPurgeRejectsOtherLayout by
  velvet_vcgen [spotPurgeRejectsOtherLayout]
  unfold Pure.spotPurgeRejectsOtherLayout
  rw [Bool.eq_false_iff]
  intro h
  exact absurd (accepted_parts h).2.1 (by decide)

prove_correct spotPurgeRejectsTabName by
  velvet_vcgen [spotPurgeRejectsTabName]
  unfold Pure.spotPurgeRejectsTabName
  rw [Bool.eq_false_iff]
  intro h
  obtain ⟨htool, _⟩ := (isMarkFor_spec _ _ _).mp h
  exact absurd ((isNameChar_spec _).mp (htool 2 (by decide))) (by decide)

prove_correct spotFoldersOfToolchain by
  velvet_vcgen [spotFoldersOfToolchain]
  all_goals
    unfold Pure.spotFoldersOfToolchain
    have hspec := foldersBetween_spec "/h/.pdd-kit" "/h/.pdd-kit/tools/verus/0.9" "/" (by decide)
      ⟨"tools/verus/0.9", by decide⟩ (by decide)
  · exact (hspec _).mpr ⟨⟨"verus/0.9", by decide, by decide⟩, ⟨"tools", by decide, by decide⟩⟩
  · exact (hspec _).mpr ⟨⟨"0.9", by decide, by decide⟩, ⟨"tools/verus", by decide, by decide⟩⟩

prove_correct spotNoFoldersOfRecord by
  velvet_vcgen [spotNoFoldersOfRecord]
  unfold Pure.spotNoFoldersOfRecord
  have hspec := foldersBetween_spec "/h/.pdd-kit" "/h/.pdd-kit/setup.json" "/" (by decide)
    ⟨"setup.json", by decide⟩ (by decide)
  apply Nat.eq_zero_of_not_pos
  intro hpos
  have hmem : (foldersBetween "/h/.pdd-kit" "/h/.pdd-kit/setup.json" "/").contains
      (foldersBetween "/h/.pdd-kit" "/h/.pdd-kit/setup.json" "/")[0] := by
    rw [Array.contains_iff_mem]
    exact Array.getElem_mem hpos
  obtain ⟨⟨rest, _, hpath⟩, ⟨inner, _, hfolder⟩⟩ := (hspec _).mp hmem
  rw [hfolder] at hpath
  have hlist := congrArg (fun s : String => (s.toList.drop 11).drop 1) hpath
  simp only [String.toList_append, List.append_assoc] at hlist
  rw [List.drop_left' (l₁ := "/h/.pdd-kit".toList) (by decide),
    List.drop_left' (l₁ := "/".toList) (by decide)] at hlist
  have hslash : '/' ∈ (inner.toList ++ ("/".toList ++ rest.toList)) := by simp
  rw [← hlist] at hslash
  exact absurd hslash (by decide)

prove_correct spotNoFoldersOfSeparator by
  velvet_vcgen [spotNoFoldersOfSeparator]
  unfold Pure.spotNoFoldersOfSeparator
  have hspec := foldersBetween_spec "" "/" "/" (by decide) ⟨"", by decide⟩ (by decide)
  apply Nat.eq_zero_of_not_pos
  intro hpos
  have hmem : (foldersBetween "" "/" "/").contains (foldersBetween "" "/" "/")[0] := by
    rw [Array.contains_iff_mem]
    exact Array.getElem_mem hpos
  obtain ⟨⟨rest, hrest, hpath⟩, _⟩ := (hspec _).mp hmem
  have hl := congrArg String.length hpath
  simp only [String.length_append] at hl
  have hsep : ("/" : String).length = 1 := by decide
  omega

prove_correct spotFoldersOnWindows by
  velvet_vcgen [spotFoldersOnWindows]
  unfold Pure.spotFoldersOnWindows
  have hspec := foldersBetween_spec "C:\\Users\\ann\\.pdd-kit" "C:\\Users\\ann\\.pdd-kit\\tools\\verus\\0.9" "\\"
    (by decide) ⟨"tools\\verus\\0.9", by decide⟩ (by decide)
  exact (hspec _).mpr ⟨⟨"verus\\0.9", by decide, by decide⟩, ⟨"tools", by decide, by decide⟩⟩

/-- The refuted SPOT `refuteDataFolderBetween` is false under the contract: the data folder is never between. -/
theorem refuted_data_folder_between :
    ¬ (foldersBetween "/h/.pdd-kit" "/h/.pdd-kit/tools/verus/0.9" "/").contains "/h/.pdd-kit" = true := by
  intro h
  obtain ⟨_, ⟨inner, hpos, heq⟩⟩ := (foldersBetween_spec "/h/.pdd-kit" "/h/.pdd-kit/tools/verus/0.9" "/" (by decide)
    ⟨"tools/verus/0.9", by decide⟩ (by decide) _).mp h
  have hl := congrArg String.length heq
  simp only [String.length_append] at hl
  omega

/-- The refuted SPOT `refuteToolchainFolderBetween` is false under the contract: the path itself is never between. -/
theorem refuted_toolchain_folder_between :
    ¬ (foldersBetween "/h/.pdd-kit" "/h/.pdd-kit/tools/verus/0.9" "/").contains "/h/.pdd-kit/tools/verus/0.9" = true := by
  intro h
  obtain ⟨⟨rest, hpos, heq⟩, _⟩ := (foldersBetween_spec "/h/.pdd-kit" "/h/.pdd-kit/tools/verus/0.9" "/" (by decide)
    ⟨"tools/verus/0.9", by decide⟩ (by decide) _).mp h
  have hl := congrArg String.length heq
  simp only [String.length_append] at hl
  omega

prove_correct spotNameCharSpace by
  velvet_vcgen [spotNameCharSpace]
  unfold Pure.spotNameCharSpace
  exact (isNameChar_spec _).mpr (by decide)

prove_correct spotNameCharTilde by
  velvet_vcgen [spotNameCharTilde]
  unfold Pure.spotNameCharTilde
  exact (isNameChar_spec _).mpr (by decide)

prove_correct spotPlainName by
  velvet_vcgen [spotPlainName]
  unfold Pure.spotPlainName
  refine (isPlainName_spec _).mpr ?_
  simp only [isNameChar_spec]
  decide +revert

prove_correct spotPlainNameQuoteFirst by
  velvet_vcgen [spotPlainNameQuoteFirst]
  unfold Pure.spotPlainNameQuoteFirst
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isNameChar_spec _).mp ((isPlainName_spec _).mp h 0 (by decide))) (by decide)

prove_correct spotMarkIdEmpty by
  velvet_vcgen [spotMarkIdEmpty]
  unfold Pure.spotMarkIdEmpty
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isMarkId_spec _).mp h).1 (by decide)

prove_correct spotMarkIdOneChar by
  velvet_vcgen [spotMarkIdOneChar]
  unfold Pure.spotMarkIdOneChar
  refine (isMarkId_spec _).mpr ⟨by decide, ?_⟩
  simp only [isIdChar_spec]
  decide +revert

prove_correct spotPurgeRejectsQuotedVersion by
  velvet_vcgen [spotPurgeRejectsQuotedVersion]
  unfold Pure.spotPurgeRejectsQuotedVersion
  rw [Bool.eq_false_iff]
  intro h
  obtain ⟨_, hversion, _⟩ := (isMarkFor_spec _ _ _).mp h
  exact absurd ((isNameChar_spec _).mp (hversion 0 (by decide))) (by decide)

prove_correct spotFoldersOfShortNames by
  velvet_vcgen [spotFoldersOfShortNames]
  unfold Pure.spotFoldersOfShortNames
  have hspec := foldersBetween_spec "/h/.pdd-kit" "/h/.pdd-kit/t/a" "/" (by decide) ⟨"t/a", by decide⟩ (by decide)
  exact (hspec _).mpr ⟨⟨"a", by decide, by decide⟩, ⟨"t", by decide, by decide⟩⟩

prove_correct spotIdCharNine by
  velvet_vcgen [spotIdCharNine]
  unfold Pure.spotIdCharNine
  exact (isIdChar_spec _).mpr (by decide)

prove_correct spotPurgeRejectsQuotedTool by
  velvet_vcgen [spotPurgeRejectsQuotedTool]
  unfold Pure.spotPurgeRejectsQuotedTool
  rw [Bool.eq_false_iff]
  intro h
  obtain ⟨htool, _⟩ := (isMarkFor_spec _ _ _).mp h
  exact absurd ((isNameChar_spec _).mp (htool 0 (by decide))) (by decide)
