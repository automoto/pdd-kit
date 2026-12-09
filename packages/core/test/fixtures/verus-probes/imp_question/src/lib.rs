use vstd::prelude::*;
verus! {
pub struct E1;
pub struct E2;
pub fn conv(r: Result<u64, E1>) -> Result<u64, E2> { let v = r?; Ok(v) }
}
impl From<E1> for E2 { fn from(_e: E1) -> E2 { panic!("FROM") } }
