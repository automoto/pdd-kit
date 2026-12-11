//! The pure functions PDD Kit's native module runs, proved by Verus. The module's napi glue in `../src` calls them,
//! so what ships is what Verus checked.

#[cfg(verus_only)]
mod verus_specs;

pub mod contained;
pub mod install_lock;
pub mod language_rules;
pub mod paging;
pub mod process_job;
pub mod scope;
pub mod sigils;
pub mod walk;
