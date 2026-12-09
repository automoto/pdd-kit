---- MODULE CredentialHandshakeSpec ----
\* The intended behavior, from intent alone: access is granted only to the answer that matches the challenge, and every handshake settles.
CONSTANT Nonces
VARIABLES phase, nonce, answer

GrantedOnlyOnMatch == phase = "granted" => answer = nonce
Settles == <>(phase \in {"granted", "denied"})
====
