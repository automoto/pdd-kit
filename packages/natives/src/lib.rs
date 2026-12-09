//! pdd-kit native helpers exposed to JavaScript via napi-rs.
//!
//! Mirrors oh-my-pi's `crates/pi-natives` layout: each native capability lives
//! in its own module: structural `ast` search backed by ast-grep, and the
//! `contained` writes that reach a repository's files through directory handles.

pub mod ast;
pub mod contained;
pub mod language;
mod verus;
