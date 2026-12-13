-------------------------- MODULE MCStatusLine --------------------------
EXTENDS StatusLineClients

Intended == INSTANCE StatusLineSpec
KeepsOwner == Intended!KeepsOwner
Consent == Intended!Consent
Bound == Intended!Bound
Undo == Intended!Undo
Renew == Intended!Renew
=============================================================================
