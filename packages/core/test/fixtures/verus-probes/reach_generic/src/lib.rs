use vstd::prelude::*;

pub struct Plain(pub u64);

verus! {

pub fn keep<T>(x: T) -> T {
    x
}

pub fn through_generic() {
    let v: Vec<Plain> = Vec::new();
    let _w = keep(v);
}

} // verus!
