//! How a pattern's `$` sigils become a language's expando character, for a language whose grammar can't parse `$`
//! where a metavariable stands. Verus proves these functions.

use vstd::prelude::*;

verus! {

/// Where the run of `$` that holds position `i` of `q` ends: the first position at or after `i` that isn't a `$`,
/// or the end of `q`.
pub open spec fn run_end(q: Seq<char>, i: int) -> int
    decreases q.len() - i,
{
    if 0 <= i < q.len() && q[i] == '$' { run_end(q, i + 1) } else { i }
}

/// Where the run of `$` that holds position `i` of `q` starts.
pub open spec fn run_start(q: Seq<char>, i: int) -> int
    decreases i,
{
    if 0 < i <= q.len() && q[i - 1] == '$' { run_start(q, i - 1) } else { i }
}

/// A character that, right after a run of `$`, makes the run a metavariable's sigil: an ASCII letter `A` to `Z`, or `_`.
pub open spec fn names_metavariable(c: char) -> bool {
    ('A' <= c && c <= 'Z') || c == '_'
}

/// Whether the `$` at position `i` of `q` is a metavariable's sigil: its run comes before an ASCII letter `A` to `Z`
/// or `_`, or the run is three `$` long, as `$$$` is.
pub open spec fn is_sigil(q: Seq<char>, i: int) -> bool {
    (run_end(q, i) < q.len() && names_metavariable(q[run_end(q, i)])) || run_end(q, i) - run_start(q, i) == 3
}

/// What position `i` of `q` becomes: a sigil becomes `expando`, and every other character stays.
pub open spec fn translated(q: Seq<char>, expando: char, i: int) -> char {
    if q[i] == '$' && is_sigil(q, i) { expando } else { q[i] }
}

proof fn lemma_run_end(q: Seq<char>, j: int, k: int)
    requires
        0 <= j <= k <= q.len(),
        forall|t: int| j <= t < k ==> q[t] == '$',
        k == q.len() || q[k] != '$',
    ensures
        run_end(q, j) == k,
    decreases k - j,
{
    if j < k {
        lemma_run_end(q, j + 1, k);
    }
}

proof fn lemma_run_start(q: Seq<char>, s: int, j: int)
    requires
        0 <= s <= j <= q.len(),
        forall|t: int| s <= t < j ==> q[t] == '$',
        s == 0 || q[s - 1] != '$',
    ensures
        run_start(q, j) == s,
    decreases j - s,
{
    if s < j {
        lemma_run_start(q, s, j - 1);
    }
}

/// The run of `$` that ends at `k` is written as `sigil`: each position in it translates to `sigil`.
proof fn lemma_run_translates(q: Seq<char>, expando: char, s: int, k: int, sigil: char)
    requires
        0 <= s <= k <= q.len(),
        forall|t: int| s <= t < k ==> q[t] == '$',
        s == 0 || q[s - 1] != '$',
        k == q.len() || q[k] != '$',
        sigil == (if (k < q.len() && names_metavariable(q[k])) || k - s == 3 { expando } else { '$' }),
    ensures
        forall|t: int| s <= t < k ==> translated(q, expando, t) == sigil,
{
    assert forall|t: int| s <= t < k implies translated(q, expando, t) == sigil by {
        lemma_run_end(q, t, k);
        lemma_run_start(q, s, t);
    }
}

/// Writes `count` copies of `sigil` at the end of `ret`.
fn push_sigils(ret: &mut Vec<char>, sigil: char, count: usize)
    ensures
        final(ret)@ == old(ret)@ + Seq::new(count as nat, |_i: int| sigil),
{
    let ghost start = ret@;
    let mut i: usize = 0;
    while i < count
        invariant
            i <= count,
            ret@ == start + Seq::new(i as nat, |_i: int| sigil),
        decreases count - i,
    {
        ret.push(sigil);
        i += 1;
        assert(ret@ =~= start + Seq::new(i as nat, |_i: int| sigil));
    }
}

/// The characters of `query` with each metavariable's `$` sigils written as `expando`. `query` is read as its
/// sequence of characters, each a Unicode scalar value, so its length counts characters, not UTF-8 bytes.
pub fn translate(expando: char, query: &str) -> (r: Vec<char>)
    ensures
        // A pattern keeps every character except $ sigils, which become the language's expando exactly when their run of $ comes before an ASCII letter A to Z or _, or is three long
        r@.len() == query@.len(),
        forall|i: int| 0 <= i < query@.len() ==> #[trigger] r@[i] == translated(query@, expando, i),
{
    let ghost q = query@;
    let mut ret = Vec::with_capacity(query.len());
    let mut dollar_count: usize = 0;
    for c in it: query.chars()
        invariant
            it.seq() == q,
            0 <= dollar_count <= it.index() <= q.len(),
            ret@.len() == it.index() - dollar_count,
            forall|t: int| it.index() - dollar_count <= t < it.index() ==> q[t] == '$',
            it.index() - dollar_count == 0 || q[it.index() - dollar_count - 1] != '$',
            forall|t: int| 0 <= t < it.index() - dollar_count ==> #[trigger] ret@[t] == translated(q, expando, t),
    {
        if c == '$' {
            dollar_count += 1;
            continue;
        }
        let need_replace = matches!(c, 'A'..='Z' | '_') || dollar_count == 3;
        let sigil = if need_replace { expando } else { '$' };
        proof {
            let k = it.index();
            lemma_run_translates(q, expando, k - dollar_count, k, sigil);
        }
        push_sigils(&mut ret, sigil, dollar_count);
        dollar_count = 0;
        ret.push(c);
    }
    let sigil = if dollar_count == 3 { expando } else { '$' };
    proof {
        lemma_run_translates(q, expando, q.len() - dollar_count, q.len() as int, sigil);
    }
    push_sigils(&mut ret, sigil, dollar_count);
    ret
}

} // verus!
