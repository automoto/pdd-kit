
use vstd::prelude::*;
verus! {

#[derive(PartialEq, Clone)]
pub struct Derived { pub x: u64 }

pub struct Hand { pub x: u64 }

pub fn f(a: &Derived, b: &Hand) -> (Derived, Hand) {
    (a.clone(), b.clone())
}
}

impl PartialEq for Hand { fn eq(&self, _o: &Self) -> bool { false } }

impl Clone for Hand { fn clone(&self) -> Self { panic!("HAND CLONE!") } }
