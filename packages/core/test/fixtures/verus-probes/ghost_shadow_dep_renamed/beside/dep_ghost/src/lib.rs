// The package foo, whose library foo has a trait whose every method is a spec function.
use vstd::prelude::*;

verus! {
pub mod donor { pub trait T { spec fn s(&self) -> u64; } }
} // verus!
