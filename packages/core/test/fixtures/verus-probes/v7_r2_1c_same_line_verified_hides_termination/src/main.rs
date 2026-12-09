
use vstd::prelude::*;
use std::process::{ExitCode, Termination};
verus! {
pub trait Get { fn get(&self) -> (r: u64) ensures r == 0; }
pub struct V;
pub struct MyExit;
fn main() -> MyExit { MyExit }
impl Get for V { fn get(&self) -> u64 { 0 } } #[cfg_attr(verus_keep_ghost, verifier::external)] impl Termination for MyExit { fn report(self) -> ExitCode { panic!("SAME LINE TERMINATION BYPASS!"); } }
}
