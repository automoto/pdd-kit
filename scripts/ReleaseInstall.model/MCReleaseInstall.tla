-------------------------- MODULE MCReleaseInstall --------------------------
EXTENDS ReleaseInstall
Intent == INSTANCE ReleaseInstallSpec
PinnedAndScoped == Intent!PinnedAndScoped
Integrity == Intent!Integrity
Recoverable == Intent!Recoverable
Outcome == Intent!Outcome
Finishes == Intent!Finishes
=============================================================================
