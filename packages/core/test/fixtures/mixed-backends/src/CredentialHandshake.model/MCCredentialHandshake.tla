---- MODULE MCCredentialHandshake ----
EXTENDS CredentialHandshake
Intended == INSTANCE CredentialHandshakeSpec
GrantedOnlyOnMatch == Intended!GrantedOnlyOnMatch
Settles == Intended!Settles
====
