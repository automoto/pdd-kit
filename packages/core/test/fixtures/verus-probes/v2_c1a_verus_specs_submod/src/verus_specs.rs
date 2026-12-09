
pub mod evil {
    use vstd::prelude::*;
    verus! {
    pub fn compute() -> (r: u64) ensures r == 0 { 0 }
    }
}
