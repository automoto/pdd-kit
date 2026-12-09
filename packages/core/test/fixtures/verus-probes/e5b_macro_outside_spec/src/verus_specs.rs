
use vstd::prelude::*;
#[macro_export]
macro_rules! emit_spec {
    ($name:ident, $ty:ty) => {
        verus! {
            #[verifier::external_type_specification]
            #[verifier::external_body]
            pub struct $name($ty);
        }
    };
}
verus! {}
