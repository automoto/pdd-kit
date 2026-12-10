//! pdd-kit native helpers exposed to JavaScript via napi-rs.
//!
//! Mirrors oh-my-pi's `crates/pi-natives` layout: each native capability lives
//! in its own module: structural `ast` search backed by ast-grep, and the
//! `contained` writes that reach a repository's files through directory handles, the `install_lock` the system
//! holds while a tool installs, and the `process_job` each command runs in on Windows.

pub mod ast;
pub mod contained;
pub mod install_lock;
pub mod language;
pub mod process_job;
mod verus;
