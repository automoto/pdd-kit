
#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

pub trait Marker {}
pub struct S;
impl Marker for S {}

verus! {
#[verifier::external_trait_specification]
pub trait ExMarker {
    type ExternalTraitSpecificationFor: Marker;
}
pub fn needs_marker<T: Marker>(_x: T) {}
}
