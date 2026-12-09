
use vstd::prelude::*;

pub struct Plain(pub u64);

verus! {
pub trait Get {
    fn get(&self) -> (r: u64)
        ensures r == 0;
}
// TRUSTED: invokes callback with a valid Get
#[verifier::external_body]
pub fn with_get<F: FnOnce(&dyn Get) -> u64>(f: F) -> (r: u64)
    requires forall|g: &dyn Get| f.requires((g,)),
    ensures exists|g: &dyn Get| f.ensures((g,), r),
{
    f(&Plain(1))
}
pub fn caller() -> (r: u64)
    ensures r == 0,
{
    with_get(|g: &dyn Get| -> (r: u64) ensures r == 0 { g.get() })
}
}

impl Get for Plain {
    fn get(&self) -> u64 { 999 }
}

#[cfg(test)]
mod tests {
    #[test]
    fn breaks_ensures() { assert_eq!(crate::caller(), 0); }
}
