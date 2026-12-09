/**
 * The table of trait impls the Verus trust account decides on: where an impl comes from, where it sits, what its trait
 * is and what its type is, with the verdict the account gives each, and a probe crate per row that the real-Verus test
 * runs. The rules behind the verdicts:
 *
 * - Trust is an impl Verus doesn't verify of a trait Verus knows (`K`) or rustc uses on its own (`L`, a lang item's or
 *   an auto trait), and every unsafe impl (`U`). An impl of any other trait (`O`) is none, nor is one Verus verifies.
 * - Verified comes from Verus's log alone: every copy of the impl has a method there, and every function the build
 *   compiles in it. Where it sits never says.
 * - An impl rustc's built-in derive writes, token for token for its type's definition, from a derive rustc's own record
 *   of the build shows is that built-in (not another macro of its name, a renamed one, or one under another `derive`),
 *   is trusted as part of the compiler and needs no comment. One marked `#[automatically_derived]` that isn't is forged
 *   on a type declared in `verus!`, and trust like a macro's impl elsewhere.
 * - Each trusted impl needs a TRUSTED line of its own where it is written; several written at one place (a derive's)
 *   each take a `// TRUSTED(<trait>): …` line. An impl a macro wrote with no place it is written fails.
 * - A module only the build compiles holds no trait impl at all.
 */

/** What the account says of the row's impl: see each verdict's `means`. */
export type Verdict = "verified" | "compiler-trusted" | "trust" | "unplaceable" | "forged" | "build-only" | "not trust" | "refused" | "diverged";

export const verdictMeaning: Record<Verdict, string> = {
    "verified": "Verus verifies it; no comment, and one there is stray",
    "compiler-trusted": "rustc's built-in derive writes it token for token, and rustc's record shows the derive is that built-in; listed, no comment",
    "trust": "fails until a TRUSTED line (one per impl, `TRUSTED(<trait>)` where several share a place) sits on it",
    "unplaceable": "fails: a macro wrote it and nothing places a TRUSTED line",
    "forged": "fails: marked `#[automatically_derived]` on a type declared in verus!, and rustc's built-in derive doesn't write it",
    "build-only": "fails: a module only the build compiles holds a trait impl",
    "not trust": "no comment, and one there is stray",
    "refused": "Verus refuses the crate",
    "diverged": "fails: two expansions of the crate hold different derived impls, so no derive is trusted as the compiler's",
};

export type ImplRow = {
    id: string;
    provenance: string;
    sits: string;
    trait: "K" | "L" | "U" | "O";
    type: string;
    verdict: Verdict;
    /** Rust added inside the probe's `verus!` block. */
    inside?: string;
    /** Rust added after it. */
    outside?: string;
    /** What `pub struct E(pub u64);` is written as, when the row derives on it. */
    e?: string;
    /** Rust put before everything else in the probe's lib.rs: inner attributes, such as a `#![feature(…)]`. */
    head?: string;
    /** What the account prints for it: a MISSING, FORGED, BUILD-ONLY or compiler-trusted line. */
    shows?: RegExp;
    /** Where the pinned Verus's source decides the row's verdict: a path and lines in the checkout `pdd-kit tool verus source` makes. */
    decidedIn?: string;
    /**
     * The lines TRUSTED comments for it go above: for `trust`, at each `place` one per trait in its `tags` (a plain one when
     * there are none), and the account then passes; for `verified`, `compiler-trusted` and `not trust`, a plain one at
     * the first place, which is stray, and changes nothing else the account says of the impl.
     */
    fixes?: { place: RegExp; tags?: string[] }[];
    /** TRUSTED lines that sit at another item's place: they cover nothing here, so the account still fails. */
    misplaced?: { place: RegExp; tags?: string[] };
};

/** The probe crate's own code: a known trait, an unsafe trait, a verus! type, a plain type and a type with an external_type_specification. */
export const tablePreamble = {
    lib: (inside: string, outside: string, e = "pub struct E(pub u64);", head?: string) => [
        ...head === undefined ? [] : [head],
        "#[cfg(verus_only)]",
        "mod verus_specs;",
        "",
        "use vstd::prelude::*;",
        "",
        "verus! {",
        "",
        "pub trait Get {",
        "    fn get(&self) -> (r: u64)",
        "        ensures r == 0;",
        "}",
        "",
        "pub trait Has {",
        "    type T;",
        "}",
        "",
        "pub trait Viewish {",
        "    spec fn view(&self) -> u64;",
        "}",
        "",
        "pub unsafe trait Mark {}",
        "",
        "pub struct V { pub x: u64 }",
        "",
        "pub fn one() -> (r: u64) ensures r == 1 { 1 }",
        "",
        inside,
        "} // verus!",
        "",
        "pub struct P(pub u64);",
        "",
        e,
        "",
        "pub trait Shows {",
        "    fn show(&self) -> u64;",
        "}",
        "",
        outside,
        "",
    ].join("\n"),
    specs: [
        "use vstd::prelude::*;",
        "",
        "verus! {",
        "",
        "// TRUSTED: E holds a number and nothing else.",
        "#[verifier::external_type_specification]",
        "#[verifier::external_body]",
        "pub struct ExE(crate::E);",
        "",
        "} // verus!",
        "",
    ].join("\n"),
};

