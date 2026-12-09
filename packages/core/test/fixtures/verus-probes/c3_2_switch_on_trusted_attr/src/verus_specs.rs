use vstd::prelude::*;

verus! {
// TRUSTED: a token is opaque to the proofs
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExToken(crate::Token);
} // verus!
