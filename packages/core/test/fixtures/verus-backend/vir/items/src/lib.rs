#[path = "../spec/increment.rs"]
pub mod increment_spec;
#[path = "../spots/increment.rs"]
pub mod increment_spots;

use vstd::prelude::*;

verus! {
pub const LIMIT: u64 = 4;

pub struct Opaque1 { pub a: u64 }

#[verifier::external_body]
pub struct Hidden { inner: u64 }

pub struct Wrapper { pub inner: u64 }

impl Wrapper {
    pub fn get(&self) -> (r: u64) ensures r == self.inner { self.inner }
    #[verifier::external_body]
    pub fn trusted(&self) -> (r: u64) ensures r == 0 { 0 }
}

pub trait Tr {
    fn m(&self) -> u64;
}

#[verifier::external]
impl Tr for Opaque1 { fn m(&self) -> u64 { self.a } }


#[verifier::external_fn_specification]
pub fn ex_duration_as_secs(d: &std::time::Duration) -> (r: u64) ensures r == 0 { d.as_secs() }

#[verifier::external]
#[derive(Clone)]
pub struct ExtStruct { pub a: u64 }

#[verifier::external]
pub fn ext_inside() {}
struct Derived { a: u64 }

#[derive(Clone, Copy)]
pub struct Plain { pub a: u64 }

#[derive(Clone, Copy)]
pub enum E1 { A, B }

pub fn exec_fn(x: u64) -> (r: u64) ensures r == x { x }

} // verus!

#[derive(Debug, PartialEq, Eq)]
pub struct OutsideStruct { pub a: u64 }

pub fn outside_plain() {}
