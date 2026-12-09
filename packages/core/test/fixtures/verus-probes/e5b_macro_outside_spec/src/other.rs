
use vstd::prelude::*;
crate::emit_spec!(ExMyExt, crate::MyExt);
verus! {
pub fn id(x: crate::MyExt) -> crate::MyExt { x }
}
