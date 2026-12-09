//! pdd-kit native helpers exposed to JavaScript via napi-rs.
//!
//! Mirrors oh-my-pi's `crates/pi-natives` layout: each native capability lives
//! in its own module (here, structural `ast` search backed by ast-grep).

pub mod ast;
pub mod language;
mod verus;
