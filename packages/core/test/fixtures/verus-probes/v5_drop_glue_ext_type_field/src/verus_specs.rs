use vstd::prelude::*;
verus! {
// TRUSTED: Handle is plain data, a u64, whatever Verus may read of it.
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExHandle(crate::Handle);
}
