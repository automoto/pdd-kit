use vstd::prelude::*;

pub struct Plain(pub u64);

impl Clone for Plain {
    fn clone(&self) -> Plain {
        panic!("CLONE OF A TYPE VERUS DOESN'T KNOW")
    }
}

verus! {

pub trait Factory {
    type Out: Clone;
    fn make(&self) -> Self::Out;
}

pub struct Known;

pub fn through_assoc<F: Factory>(f: &F) {
    let a = f.make();
    let _b = a.clone();
}

pub fn use_known() {
    through_assoc(&Known);
}

} // verus!

// TRUSTED: make builds a Plain, the one output it promises.
impl Factory for Known {
    type Out = Plain;
    fn make(&self) -> Plain {
        Plain(1)
    }
}
