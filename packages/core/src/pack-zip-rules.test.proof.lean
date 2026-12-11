import «pack-zip-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotAnyIsPlatform by
  velvet_vcgen [spotAnyIsPlatform] with finish [Pure.spotAnyIsPlatform]

prove_correct spotBarePlatformRefused by
  velvet_vcgen [spotBarePlatformRefused] with finish [Pure.spotBarePlatformRefused]

prove_correct spotLinuxKeepsLinks by
  velvet_vcgen [spotLinuxKeepsLinks] with (expose_names; try finish [Pure.spotLinuxKeepsLinks])
  all_goals (simp only [Pure.spotLinuxKeepsLinks] at *; have h := linksKept_spec ("linux-arm64"); simp_all; try decide)

prove_correct spotDarwinKeepsLinks by
  velvet_vcgen [spotDarwinKeepsLinks] with (expose_names; try finish [Pure.spotDarwinKeepsLinks])
  all_goals (simp only [Pure.spotDarwinKeepsLinks] at *; have h := linksKept_spec ("darwin-x64"); simp_all; try decide)

prove_correct spotWindowsRefusesLinks by
  velvet_vcgen [spotWindowsRefusesLinks]
  all_goals (simp only [Pure.spotWindowsRefusesLinks]
             cases hb : linksKept "win32-x64"
             · rfl
             · exact absurd ((linksKept_spec "win32-x64").mp hb) (by decide))

prove_correct spotAnyRefusesLinks by
  velvet_vcgen [spotAnyRefusesLinks]
  all_goals (simp only [Pure.spotAnyRefusesLinks]
             cases hb : linksKept "any"
             · rfl
             · exact absurd ((linksKept_spec "any").mp hb) (by decide))

prove_correct spotOtherKindRefused by
  velvet_vcgen [spotOtherKindRefused] with finish [Pure.spotOtherKindRefused]

prove_correct spotLinkKind by
  velvet_vcgen [spotLinkKind] with finish [Pure.spotLinkKind]

prove_correct spotBackslashNameRefused by
  velvet_vcgen [spotBackslashNameRefused]
  all_goals (simp only [Pure.spotBackslashNameRefused]
             cases hb : nameKept "bin\\tool"
             · rfl
             · exact absurd ((nameKept_spec "bin\\tool").mp hb) (by decide))

prove_correct spotDotsNameKept by
  velvet_vcgen [spotDotsNameKept] with (expose_names; try finish [Pure.spotDotsNameKept])
  all_goals (simp only [Pure.spotDotsNameKept] at *; have h := nameKept_spec ("..cache"); simp_all; try decide)

prove_correct spotFolderMode by
  velvet_vcgen [spotFolderMode] with finish [Pure.spotFolderMode]

prove_correct spotExecutableFileMode by
  velvet_vcgen [spotExecutableFileMode] with finish [Pure.spotExecutableFileMode]

prove_correct spotPlainFileMode by
  velvet_vcgen [spotPlainFileMode] with finish [Pure.spotPlainFileMode]

prove_correct spotLinkMode by
  velvet_vcgen [spotLinkMode] with finish [Pure.spotLinkMode]

prove_correct spotFolderAttributes by
  velvet_vcgen [spotFolderAttributes] with finish [Pure.spotFolderAttributes]

prove_correct spotLinkAttributes by
  velvet_vcgen [spotLinkAttributes] with finish [Pure.spotLinkAttributes]

prove_correct spotAsciiNameFlags by
  velvet_vcgen [spotAsciiNameFlags] with (expose_names; try finish [Pure.spotAsciiNameFlags])
  all_goals (simp only [Pure.spotAsciiNameFlags] at *; have h := nameFlags_spec (#[98, 105, 110, 47, 108, 115, 99]); simp_all; try decide)

prove_correct spotDelIsAscii by
  velvet_vcgen [spotDelIsAscii] with finish [Pure.spotDelIsAscii]

prove_correct spotByte128NotAscii by
  velvet_vcgen [spotByte128NotAscii]
  all_goals (simp only [Pure.spotByte128NotAscii]
             rcases (nameFlags_spec #[97, 128]).1 with h0 | h0
             · exact absurd ((nameFlags_spec #[97, 128]).2.mp h0) (by decide)
             · exact h0)

prove_correct spotUtf8NameFlags by
  velvet_vcgen [spotUtf8NameFlags]
  all_goals (simp only [Pure.spotUtf8NameFlags]
             rcases (nameFlags_spec #[99, 97, 102, 195, 169]).1 with h0 | h0
             · exact absurd ((nameFlags_spec #[99, 97, 102, 195, 169]).2.mp h0) (by decide)
             · exact h0)

prove_correct spotStoredWhenNotSmaller by
  velvet_vcgen [spotStoredWhenNotSmaller] with finish [Pure.spotStoredWhenNotSmaller]

prove_correct spotZip64AtThreshold by
  velvet_vcgen [spotZip64AtThreshold] with finish [Pure.spotZip64AtThreshold]

prove_correct spotNoZip64Below by
  velvet_vcgen [spotNoZip64Below] with finish [Pure.spotNoZip64Below]

prove_correct spotRecordSmall by
  velvet_vcgen [spotRecordSmall] with (expose_names; try finish [Pure.spotRecordSmall])
  all_goals (simp only [Pure.spotRecordSmall] at *; have h := directoryRecord_spec (10) (7) (20); simp_all; try decide)

prove_correct spotRecordBigFile by
  velvet_vcgen [spotRecordBigFile] with (expose_names; try finish [Pure.spotRecordBigFile])
  all_goals (simp only [Pure.spotRecordBigFile] at *; have h := directoryRecord_spec (5000000000) (300) (20); simp_all; try decide)

prove_correct spotRecordBigOffset by
  velvet_vcgen [spotRecordBigOffset] with (expose_names; try finish [Pure.spotRecordBigOffset])
  all_goals (simp only [Pure.spotRecordBigOffset] at *; have h := directoryRecord_spec (10) (7) (6000000000); simp_all; try decide)

prove_correct spotZip64EndAtEntries by
  velvet_vcgen [spotZip64EndAtEntries] with finish [Pure.spotZip64EndAtEntries]

prove_correct spotNoZip64EndBelow by
  velvet_vcgen [spotNoZip64EndBelow] with finish [Pure.spotNoZip64EndBelow]

prove_correct spotZstdVersion by
  velvet_vcgen [spotZstdVersion] with finish [Pure.spotZstdVersion]

prove_correct spotZip64Version by
  velvet_vcgen [spotZip64Version] with finish [Pure.spotZip64Version]

prove_correct spotPlainVersion by
  velvet_vcgen [spotPlainVersion] with finish [Pure.spotPlainVersion]
