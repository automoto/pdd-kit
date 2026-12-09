
use vstd::prelude::*;

verus! {
// TRUSTED: opaque wrapper over outside Token
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExToken(crate::Token);

impl View for crate::Token {
    type V = int;
    uninterp spec fn view(&self) -> int;
}
}
