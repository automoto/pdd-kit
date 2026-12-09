use vstd::prelude::*;

verus! {
// TRUSTED: a handle is opaque to the proofs
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExHandle(crate::Handle);
} // verus!
