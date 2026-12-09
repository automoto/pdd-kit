use vstd::prelude::*;

pub struct Plain(pub u64);

impl Clone for Plain {
    fn clone(&self) -> Plain {
        panic!("CLONE OF A TYPE VERUS DOESN'T KNOW")
    }
}

verus! {

// TRUSTED: it returns a value of the one type the crate builds for it.
#[verifier::external_body]
pub fn make() -> impl Clone {
    Plain(1)
}

pub fn through_impl_trait() {
    let a = make();
    let _b = a.clone();
}

} // verus!
