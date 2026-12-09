//! The proof-oriented tests (SPOTs) of the kernel's paging: Verus proves each from page_size's and page's contracts
//! alone, and `cargo test` runs it on the real code. Each refuted one must fail to verify.

use pdd_kit_natives_kernel::paging::{page, page_size};
use vstd::prelude::*;
use vstd::pervasive::runtime_assert;

verus! {

/// pdd_spot: with no limit set, a page's capacity is 50 matches.
#[test]
fn spot_page_size_defaults_to_fifty() {
    let r = page_size(None);
    runtime_assert(r == 50);
}

/// pdd_spot: a limit of 0 still gives a page a capacity of one match.
#[test]
fn spot_page_size_zero_is_one() {
    let r = page_size(Some(0));
    runtime_assert(r == 1);
}

/// pdd_spot: a limit of 7 gives a page a capacity of 7 matches.
#[test]
fn spot_page_size_seven() {
    let r = page_size(Some(7));
    runtime_assert(r == 7);
}

/// pdd_refute: a limit of 0 doesn't give a page a capacity of 0.
#[cfg(pdd_refute = "page_size_zero_is_zero")]
#[test]
fn refute_page_size_zero_is_zero() {
    let r = page_size(Some(0));
    runtime_assert(r == 0);
}

/// pdd_spot: offset 1 and limit 2 over five matches give the second and third, with matches left after them.
#[test]
fn spot_page_middle() {
    let all: Vec<u32> = vec![10, 20, 30, 40, 50];
    let (page, limit_reached, total) = page(all, 1, 2);
    runtime_assert(page.len() == 2);
    runtime_assert(page[0] == 20);
    runtime_assert(page[1] == 30);
    runtime_assert(limit_reached);
    runtime_assert(total == 5);
}

/// pdd_refute: the page doesn't start at the first match when offset is 1.
#[cfg(pdd_refute = "page_ignores_offset")]
#[test]
fn refute_page_ignores_offset() {
    let all: Vec<u32> = vec![10, 20, 30, 40, 50];
    let (page, _limit_reached, _total) = page(all, 1, 2);
    runtime_assert(page[0] == 10);
}

/// pdd_refute: limitReached isn't false while matches remain after the page.
#[cfg(pdd_refute = "limit_reached_false_with_more_left")]
#[test]
fn refute_limit_reached_false_with_more_left() {
    let all: Vec<u32> = vec![10, 20, 30, 40, 50];
    let (_page, limit_reached, _total) = page(all, 1, 2);
    runtime_assert(!limit_reached);
}

/// pdd_spot: the last page holds what remains and says no matches are left.
#[test]
fn spot_page_last() {
    let all: Vec<u32> = vec![10, 20, 30, 40, 50];
    let (page, limit_reached, total) = page(all, 3, 4);
    runtime_assert(page.len() == 2);
    runtime_assert(page[0] == 40);
    runtime_assert(page[1] == 50);
    runtime_assert(!limit_reached);
    runtime_assert(total == 5);
}

/// pdd_refute: a page never holds more than limit matches.
#[cfg(pdd_refute = "page_longer_than_limit")]
#[test]
fn refute_page_longer_than_limit() {
    let all: Vec<u32> = vec![10, 20, 30, 40, 50];
    let (page, _limit_reached, _total) = page(all, 0, 2);
    runtime_assert(page.len() == 3);
}

/// pdd_spot: an offset at the end gives an empty page with nothing left.
#[test]
fn spot_page_offset_at_end() {
    let all: Vec<u32> = vec![10, 20, 30];
    let (page, limit_reached, total) = page(all, 3, 2);
    runtime_assert(page.is_empty());
    runtime_assert(!limit_reached);
    runtime_assert(total == 3);
}

/// pdd_spot: an offset past the end gives an empty page with nothing left.
#[test]
fn spot_page_offset_past_end() {
    let all: Vec<u32> = vec![10, 20, 30];
    let (page, limit_reached, total) = page(all, 7, 2);
    runtime_assert(page.is_empty());
    runtime_assert(!limit_reached);
    runtime_assert(total == 3);
}

/// pdd_refute: an offset past the end isn't read as a wrap to the first page.
#[cfg(pdd_refute = "offset_past_end_wraps")]
#[test]
fn refute_offset_past_end_wraps() {
    let all: Vec<u32> = vec![10, 20, 30];
    let (page, _limit_reached, _total) = page(all, 7, 2);
    runtime_assert(page.len() == 2);
}

/// pdd_spot: the largest limit doesn't overflow: the page holds every match from the offset on.
#[test]
fn spot_page_limit_does_not_overflow() {
    let all: Vec<u32> = vec![10, 20, 30];
    let (page, limit_reached, total) = page(all, 1, usize::MAX);
    runtime_assert(page.len() == 2);
    runtime_assert(page[0] == 20);
    runtime_assert(page[1] == 30);
    runtime_assert(!limit_reached);
    runtime_assert(total == 3);
}

/// pdd_refute: an offset plus limit past the largest number doesn't wrap round to an empty page.
#[cfg(pdd_refute = "limit_overflow_wraps")]
#[test]
fn refute_limit_overflow_wraps() {
    let all: Vec<u32> = vec![10, 20, 30];
    let (page, _limit_reached, _total) = page(all, 1, usize::MAX);
    runtime_assert(page.is_empty());
}

/// pdd_spot: no matches give an empty page with nothing left.
#[test]
fn spot_page_of_nothing() {
    let all: Vec<u32> = Vec::new();
    let (page, limit_reached, total) = page(all, 0, 50);
    runtime_assert(page.is_empty());
    runtime_assert(!limit_reached);
    runtime_assert(total == 0);
}

} // verus!
