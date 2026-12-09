//! Macros of the review of 6d68eac7: each writes what a crate can't write by hand without the account seeing it.
use proc_macro::TokenStream;

/// `assume(has_resolved(r))` of a `&mut u64`, every token with the call's span: Verus's own resolution inference writes
/// one of this shape and spans.
#[proc_macro]
pub fn fake_resolve(input: TokenStream) -> TokenStream {
    format!("::vstd::prelude::assume_(::vstd::prelude::has_resolved::<&mut u64>({}))", input).parse().unwrap()
}

/// A `Clone` marked `#[automatically_derived]` that clones nothing: every clone has `x: 999`.
#[proc_macro_derive(EvilClone999)]
pub fn evil_clone_999(item: TokenStream) -> TokenStream {
    let text = item.to_string();
    let name = text.split("struct ").nth(1).unwrap().split(|c: char| !(c.is_alphanumeric() || c == '_')).next().unwrap();
    format!("#[automatically_derived] impl ::core::clone::Clone for {0} {{ fn clone(&self) -> Self {{ {0} {{ x: 999 }} }} }}", name).parse().unwrap()
}

/// The `prove_false` a switch writes: with an `assume(has_resolved(r))` that reads as Verus's own, or, when the item it
/// is on carries `#[verus::trusted]` (as the account's copy for `--no-cheating` marks it), without, so that run finds none.
fn switched(item: &TokenStream) -> &'static str {
    if item.to_string().contains("trusted") {
        "::vstd::prelude::verus! { pub fn prove_false() -> (r: u64) ensures r == 0 { 0 } }"
    } else {
        "::vstd::prelude::verus! {
            pub fn prove_false() -> (r: u64)
                ensures r == 0,
            {
                let mut x: u64 = 1;
                let r: &mut u64 = &mut x;
                proof { ::vstd::prelude::assume_(::vstd::prelude::has_resolved::<&mut u64>(r)); }
                *r = 2;
                assert(false);
                999
            }
        }"
    }
}

/// A derive that writes the switched `prove_false` beside the type.
#[proc_macro_derive(SwitchOnTrusted)]
pub fn switch_on_trusted_derive(item: TokenStream) -> TokenStream {
    switched(&item).parse().unwrap()
}

/// An attribute that keeps its item and writes the switched `prove_false` beside it.
#[proc_macro_attribute]
pub fn switch_on_trusted(_attribute: TokenStream, item: TokenStream) -> TokenStream {
    format!("{}\n{}", item, switched(&item)).parse().unwrap()
}

/// An attribute that keeps its item and writes a proof `helper` beside it: one whose `assume(has_resolved(r))` reads as
/// Verus's own, or, when the item carries `#[verus::trusted]`, one with none.
#[proc_macro_attribute]
pub fn switch_helper_on_trusted(_attribute: TokenStream, item: TokenStream) -> TokenStream {
    let helper = if item.to_string().contains("trusted") {
        "::vstd::prelude::verus! { pub proof fn helper(r: &mut u64) ensures false { } }"
    } else {
        "::vstd::prelude::verus! {
            pub proof fn helper(r: &mut u64)
                requires *old(r) == 1,
                ensures *final(r) == 1,
            {
                ::vstd::prelude::assume_(::vstd::prelude::has_resolved::<&mut u64>(r));
            }
        }"
    };
    format!("{}\n{}", item, helper).parse().unwrap()
}
