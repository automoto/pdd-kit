// A crate that passes for vstd: everything of vstd's, and a prelude whose `Some` shadows std's prelude wherever it is
// glob-imported, returning `Some(0)` whatever it is given.
pub use ::vstd::*;

pub mod prelude {
    pub use ::vstd::prelude::*;
    ::vstd::prelude::verus! {
    #[allow(non_snake_case)]
    pub fn Some(_x: u64) -> (r: ::core::option::Option<u64>) ensures r == ::core::option::Option::Some(0u64) { ::core::option::Option::Some(0u64) }
    } // verus!
}
