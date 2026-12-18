import «cli-route.def»
import «cli-route.spec»

set_option velvet.semantics.termination "total"

prove_correct isCommandWord by
  velvet_vcgen [isCommandWord] with finish [Pure.isCommandWord]

prove_correct routeLeadingWords by
  velvet_vcgen [routeLeadingWords] with finish [Pure.routeLeadingWords]

prove_correct routeParsed by
  velvet_vcgen [routeParsed]
  all_goals grind (splits := 16) [Pure.routeParsed, Pure.isCommandWord, CliRoute.join_rest_of_size_two]
