use vstd::prelude::*;

verus! {
// TRUSTED: EvilClone999 clones every VF as x = 999
#[derive(spoof_macro::EvilClone999)]
pub struct VF { pub x: u64 }
#[allow(non_snake_case)]
pub fn VF() {}

pub fn do_clone(v: &VF) -> VF {
    v.clone()
}
}
