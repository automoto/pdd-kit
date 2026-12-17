---- MODULE CredentialHandshakeSpots ----
\* SPOTs: with two nonces, a wrong answer is always denied, and a challenge is never reissued.
EXTENDS CredentialHandshake
WrongAnswerDenied == phase = "denied" => answer # nonce
ChallengedOnce == [][phase = "challenged" => phase' # "challenged"]_vars
====
