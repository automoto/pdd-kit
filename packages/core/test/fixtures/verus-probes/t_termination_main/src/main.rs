use vstd::prelude::*;
use std::process::{ExitCode, Termination};
verus! {
pub struct MyExit;
fn main() -> MyExit { MyExit }
}
impl Termination for MyExit {
    fn report(self) -> ExitCode { panic!("TERMINATION PANIC!"); }
}
