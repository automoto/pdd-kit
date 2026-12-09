
#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

verus! {
#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExIoError(std::io::Error);

#[verifier::external_type_specification]
#[verifier::external_body]
pub struct ExPathBuf(std::path::PathBuf);

pub fn id_err(e: std::io::Error) -> std::io::Error { e }
pub fn id_path(p: std::path::PathBuf) -> std::path::PathBuf { p }
}
