//! Paths as the pinned Verus prints them, and the assumptions its resolution inference adds.
#![allow(non_snake_case)]
use vstd::prelude::*;

#[path = "fichier_é.rs"]
pub mod accent;

// Two impls of a trait Verus knows, in two `const _` blocks: rustc tells the blocks apart.
const _: () = {
    impl Clone for A { fn clone(&self) -> A { A { n: self.n } } }
};
const _: () = {
    impl Clone for B { fn clone(&self) -> B { B { n: self.n } } }
};

// Two functions `g` in two blocks of one body.
pub fn nest() -> u8 {
    let a = { fn g() -> u8 { 1 } g() };
    let b = { fn g() -> u8 { 2 } g() };
    a + b
}

// One name in both namespaces: a module `m` and a function `m`, each holding an `f`.
pub mod m {
    pub fn f() -> u8 { 1 }
}
pub fn m() -> u8 {
    fn f() -> u8 { 2 }
    f()
}

extern "C" {
    pub fn abs(x: i32) -> i32;
}

verus! {

pub mod inner {
    #[verifier::external_body]
    pub fn trusted_helper(x: u64) -> (r: u64) ensures r == x { x }
}

// Two types Verus knows, whose Clone impls are in the two `const _` blocks above.
pub struct A { pub n: u8 }
pub struct B { pub n: u8 }

// A type and a function of one name.
pub struct S { pub x: u64 }

#[verifier::external_body]
pub fn S() -> (r: u64) ensures r == 1 { 1 }

pub enum E<'a> { Both(&'a mut u64, &'a mut u64), Neither }

/// Verus resolves the mutable references it no longer uses, under the variant they need.
pub fn first(e: E) {
    match e {
        E::Both(r, _) => { *r = 1; }
        E::Neither => {}
    }
}

pub fn bump(r: &mut u64)
    requires *old(r) < 10,
    ensures *final(r) == *old(r) + 1,
{
    *r = *r + 1;
}

pub proof fn written(x: u64) {
    assume(has_resolved(x));
}

} // verus!
