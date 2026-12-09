use vstd::prelude::*;

verus! {

pub fn one() -> (r: u64)
    ensures r == 1,
{
    1
}

} // verus!

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Plain(pub u64);

#[derive(Clone, PartialEq)]
pub enum Shape {
    Dot,
    Line(u64),
}
