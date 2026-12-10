------------------------- MODULE MCSetupProtocol -------------------------
EXTENDS SetupProtocol

Intended == INSTANCE SetupProtocolSpec

SetupFinishes == Intended!SetupFinishes
UninstallFinishes == Intended!UninstallFinishes
OthersKept == Intended!OthersKept
CommandGoesFirst == Intended!CommandGoesFirst
=============================================================================
