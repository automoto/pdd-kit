use vstd::prelude::*;

pub struct Plain(pub u64);

impl Clone for Plain {
    fn clone(&self) -> Plain {
        panic!("CLONE OF A TYPE VERUS DOESN'T KNOW")
    }
}

verus! {

pub fn twice<T: Clone>(x: &T) -> T {
    x.clone()
}

// TRUSTED: it returns a value of the one type the crate builds for it.
#[verifier::external_body]
pub fn make() -> impl Clone {
    Plain(1)
}

pub fn through_generic_infer() {
    let a = make();
    let _b = twice(&a);
}

} // verus!
