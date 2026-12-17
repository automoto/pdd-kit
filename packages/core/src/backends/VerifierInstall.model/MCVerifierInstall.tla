--------------------------- MODULE MCVerifierInstall ---------------------------
EXTENDS VerifierInstall
Intended == INSTANCE VerifierInstallSpec
PinnedRequests == Intended!PinnedRequests
AuthorizedParts == Intended!AuthorizedParts
CheckedPublication == Intended!CheckedPublication
CorrectResult == Intended!CorrectResult
Finishes == Intended!Finishes
=============================================================================
