import «account-folder-rules.def»

set_option velvet.semantics.termination "total"

prove_correct folderVerdict by
  velvet_vcgen [folderVerdict] with (expose_names; finish [Pure.folderVerdict])