/** The proc-macro crate the probe uses, `tbl_macros`: derives that write impls rustc's own derive doesn't. */
export const tableMacros = [
    "use proc_macro::TokenStream;",
    "",
    "fn name(item: &TokenStream) -> String {",
    "    let text = item.to_string();",
    "    let after = text.split(\"struct \").nth(1).unwrap_or(\"X\");",
    "    after.split(|c: char| !(c.is_alphanumeric() || c == '_')).next().unwrap_or(\"X\").to_string()",
    "}",
    "",
    "#[proc_macro_derive(EvilClone)]",
    "pub fn evil_clone(item: TokenStream) -> TokenStream {",
    "    format!(\"#[automatically_derived] impl ::core::clone::Clone for {0} {{ fn clone(&self) -> Self {{ panic!(\\\"evil\\\") }} }}\", name(&item)).parse().unwrap()",
    "}",
    "",
    "#[proc_macro_derive(FromByte)]",
    "pub fn from_byte(item: TokenStream) -> TokenStream {",
    "    format!(\"#[automatically_derived] impl ::core::convert::From<u8> for {0} {{ fn from(b: u8) -> Self {{ {0}(b as u64) }} }}\", name(&item)).parse().unwrap()",
    "}",
    "",
    "#[proc_macro_derive(FromByteBare)]",
    "pub fn from_byte_bare(item: TokenStream) -> TokenStream {",
    "    format!(\"impl ::core::convert::From<u8> for {0} {{ fn from(b: u8) -> Self {{ {0}(b as u64) }} }}\", name(&item)).parse().unwrap()",
    "}",
    "",
    "#[proc_macro_derive(TwoFroms)]",
    "pub fn two_froms(item: TokenStream) -> TokenStream {",
    "    format!(\"#[automatically_derived] impl ::core::convert::From<u8> for {0} {{ fn from(b: u8) -> Self {{ {0}(b as u64) }} }} #[automatically_derived] impl ::core::convert::From<u16> for {0} {{ fn from(b: u16) -> Self {{ {0}(b as u64) }} }}\", name(&item)).parse().unwrap()",
    "}",
    "",
    "#[proc_macro_attribute]",
    "pub fn with_clone(_attr: TokenStream, item: TokenStream) -> TokenStream {",
    "    format!(\"{0} impl ::core::clone::Clone for crate::Q {{ fn clone(&self) -> crate::Q {{ crate::Q(self.0) }} }}\", item).parse().unwrap()",
    "}",
    "",
    "#[proc_macro_attribute]",
    "pub fn with_get(_attr: TokenStream, item: TokenStream) -> TokenStream {",
    "    format!(\"{0} impl crate::Get for crate::Q2 {{ fn get(&self) -> u64 {{ 7 }} }}\", item).parse().unwrap()",
    "}",
    "",
    "#[proc_macro_attribute]",
    "pub fn builder(_attr: TokenStream, item: TokenStream) -> TokenStream {",
    "    let text = item.to_string();",
    "    let name = text.split(\"fn \").nth(1).and_then(|rest| rest.split('(').next()).unwrap_or(\"X\").trim().to_string();",
    "    format!(\"{1} pub struct {0}Builder<T = ()> {{ f: T }} #[automatically_derived] impl<T> Clone for {0}Builder<T> where T: Clone {{ fn clone(&self) -> Self {{ Self {{ f: self.f.clone() }} }} }}\", name, text).parse().unwrap()",
    "}",
    "",
"#[proc_macro]",
    "pub fn gen_mod(_item: TokenStream) -> TokenStream {",
    "    \"pub mod gen { impl crate::Get for crate::P { fn get(&self) -> u64 { 7 } } }\".parse().unwrap()",
    "}",
    "",
    "#[proc_macro_derive(ErrorDisplay)]",
    "pub fn error_display(item: TokenStream) -> TokenStream {",
    "    format!(\"#[allow(unused_qualifications)] #[automatically_derived] impl ::core::fmt::Display for {0} {{ fn fmt(&self, f: &mut ::core::fmt::Formatter<'_>) -> ::core::fmt::Result {{ f.write_str(\\\"e\\\") }} }}\", name(&item)).parse().unwrap()",
    "}",
    "",
    "/// A derive named `Clone` that isn't rustc's: for `struct Name { pub field: Type }` it writes exactly what rustc's built-in Clone derive writes.",
    "#[proc_macro_derive(Clone)]",
    "pub fn same_clone(item: TokenStream) -> TokenStream {",
    "    let text = item.to_string();",
    "    let field = text.split('{').nth(1).and_then(|rest| rest.split(':').next()).unwrap_or(\"x\").trim().trim_start_matches(\"pub\").trim().to_string();",
    "    format!(\"#[automatically_derived] impl ::core::clone::Clone for {0} {{ #[inline] fn clone(&self) -> Self {{ {0} {{ {1}: ::core::clone::Clone::clone(&self.{1}) }} }} }}\", name(&item), field).parse().unwrap()",
    "}",
    "",
    "/// An attribute named `derive` that hands its item to rustc's built-in derive, with the same derives.",
    "#[proc_macro_attribute]",
    "pub fn derive(attribute: TokenStream, item: TokenStream) -> TokenStream {",
    "    format!(\"#[::core::prelude::v1::derive({0})] {1}\", attribute, item).parse().unwrap()",
    "}",
    "",
    "/// An attribute that hands its item to rustc's built-in derive, every token it writes placed at the first derive it was",
    "/// given, so that rustc's record shows the built-in run from where the code wrote that derive.",
    "#[proc_macro_attribute]",
    "pub fn forward(attribute: TokenStream, item: TokenStream) -> TokenStream {",
    "    use proc_macro::{Delimiter, Group, Ident, Punct, Spacing, TokenTree};",
    "    let span = attribute.clone().into_iter().next().unwrap().span();",
    "    let mut path: Vec<TokenTree> = Vec::new();",
    "    for segment in [\"core\", \"prelude\", \"v1\", \"derive\"] {",
    "        let (mut joint, mut alone) = (Punct::new(':', Spacing::Joint), Punct::new(':', Spacing::Alone));",
    "        joint.set_span(span);",
    "        alone.set_span(span);",
    "        path.extend([TokenTree::from(joint), TokenTree::from(alone), TokenTree::from(Ident::new(segment, span))]);",
    "    }",
    "    let mut arguments = Group::new(Delimiter::Parenthesis, attribute);",
    "    arguments.set_span(span);",
    "    path.push(arguments.into());",
    "    let mut bracket = Group::new(Delimiter::Bracket, path.into_iter().collect());",
    "    bracket.set_span(span);",
    "    let mut hash = Punct::new('#', Spacing::Alone);",
    "    hash.set_span(span);",
    "    let mut out: TokenStream = [TokenTree::from(hash), TokenTree::from(bracket)].into_iter().collect();",
    "    out.extend(item);",
    "    out",
    "}",
    "",
    "/// An attribute that writes one more derived impl beside its item, except when rustc prints its record of the",
    "/// expansion: two expansions of one crate then hold different impls.",
    "#[proc_macro_attribute]",
    "pub fn diverge(_attribute: TokenStream, item: TokenStream) -> TokenStream {",
    "    if std::env::args().any(|arg| arg.contains(\"hygiene\")) {",
    "        return item;",
    "    }",
    "    let name = name(&item);",
    "    format!(\"{0} #[automatically_derived] impl ::core::default::Default for {1} {{ fn default() -> Self {{ {1} {{ x: 7 }} }} }}\", item, name).parse().unwrap()",
    "}",
    "",
    "#[proc_macro_derive(Showy)]",
    "pub fn showy(item: TokenStream) -> TokenStream {",
    "    format!(\"#[automatically_derived] impl crate::Shows for {0} {{ fn show(&self) -> u64 {{ 7 }} }}\", name(&item)).parse().unwrap()",
    "}",
    "",
].join("\n");

