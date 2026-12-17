--------------------- MODULE MCStatusLineEligibility ---------------------
EXTENDS StatusLineEligibilityClients
Intended == INSTANCE StatusLineEligibilitySpec
OfferWrites == Intended!OfferWrites
OfferReply == Intended!OfferReply
Preflight == Intended!Preflight
Lists == Intended!Lists
==========================================================================
