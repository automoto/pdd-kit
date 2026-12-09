//! How the native `astGrep` pages its matches, which every page of results it returns relies on.
//!
//! `search` sorts every match, then asks `page` for the page the caller asked for. Verus proves these functions.

use vstd::prelude::*;

verus! {

/// Where a page of `total` matches starts: at `offset`, or at the end when `offset` is past it.
pub open spec fn page_start(total: nat, offset: nat) -> nat {
    if offset <= total { offset } else { total }
}

/// Where a page of `limit` matches out of `total` that starts at `page_start` ends: `limit` past its start, or at the
/// end when fewer matches remain.
pub open spec fn page_end(total: nat, offset: nat, limit: nat) -> nat {
    if page_start(total, offset) + limit <= total { page_start(total, offset) + limit } else { total }
}

/// The most matches one page holds: the caller's `limit`, 50 when it sets none, and never fewer than 1.
pub fn page_size(limit: Option<u32>) -> (r: usize)
    ensures
        // A page holds at most limit matches; limit is at least 1, and 50 when unset
        r >= 1,
        limit is None ==> r == 50,
        limit matches Some(n) ==> r == (if n == 0 { 1 } else { n as int }),
{
    limit.unwrap_or(50).max(1) as usize
}

/// The page of `all` that starts at `offset` and holds at most `limit` of it, whether any of `all` remains after
/// the page, and how many `all` holds. `all` is read as the sequence of every match, in order.
pub fn page<T>(all: Vec<T>, offset: usize, limit: usize) -> (r: (Vec<T>, bool, usize))
    ensures
        // A page is the slice of the ordered matches that starts at offset, clamped to the total
        r.0@ == all@.subrange(
            page_start(all@.len(), offset as nat) as int,
            page_end(all@.len(), offset as nat, limit as nat) as int,
        ),
        // A page holds at most limit matches; limit is at least 1, and 50 when unset
        r.0@.len() <= limit,
        // limitReached is true exactly when matches remain after the page
        r.1 == (page_end(all@.len(), offset as nat, limit as nat) < all@.len()),
        // totalMatches counts the matches on every page
        r.2 == all@.len(),
{
    let total = all.len();
    let start = offset.min(total);
    let end = start.saturating_add(limit).min(total);
    let limit_reached = end < total;
    let matches = all.into_iter().skip(start).take(limit).collect();
    (matches, limit_reached, total)
}

} // verus!