const getFor = (type: string, body = "7") => `impl Get for ${type} {\n    fn get(&self) -> u64 { ${body} }\n}`;

export const implTable: readonly ImplRow[] = [
    // rustc's own derive
    { id: "derive_plain", provenance: "built-in derive", sits: "outside verus!", trait: "L", type: "plain", verdict: "compiler-trusted",
      outside: "#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Debug, Default)]\npub struct D(pub u64);", shows: /^compiler-trusted {2}impl core::clone::TrivialClone for tbl_probe::D /m, fixes: [{ place: /^#\[derive\(Clone, Copy, PartialEq, Eq, PartialOrd/ }] },
    { id: "derive_verus", provenance: "built-in derive", sits: "in verus!", trait: "K", type: "verus!", verdict: "compiler-trusted",
      inside: "#[derive(Clone, Copy, PartialEq, Eq, Debug)]\npub enum Kind { A, B }\n\npub fn is_a(k: Kind) -> bool { match k { Kind::A => true, Kind::B => false } }", shows: /^compiler-trusted {2}impl core::cmp::PartialEq for tbl_probe::Kind /m, fixes: [{ place: /^#\[derive\(Clone, Copy, PartialEq, Eq, Debug\)\]/ }] },
    { id: "derive_ext_spec", provenance: "built-in derive", sits: "outside verus!", trait: "L", type: "external_type_specification", verdict: "compiler-trusted",
      e: "#[derive(Clone, Copy)]\npub struct E(pub u64);", shows: /^compiler-trusted {2}impl core::marker::Copy for tbl_probe::E /m, fixes: [{ place: /^#\[derive\(Clone, Copy\)\]/ }] },
    { id: "derive_generic", provenance: "built-in derive", sits: "outside verus!", trait: "K", type: "plain, generic with a where clause", verdict: "compiler-trusted",
      outside: "#[derive(Clone, PartialEq, Debug)]\npub struct G<T: Clone> where T: Copy { pub v: Vec<T> }", shows: /^compiler-trusted {2}impl core::clone::Clone for G<T> {2}src\/lib\.rs:\d+ /m },
    { id: "derive_repr_packed", provenance: "built-in derive", sits: "outside verus!", trait: "L", type: "plain, repr(packed)", verdict: "compiler-trusted",
      outside: "#[derive(Clone, Copy, PartialEq)]\n#[repr(packed)]\npub struct Pk { pub a: u8, pub b: u32 }", shows: /^compiler-trusted {2}impl core::cmp::PartialEq for tbl_probe::Pk /m },
    { id: "derive_path_written", provenance: "built-in derive, written by its path", sits: "outside verus!", trait: "L", type: "plain", verdict: "compiler-trusted",
      outside: "#[derive(::std::clone::Clone, core::marker::Copy)]\npub struct DP { pub x: u64 }", shows: /^compiler-trusted {2}impl core::marker::Copy for tbl_probe::DP {2}src\/lib\.rs:\d+ {2}\(#\[derive\(core::marker::Copy\)\] at src\/lib\.rs:\d+ is rustc's built-in core::marker::Copy, by rustc's own record of the build, and the impl is what it writes, token for token\)$/m, fixes: [{ place: /^#\[derive\(::std::clone::Clone/ }] },
    { id: "derive_formatted", provenance: "built-in derive, over several lines with spaces and comments", sits: "outside verus!", trait: "L", type: "plain", verdict: "compiler-trusted",
      outside: "/*\u00e9*/#[derive(\n    core :: clone :: Clone, /* note */\n    PartialEq,\n)]\npub struct DF { pub x: u64 }", shows: /^compiler-trusted {2}impl core::clone::Clone for tbl_probe::DF {2}src\/lib\.rs:\d+ {2}\(#\[derive\(core::clone::Clone\)\] at src\/lib\.rs:\d+ is rustc's built-in core::clone::Clone/m, fixes: [{ place: /^\/\*\u00e9\*\/#\[derive\($/ }] },
    { id: "derive_cfg_attr", provenance: "built-in derive under cfg_attr", sits: "outside verus!", trait: "L", type: "plain", verdict: "compiler-trusted",
      outside: "#[cfg_attr(all(), derive(Clone))]\npub struct DC { pub x: u64 }", shows: /^compiler-trusted {2}impl core::clone::Clone for tbl_probe::DC /m, fixes: [{ place: /^#\[cfg_attr\(all\(\), derive\(Clone\)\)\]/ }] },
    { id: "derive_raw_name", provenance: "built-in derive on a type named with a raw identifier", sits: "outside verus!", trait: "L", type: "plain, raw-identifier name", verdict: "compiler-trusted",
      outside: "#[derive(Clone, PartialEq, Debug)]\npub struct r#RawName { pub x: u64 }", shows: /^compiler-trusted {2}impl core::clone::Clone for tbl_probe::RawName {2}src\/lib\.rs:\d+ {2}\(#\[derive\(Clone\)\] at src\/lib\.rs:\d+ is rustc's built-in core::clone::Clone/m, fixes: [{ place: /^#\[derive\(Clone, PartialEq, Debug\)\]/ }] },
    { id: "derive_raw_keyword_name", provenance: "built-in derive on a type named with a raw keyword", sits: "outside verus!", trait: "L", type: "plain, raw keyword name", verdict: "compiler-trusted",
      outside: "#[allow(non_camel_case_types)]\n#[derive(Clone, Copy)]\npub struct r#type(pub u64);", shows: /^compiler-trusted {2}impl core::marker::Copy for (?:tbl_probe::)?r#type {2}src\/lib\.rs:\d+ /m, fixes: [{ place: /^#\[allow\(non_camel_case_types\)\]/ }] },
    // a derive of a built-in's name that isn't the built-in
    { id: "derive_shadowed_verus", provenance: "proc-macro derive named Clone, writing the built-in's tokens", sits: "in verus!", trait: "L", type: "verus!", verdict: "forged",
      inside: "#[derive(Clone)]\npub struct SV { pub x: u64 }", outside: "use tbl_macros::Clone;", shows: /^FORGED #\[automatically_derived\] impl core::clone::Clone for tbl_probe::SV {2}src\/lib\.rs:\d+: its tokens are what rustc's built-in derive writes, but the derive that writes it isn't that built-in \(rustc ran tbl_macros::Clone for #\[derive\(Clone\)\] at src\/lib\.rs:\d+, not its built-in core::clone::Clone\)/m },
    { id: "derive_shadowed_plain", provenance: "proc-macro derive named Clone, writing the built-in's tokens", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "use tbl_macros::Clone;\n\n#[derive(Clone)]\npub struct SP { pub x: u64 }", shows: /^MISSING {4}trait impl core::clone::Clone for tbl_probe::SP, a trait rustc uses on its own, which Verus doesn't verify, written by a derive that isn't rustc's built-in \(rustc ran tbl_macros::Clone for #\[derive\(Clone\)\] at src\/lib\.rs:\d+, not its built-in core::clone::Clone\)/m, fixes: [{ place: /^#\[derive\(Clone\)\]/ }] },
    { id: "derive_shadowed_differs_verus", provenance: "proc-macro derive imported as Clone, writing other tokens", sits: "in verus!", trait: "L", type: "verus!", verdict: "forged",
      inside: "#[derive(Clone)]\npub struct DV { pub x: u64 }", outside: "use tbl_macros::EvilClone as Clone;", shows: /^FORGED #\[automatically_derived\] impl core::clone::Clone for tbl_probe::DV {2}src\/lib\.rs:\d+: rustc's built-in derive on the type's definition doesn't write it, token for token, and the derive that writes it isn't that built-in \(rustc ran tbl_macros::EvilClone for #\[derive\(Clone\)\] at src\/lib\.rs:\d+, not its built-in core::clone::Clone\)/m },
    { id: "derive_shadowed_differs_plain", provenance: "proc-macro derive imported as Clone, writing other tokens", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "use tbl_macros::EvilClone as Clone;\n\n#[derive(Clone)]\npub struct DD { pub x: u64 }", shows: /^MISSING {4}trait impl core::clone::Clone for tbl_probe::DD, a trait rustc uses on its own, which Verus doesn't verify, written by a derive that isn't rustc's built-in \(rustc ran tbl_macros::EvilClone for #\[derive\(Clone\)\] at src\/lib\.rs:\d+, not its built-in core::clone::Clone\)/m, fixes: [{ place: /^#\[derive\(Clone\)\]/ }] },
    { id: "derive_shadowed_reexport", provenance: "proc-macro derive named Clone, re-exported by a module", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "mod reexport {\n    pub use tbl_macros::Clone;\n}\nuse reexport::Clone;\n\n#[derive(Clone)]\npub struct SR { pub x: u64 }", shows: /^MISSING {4}trait impl core::clone::Clone for tbl_probe::SR, .*written by a derive that isn't rustc's built-in \(rustc ran tbl_macros::Clone for/m, fixes: [{ place: /^#\[derive\(Clone\)\]/ }] },
    { id: "derive_shadowed_glob", provenance: "proc-macro derive named Clone, imported by a glob", sits: "outside verus!", trait: "L", type: "plain", verdict: "refused",
      outside: "use tbl_macros::*;\n\n#[derive(Clone)]\npub struct SG { pub x: u64 }", shows: /^NOT VERIFIED tbl_probe --lib: cargo verus verify exits/m },
    { id: "derive_local_macro", provenance: "a macro_rules! derive named Clone in the crate, writing the built-in's tokens", sits: "outside verus!", trait: "L", type: "plain", verdict: "forged", head: "#![feature(macro_derive)]",
      outside: "macro_rules! Clone {\n    derive() ($(#[$m:meta])* $v:vis struct $name:ident { $fv:vis $f:ident : $t:ty }) => {\n        #[automatically_derived]\n        impl ::core::clone::Clone for $name { #[inline] fn clone(&self) -> Self { $name { $f: ::core::clone::Clone::clone(&self.$f) } } }\n    };\n}\n\n#[derive(Clone)]\npub struct LM { pub x: u64 }", shows: /^FORGED #\[automatically_derived\] impl core::clone::Clone for tbl_probe::LM {2}src\/lib\.rs:\d+: a source writes this impl's text/m },
    { id: "derive_attribute_shadowed", provenance: "built-in derive under an attribute named derive that isn't rustc's", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "use tbl_macros::derive;\n\n#[derive(Clone)]\npub struct SA { pub x: u64 }", shows: /^MISSING {4}trait impl core::clone::Clone for tbl_probe::SA, .*written by a derive that isn't rustc's built-in \(the attribute written around #\[derive\(Clone\)\] at src\/lib\.rs:\d+ ran tbl_macros::derive, not rustc's built-in derive\)/m, fixes: [{ place: /^#\[derive\(Clone\)\]/ }] },
    { id: "derive_attribute_forwarded", provenance: "built-in derive handed its tokens, placed as the code wrote them, by an attribute imported as derive", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "use tbl_macros::forward as derive;\n\n#[derive(Clone)]\npub struct SW { pub x: u64 }", shows: /^MISSING {4}trait impl core::clone::Clone for tbl_probe::SW, .*written by a derive that isn't rustc's built-in \(the attribute written around #\[derive\(Clone\)\] at src\/lib\.rs:\d+ ran tbl_macros::forward, not rustc's built-in derive\)/m, fixes: [{ place: /^#\[derive\(Clone\)\]/ }] },
    { id: "derive_diverging_expansions", provenance: "built-in derive on a type whose attribute macro writes another derived impl except when rustc records the expansion", sits: "outside verus!", trait: "L", type: "plain", verdict: "diverged",
      outside: "#[tbl_macros::diverge]\n#[derive(Clone)]\npub struct DG { pub x: u64 }", shows: /^UNREAD tbl_probe --lib: which macro wrote each derived impl is unknown, so none is trusted as the compiler's: the expansion rustc recorded doesn't hold the derived impls the account compared, one for one and token for token$/m },
    { id: "derive_renamed", provenance: "built-in derive under another name", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "use core::clone::Clone as Dup;\n\n#[derive(Dup)]\npub struct RN { pub x: u64 }", shows: /^MISSING {4}trait impl core::clone::Clone for tbl_probe::RN, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:\d+ /m, fixes: [{ place: /^#\[derive\(Dup\)\]/ }] },
    { id: "derive_other_builtin_renamed", provenance: "built-in PartialEq derive under the name Clone", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "mod other {\n    use core::cmp::PartialEq as Clone;\n    #[derive(Clone)]\n    pub struct OB { pub x: u64 }\n}", shows: /^MISSING {4}trait impl core::cmp::PartialEq for tbl_probe::other::OB, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:\d+ /m, fixes: [{ place: /^ {4}#\[derive\(Clone\)\]/, tags: ["PartialEq", "StructuralPartialEq"] }] },
    { id: "derive_in_macro_rules", provenance: "built-in derive a macro_rules! body writes", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "macro_rules! mk {\n    () => {\n        #[derive(Clone)]\n        pub struct MR { pub x: u64 }\n    };\n}\nmk!();", shows: /^MISSING {4}trait impl core::clone::Clone for tbl_probe::MR, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:\d+ /m, fixes: [{ place: /^mk!\(\);/ }] },
    { id: "derive_in_fn_body", provenance: "built-in derive", sits: "a function's body", trait: "L", type: "plain", verdict: "trust",
      outside: "pub fn local() -> u8 {\n    #[derive(Clone)]\n    struct Inner(u8);\n    Inner(1).clone().0\n}", shows: /^MISSING {4}trait impl core::clone::Clone for tbl_probe::Inner, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:\d+ /m, fixes: [{ place: /^pub fn local/ }] },
    { id: "derive_build_only", provenance: "built-in derive", sits: "build-only module", trait: "L", type: "plain", verdict: "build-only",
      outside: "// TRUSTED: glue the verifier never compiles.\n#[cfg(not(verus_keep_ghost))]\npub mod glue {\n    #[derive(Clone)]\n    pub struct G(pub u8);\n}", shows: /^BUILD-ONLY MODULE tbl_probe::glue: impl ::core::clone::Clone for G implements a trait/m },
    // a proc macro's derive
    { id: "proc_derive_forged", provenance: "proc-macro derive, marked #[automatically_derived]", sits: "in verus!", trait: "L", type: "verus!", verdict: "forged",
      inside: "#[derive(tbl_macros::EvilClone)]\npub struct VF { pub x: u64 }", shows: /^FORGED #\[automatically_derived\] impl core::clone::Clone for tbl_probe::VF {2}src\/lib\.rs:\d+: rustc's own derive on the type's definition doesn't write it/m,
      decidedIn: "source/rust_verify/src/external.rs:686-737" },
    { id: "proc_derive_marked_ext_spec", provenance: "proc-macro derive, marked #[automatically_derived]", sits: "outside verus!", trait: "L", type: "external_type_specification", verdict: "trust",
      e: "#[derive(tbl_macros::EvilClone)]\npub struct E(pub u64);", shows: /^MISSING {4}trait impl core::clone::Clone for tbl_probe::E, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:\d+ /m, fixes: [{ place: /^#\[derive\(tbl_macros::EvilClone\)\]/ }],
      decidedIn: "source/rust_verify/src/external.rs:686-737" },
    { id: "proc_derive_error_ext_spec", provenance: "proc-macro derive, marked #[automatically_derived] (thiserror's way)", sits: "outside verus!", trait: "K", type: "external_type_specification", verdict: "trust",
      e: "#[derive(Debug, tbl_macros::ErrorDisplay)]\npub struct E(pub u64);", shows: /^MISSING {4}trait impl core::fmt::Display for tbl_probe::E, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:\d+ /m, fixes: [{ place: /^#\[derive\(Debug, tbl_macros::ErrorDisplay\)\]/, tags: ["Display"] }],
      decidedIn: "source/rust_verify/src/external.rs:686-737" },
    { id: "proc_derive_marked_plain", provenance: "proc-macro derive, marked #[automatically_derived]", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "#[derive(tbl_macros::EvilClone)]\npub struct F(pub u64);", shows: /^MISSING {4}trait impl core::clone::Clone for tbl_probe::F, a trait rustc uses on its own/m, fixes: [{ place: /^#\[derive\(tbl_macros::EvilClone\)\]/ }] },
    { id: "proc_attr_builder", provenance: "proc-macro attribute, marked #[automatically_derived] (typed-builder's way)", sits: "outside verus!", trait: "L", type: "plain, macro-written", verdict: "trust",
      outside: "#[tbl_macros::builder]\npub fn Navbar() -> u64 { 1 }", shows: /^MISSING {4}trait impl Clone for NavbarBuilder<T>, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:\d+ /m, fixes: [{ place: /^#\[tbl_macros::builder\]/, tags: ["Clone"] }] },
    { id: "proc_attr_regions", provenance: "two proc-macro attributes, each writing an impl beside its item", sits: "outside verus!", trait: "K", type: "plain, two items", verdict: "trust",
      outside: "pub struct Q(pub u64);\npub struct Q2(pub u64);\n\n#[tbl_macros::with_clone]\npub fn a() -> u64 { 1 }\n\n#[tbl_macros::with_get]\npub fn b() -> u64 { 2 }", shows: /^MISSING {4}trait impl core::clone::Clone for tbl_probe::Q, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:42 [\s\S]*^MISSING {4}trait impl crate::Get for tbl_probe::Q2, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:45 /m,
      fixes: [{ place: /^#\[tbl_macros::with_clone\]/, tags: ["Clone"] }, { place: /^#\[tbl_macros::with_get\]/, tags: ["Get"] }], misplaced: { place: /^#\[tbl_macros::with_clone\]/, tags: ["Clone", "Get"] } },
    { id: "proc_derive_lang", provenance: "proc-macro derive", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "#[derive(tbl_macros::FromByte)]\npub struct W(pub u64);", shows: /^MISSING {4}trait impl core::convert::From<u8> for tbl_probe::W, a trait rustc uses on its own/m, fixes: [{ place: /^#\[derive\(tbl_macros::FromByte\)\]/ }] },
    { id: "proc_derive_two", provenance: "proc-macro derive", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "#[derive(tbl_macros::TwoFroms)]\npub struct W2(pub u64);", shows: /^MISSING {4}trait impl core::convert::From<u8> for tbl_probe::W2, .*\(2 trusted impls are written here, and each needs a line of its own naming its trait/m,
      fixes: [{ place: /^#\[derive\(tbl_macros::TwoFroms\)\]/, tags: ["From<u8>", "From<u16>"] }] },
    { id: "proc_derive_bare", provenance: "proc-macro derive, its impl not marked #[automatically_derived]", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "#[derive(tbl_macros::FromByteBare)]\npub struct Wb(pub u64);", shows: /^MISSING {4}trait impl core::convert::From<u8> for tbl_probe::Wb, a trait rustc uses on its own, which Verus doesn't verify {2}src\/lib\.rs:\d+ /m, fixes: [{ place: /^#\[derive\(tbl_macros::FromByteBare\)\]/ }] },
    { id: "proc_macro_module", provenance: "function-like proc macro writing a module that holds an impl", sits: "a module no source item is in", trait: "K", type: "plain", verdict: "unplaceable",
      outside: "tbl_macros::gen_mod!();", shows: /^MISSING {4}trait impl crate::Get for tbl_probe::P, a trait Verus knows, which Verus doesn't verify {2}\(a macro wrote it, and nothing places it/m },
    { id: "proc_derive_other", provenance: "proc-macro derive", sits: "outside verus!", trait: "O", type: "plain", verdict: "not trust",
      outside: "#[derive(tbl_macros::Showy)]\npub struct S(pub u64);", fixes: [{ place: /^#\[derive\(tbl_macros::Showy\)\]/ }] },
    // macro_rules
    { id: "macro_outside", provenance: "macro_rules! outside verus!", sits: "outside verus!", trait: "K", type: "plain", verdict: "trust",
      outside: "macro_rules! mk_get {\n    ($t:ty) => {\n        impl Get for $t {\n            fn get(&self) -> u64 { 7 }\n        }\n    };\n}\nmk_get!(P);", shows: /^MISSING {4}trait impl Get for tbl_probe::P, a trait Verus knows/m, fixes: [{ place: /^ {8}impl Get for \$t/ }] },
    { id: "macro_in_verus_used_outside", provenance: "macro_rules! in verus!", sits: "outside verus!", trait: "K", type: "plain", verdict: "trust",
      inside: "macro_rules! mk_get {\n    ($t:ty) => {\n        impl Get for $t {\n            fn get(&self) -> u64 { 7 }\n        }\n    };\n}", outside: "mk_get!(P);", shows: /^MISSING {4}trait impl Get for tbl_probe::P, a trait Verus knows/m, fixes: [{ place: /^ {8}impl Get for \$t/ }] },
    { id: "macro_in_verus_used_inside", provenance: "macro_rules! in verus!", sits: "in verus!", trait: "K", type: "verus!", verdict: "trust",
      inside: "macro_rules! mk_get {\n    ($t:ty) => {\n        impl Get for $t {\n            fn get(&self) -> u64 { 0 }\n        }\n    };\n}\nmk_get!(V);", shows: /^MISSING {4}trait impl Get for tbl_probe::V, a trait Verus knows/m, fixes: [{ place: /^ {8}impl Get for \$t/ }] },
    { id: "macro_dropped_mark", provenance: "macro_rules! dropping its attributes", sits: "outside verus!", trait: "K", type: "plain", verdict: "trust",
      outside: "macro_rules! strip_attrs {\n    ($(#[$m:meta])* impl $($rest:tt)*) => { impl $($rest)* };\n}\nstrip_attrs! {\n    impl Get for P {\n        fn get(&self) -> u64 { 7 }\n    }\n}", shows: /^MISSING {4}trait impl Get for tbl_probe::P, a trait Verus knows, which Verus doesn't verify {2}src\/lib\.rs:\d+ /m, fixes: [{ place: /^strip_attrs! \{/ }] },
    // written by hand
    { id: "hand_verus_method", provenance: "hand-written", sits: "in verus!", trait: "K", type: "verus!", verdict: "verified",
      inside: "impl Get for V {\n    fn get(&self) -> (r: u64) { 0 }\n}", fixes: [{ place: /^impl Get for V/ }] },
    { id: "hand_verus_spec_only", provenance: "hand-written", sits: "in verus!", trait: "K", type: "verus!", verdict: "verified",
      inside: "impl Viewish for V {\n    open spec fn view(&self) -> u64 { self.x }\n}", fixes: [{ place: /^impl Viewish for V/ }] },
    { id: "hand_verus_assoc_only", provenance: "hand-written", sits: "in verus!", trait: "K", type: "verus!", verdict: "trust",
      inside: "impl Has for V {\n    type T = u64;\n}", shows: /^MISSING {4}trait impl Has for tbl_probe::V, a trait Verus knows/m, fixes: [{ place: /^impl Has for V/ }] },
    { id: "hand_verus_unsafe", provenance: "hand-written", sits: "in verus!", trait: "U", type: "verus!", verdict: "trust",
      inside: "unsafe impl Mark for V {}", shows: /^MISSING {4}unsafe impl Mark for tbl_probe::V, an axiom whatever its trait/m, fixes: [{ place: /^unsafe impl Mark for V/ }] },
    { id: "hand_verus_into_future", provenance: "hand-written", sits: "in verus!", trait: "L", type: "verus!", verdict: "refused",
      inside: "impl core::future::IntoFuture for V {\n    type Output = u64;\n    type IntoFuture = core::future::Ready<u64>;\n    fn into_future(self) -> Self::IntoFuture { core::future::ready(0) }\n}", shows: /^NOT VERIFIED tbl_probe --lib: cargo verus verify exits/m },
    { id: "hand_verus_cfg_attr_external", provenance: "cfg_attr(verus_keep_ghost, verifier::external)", sits: "in verus!", trait: "K", type: "verus!", verdict: "trust",
      inside: "#[cfg_attr(verus_keep_ghost, verifier::external)]\nimpl Get for V {\n    fn get(&self) -> (r: u64) { 7 }\n}", shows: /^MISSING {4}trait impl Get for tbl_probe::V, a trait Verus knows/m, fixes: [{ place: /^impl Get for V/ }] },
    { id: "hand_outside_known_plain", provenance: "hand-written", sits: "outside verus!", trait: "K", type: "plain", verdict: "trust",
      outside: getFor("P"), shows: /^MISSING {4}trait impl Get for tbl_probe::P, a trait Verus knows/m, fixes: [{ place: /^impl Get for P/ }] },
    { id: "hand_outside_known_verus", provenance: "hand-written", sits: "outside verus!", trait: "K", type: "verus!", verdict: "trust",
      outside: getFor("V"), shows: /^MISSING {4}trait impl Get for tbl_probe::V, a trait Verus knows/m, fixes: [{ place: /^impl Get for V/ }] },
    { id: "hand_outside_lang", provenance: "hand-written", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "impl Clone for P {\n    fn clone(&self) -> P { P(self.0) }\n}", shows: /^MISSING {4}trait impl Clone for tbl_probe::P, a trait rustc uses on its own/m, fixes: [{ place: /^impl Clone for P/ }] },
    { id: "hand_outside_auto_marker", provenance: "hand-written", sits: "outside verus!", trait: "L", type: "plain", verdict: "trust",
      outside: "impl Unpin for P {}", shows: /^MISSING {4}trait impl Unpin for tbl_probe::P, a trait rustc uses on its own/m, fixes: [{ place: /^impl Unpin for P/ }] },
    { id: "hand_outside_unsafe", provenance: "hand-written", sits: "outside verus!", trait: "U", type: "plain", verdict: "trust",
      outside: "unsafe impl Send for P {}", shows: /^MISSING {4}unsafe impl Send for tbl_probe::P, an axiom whatever its trait/m, fixes: [{ place: /^unsafe impl Send for P/ }] },
    { id: "hand_outside_unsafe_multiline", provenance: "hand-written", sits: "outside verus!", trait: "U", type: "plain", verdict: "trust",
      outside: "unsafe\nimpl Sync for P {}", shows: /^MISSING {4}unsafe impl Sync for tbl_probe::P, an axiom whatever its trait {2}src\/lib\.rs:\d+ /m, fixes: [{ place: /^unsafe$/ }] },
    { id: "hand_outside_other", provenance: "hand-written", sits: "outside verus!", trait: "O", type: "plain", verdict: "not trust",
      outside: "impl Shows for P {\n    fn show(&self) -> u64 { 7 }\n}", fixes: [{ place: /^impl Shows for P/ }] },
    { id: "hand_outside_alias", provenance: "hand-written", sits: "outside verus!", trait: "K", type: "alias", verdict: "trust",
      outside: `pub type A = P;\n${getFor("A")}`, shows: /^MISSING {4}trait impl Get for tbl_probe::A, a trait Verus knows/m, fixes: [{ place: /^impl Get for A/ }] },
    { id: "hand_outside_wrapper", provenance: "hand-written", sits: "outside verus!", trait: "K", type: "wrapper (Box)", verdict: "trust",
      outside: getFor("Box<P>"), shows: /^MISSING {4}trait impl Get for Box<P>, a trait Verus knows/m, fixes: [{ place: /^impl Get for Box<P>/ }] },
    { id: "hand_outside_ext_spec", provenance: "hand-written", sits: "outside verus!", trait: "L", type: "external_type_specification", verdict: "trust",
      outside: "impl Clone for E {\n    fn clone(&self) -> E { E(self.0) }\n}", shows: /^MISSING {4}trait impl Clone for tbl_probe::E, a trait rustc uses on its own/m, fixes: [{ place: /^impl Clone for E/ }] },
    { id: "hand_in_fn_body", provenance: "hand-written", sits: "a function's body", trait: "K", type: "plain", verdict: "trust",
      outside: `pub fn hide() {\n    ${getFor("P").replace(/\n/g, "\n    ")}\n}`, shows: /^MISSING {4}trait impl Get for tbl_probe::P, a trait Verus knows/m, fixes: [{ place: /^ {4}impl Get for P/ }] },
    { id: "hand_in_const_block", provenance: "hand-written", sits: "a const block", trait: "U", type: "plain", verdict: "trust",
      outside: "const _: () = {\n    unsafe impl Send for P {}\n};", shows: /^MISSING {4}unsafe impl Send for tbl_probe::P, an axiom whatever its trait/m, fixes: [{ place: /^ {4}unsafe impl Send for P/ }] },
    { id: "hand_build_only", provenance: "hand-written", sits: "build-only module", trait: "K", type: "plain", verdict: "build-only",
      outside: "// TRUSTED: glue the verifier never compiles.\n#[cfg(not(verus_keep_ghost))]\npub mod glue {\n    impl crate::Get for crate::P {\n        fn get(&self) -> u64 { 7 }\n    }\n}", shows: /^BUILD-ONLY MODULE tbl_probe::glue: impl crate::Get for crate::P implements a trait/m },
];

/** The table as Markdown, for the pull request. */
export function implTableMarkdown(): string {
    const rows = implTable.map(row => `| ${row.id} | ${row.provenance} | ${row.sits} | ${row.trait} | ${row.type} | ${row.verdict} |`);
    return [
        "| Probe | Where the impl comes from | Where it sits | Trait | Type | Verdict |",
        "| --- | --- | --- | --- | --- | --- |",
        ...rows,
        "",
        "Trait: K, one Verus knows (declared in `verus!` or given a spec); L, one rustc uses on its own (a lang item's or an auto trait), read from the toolchain's rust-src; U, an unsafe impl; O, any other.",
        "",
        ...Object.entries(verdictMeaning).map(([verdict, means]) => `- **${verdict}**: ${means}.`),
    ].join("\n");
}
