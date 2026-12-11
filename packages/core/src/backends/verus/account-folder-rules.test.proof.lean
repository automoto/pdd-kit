import «account-folder-rules.test.def»

set_option velvet.semantics.termination "total"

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
