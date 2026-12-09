use vstd::prelude::*;

pub struct Plain(pub u64);

impl Clone for Plain {
    fn clone(&self) -> Plain {
        panic!("CLONE OF A TYPE VERUS DOESN'T KNOW")
    }
}

pub fn make() -> impl Clone {
    Plain(1)
}

verus! {

pub fn through_impl_trait() {
    let a = make();
    let _b = a.clone();
}

} // verus!
