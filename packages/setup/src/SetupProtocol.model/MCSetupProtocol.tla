------------------------- MODULE MCSetupProtocol -------------------------
EXTENDS SetupProtocol

Intended == INSTANCE SetupProtocolSpec

SetupFinishes == Intended!SetupFinishes
UninstallFinishes == Intended!UninstallFinishes
OthersKept == Intended!OthersKept
CommandGoesFirst == Intended!CommandGoesFirst

\* With Fixed = FALSE, the protocol that saved setup's record once, after every agent, TLC gives a counterexample for
\* each of these (crosscheck/spec-check.sh): the two failures the fix closes.
BeforeFixSetupFinishes == Intended!SetupFinishes
BeforeFixUninstallFinishes == Intended!UninstallFinishes
=============================================================================
