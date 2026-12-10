use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use std::time::{Duration, Instant};

use ast_grep_core::matcher::KindMatcher;
use ast_grep_core::{tree_sitter::LanguageExt, Language, MatchStrictness, Matcher, NodeMatch, Pattern};
use globset::{GlobBuilder, GlobSet, GlobSetBuilder};
use ignore::{DirEntry, WalkBuilder};
use napi::bindgen_prelude::*;
use napi_derive::napi;

use crate::language::PddLang;
use pdd_kit_natives_kernel::paging::{page, page_size};
use pdd_kit_natives_kernel::scope::{glob_free_prefix, scope_of, Scope};

#[napi(object)]
pub struct AstGrepOptions {
    pub patterns: Vec<String>,
    pub paths: Vec<String>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
    pub timeout_ms: Option<u32>,
    /// Node kinds to find instead of `patterns`, such as Verus's `function_item`: a declaration whose modifiers a pattern
    /// would have to spell out, as C#'s attributes and modifiers are. A kind a file's language lacks fails the search.
    pub kinds: Option<Vec<String>>,
    /// With `kinds`, what of each match to name in its `metaVariables`, each under its own name: a field's text, such as
    /// `name`, or else the texts of the match's children of that kind, such as Verus's `function_mode`, one a line. A name
    /// that is neither a field nor a kind of a file's language fails the search.
    pub fields: Option<Vec<String>>,
    /// The kind of node each pattern names, when the pattern is that node inside the code around it: in C a bare
    /// `$F($$$)` parses as a declaration, so every call is `void f(void) { $F($$$); }` with `call_expression`.
    pub selector: Option<String>,
    /// Folders the search stays inside: a file whose real path is outside every one of them, or can't be resolved, is
    /// skipped and reported, even when a symbolic link inside one of them leads to it. Without it, the search goes
    /// wherever `paths` lead.
    pub roots: Option<Vec<String>>,
}

#[napi(object)]
pub struct AstGrepMatch {
    pub path: String,
    pub text: String,
    pub byte_start: u32,
    pub byte_end: u32,
    pub start_line: u32,
    pub start_column: u32,
    pub end_line: u32,
    pub end_column: u32,
    pub meta_variables: BTreeMap<String, String>,
}

#[napi(object)]
pub struct AstGrepParseError {
    pub path: String,
    pub message: String,
}

#[napi(object)]
pub struct AstGrepResult {
    pub matches: Vec<AstGrepMatch>,
    pub files_searched: u32,
    pub limit_reached: bool,
    pub parse_errors: Vec<AstGrepParseError>,
    /// Every match, on every page.
    pub total_matches: u32,
    /// The files with a match, on every page.
    pub files_with_matches: u32,
}

pub struct AstGrepTask {
    options: Option<AstGrepOptions>,
    aborted: Arc<AtomicBool>,
}

impl Task for AstGrepTask {
    type Output = AstGrepResult;
    type JsValue = AstGrepResult;

    fn compute(&mut self) -> Result<Self::Output> {
        let options = self
            .options
            .take()
            .ok_or_else(|| Error::from_reason("ast_grep task was already computed"))?;
        search(options, self.aborted.clone())
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(output)
    }
}

/// Execute on napi's blocking worker so directory scans and parsing do not
/// block the JavaScript event loop. The optional signal's `aborted` state and
/// `abort` event listener are wired before queuing the task, preserving the
/// caller's signal properties and the exact `Aborted: Signal` error.
#[napi(ts_return_type = "Promise<AstGrepResult>")]
pub fn ast_grep(options: AstGrepOptions, signal: Option<Object>) -> Result<AsyncTask<AstGrepTask>> {
    let aborted = Arc::new(AtomicBool::new(false));
    if let Some(signal) = signal {
        if signal.get::<bool>("aborted")?.unwrap_or(false) {
            aborted.store(true, Ordering::Release);
        }
        let flag = Arc::clone(&aborted);
        let env = Env::from_raw(signal.value().env);
        let callback =
            env.create_function_from_closure::<(), (), _>("astGrepAbort", move |_context| {
                flag.store(true, Ordering::Release);
                Ok(())
            })?;
        let add_event_listener: Function<FnArgs<(String, Function<(), ()>)>, Unknown> =
            signal.get_named_property("addEventListener")?;
        add_event_listener.apply(signal, FnArgs::from(("abort".to_owned(), callback)))?;
    }
    Ok(AsyncTask::new(AstGrepTask {
        options: Some(options),
        aborted,
    }))
}

struct SearchControl {
    aborted: Arc<AtomicBool>,
    deadline: Option<Instant>,
}

impl SearchControl {
    fn new(aborted: Arc<AtomicBool>, timeout_ms: Option<u32>) -> Self {
        Self {
            aborted,
            deadline: timeout_ms
                .map(|timeout| Instant::now() + Duration::from_millis(timeout as u64)),
        }
    }

    fn check(&self) -> Result<()> {
        if self.aborted.load(Ordering::Acquire) {
            return Err(Error::from_reason("Aborted: Signal"));
        }
        if self
            .deadline
            .is_some_and(|deadline| Instant::now() >= deadline)
        {
            return Err(Error::from_reason("Aborted: Timeout"));
        }
        Ok(())
    }
}

fn search(options: AstGrepOptions, aborted: Arc<AtomicBool>) -> Result<AstGrepResult> {
    let control = SearchControl::new(aborted, options.timeout_ms);
    control.check()?;
    let kinds = options.kinds.unwrap_or_default();
    let fields = options.fields.unwrap_or_default();
    let patterns = if kinds.is_empty() {
        normalize_patterns(options.patterns)?
    } else {
        Vec::new()
    };
    if options.paths.is_empty() {
        return Err(Error::from_reason("paths must not be empty"));
    }
    let limit = page_size(options.limit);
    let offset = options.offset.unwrap_or(0) as usize;
    let roots = options.roots.as_deref().map(real_roots);
    let (candidates, mut parse_errors) = collect_candidates(&options.paths, roots.as_deref(), &control)?;
    let mut all_matches = Vec::new();
    let mut files_searched = 0u32;
    let mut pattern_cache: HashMap<&'static str, std::result::Result<Vec<Pattern>, String>> =
        HashMap::new();
    let mut kind_cache: HashMap<&'static str, std::result::Result<Vec<KindMatcher>, String>> =
        HashMap::new();

    for path in candidates {
        control.check()?;
        let Some(lang) = PddLang::from_path(&path) else {
            continue;
        };
        let source = match fs::read_to_string(&path) {
            Ok(source) => source,
            Err(err) => {
                parse_errors.push(AstGrepParseError {
                    path: path.to_string_lossy().to_string(),
                    message: format!("read error: {err}"),
                });
                continue;
            }
        };
        let (lang, source) = lang.for_source(source);
        files_searched += 1;
        let ast = lang.ast_grep(&source);
        // The first bad line lets a reader tell whether the matches they care about are near it.
        if let Some(bad) = ast
            .root()
            .dfs()
            .find(|node| node.is_error() || node.is_missing())
        {
            parse_errors.push(AstGrepParseError {
                path: path.to_string_lossy().to_string(),
                message: format!(
                    "parse error (first at line {}): syntax tree contains error or missing nodes",
                    bad.start_pos().line() + 1
                ),
            });
        }

        let lang_name = lang.canonical_name();
        let file = path.to_string_lossy().to_string();
        let found = if kinds.is_empty() {
            match pattern_cache
                .entry(lang_name)
                .or_insert_with(|| compile_patterns(&patterns, options.selector.as_deref(), lang))
            {
                Ok(compiled) => Ok(find_each(&ast, compiled, &[], &file, &control)?),
                Err(message) => Err(message.clone()),
            }
        } else {
            // A kind or a field the language lacks is a mistake in the query, never a file it can't read: it fails
            // the search.
            match kind_cache
                .entry(lang_name)
                .or_insert_with(|| compile_kinds(&kinds, &fields, lang))
            {
                Ok(compiled) => Ok(find_each(&ast, compiled, &fields, &file, &control)?),
                Err(message) => return Err(Error::from_reason(message.clone())),
            }
        };
        match found {
            Ok(matches) => all_matches.extend(matches),
            Err(message) => parse_errors.push(AstGrepParseError {
                path: file,
                message,
            }),
        }
    }

    all_matches.sort_by(|left, right| {
        left.path
            .cmp(&right.path)
            .then(left.byte_start.cmp(&right.byte_start))
            .then(left.byte_end.cmp(&right.byte_end))
    });
    let files_with_matches = all_matches
        .iter()
        .enumerate()
        .filter(|(index, found)| *index == 0 || all_matches[index - 1].path != found.path)
        .count();
    let (matches, limit_reached, total_matches) = page(all_matches, offset, limit);

    Ok(AstGrepResult {
        matches,
        files_searched,
        limit_reached,
        parse_errors,
        total_matches: total_matches as u32,
        files_with_matches: files_with_matches as u32,
    })
}

fn normalize_patterns(patterns: Vec<String>) -> Result<Vec<String>> {
    let normalized: Vec<String> = patterns
        .into_iter()
        .map(|pattern| pattern.trim().to_string())
        .filter(|pattern| !pattern.is_empty())
        .collect();
    if normalized.is_empty() {
        return Err(Error::from_reason(
            "patterns must contain at least one non-empty pattern",
        ));
    }
    Ok(normalized)
}

fn compile_patterns(
    patterns: &[String],
    selector: Option<&str>,
    lang: PddLang,
) -> std::result::Result<Vec<Pattern>, String> {
    patterns
        .iter()
        .map(|pattern| {
            let compiled = match selector {
                Some(selector) => Pattern::contextual(pattern, selector, lang),
                None => Pattern::try_new(pattern, lang),
            };
            let mut pattern = compiled.map_err(|err| {
                format!(
                    "pattern failed to parse for {}: {err}",
                    lang.canonical_name()
                )
            })?;
            pattern.strictness = MatchStrictness::Smart;
            Ok(pattern)
        })
        .collect()
}

fn compile_kinds(
    kinds: &[String],
    fields: &[String],
    lang: PddLang,
) -> std::result::Result<Vec<KindMatcher>, String> {
    if let Some(unknown) = fields
        .iter()
        .find(|name| lang.field_to_id(name).is_none() && KindMatcher::try_new(name, lang).is_err())
    {
        return Err(format!(
            "`{unknown}` is neither a field nor a node kind of {}",
            lang.canonical_name()
        ));
    }
    kinds
        .iter()
        .map(|kind| {
            KindMatcher::try_new(kind, lang)
                .map_err(|_| format!("`{kind}` is no node kind of {}", lang.canonical_name()))
        })
        .collect()
}

/// Every match of each of `matchers` in `ast`, with what each of `fields` names added to its captures.
fn find_each<M: Matcher + Clone>(
    ast: &ast_grep_core::AstGrep<ast_grep_core::tree_sitter::StrDoc<PddLang>>,
    matchers: &[M],
    fields: &[String],
    path: &str,
    control: &SearchControl,
) -> Result<Vec<AstGrepMatch>> {
    let mut matches = Vec::new();
    for matcher in matchers {
        control.check()?;
        for found in ast.root().find_all(matcher.clone()) {
            control.check()?;
            matches.push(to_match(&found, fields, path));
        }
    }
    Ok(matches)
}

fn to_match<D: ast_grep_core::Doc>(
    found: &NodeMatch<'_, D>,
    fields: &[String],
    path: &str,
) -> AstGrepMatch {
    let range = found.range();
    let start = found.start_pos();
    let end = found.end_pos();
    let meta_hash: HashMap<String, String> = found.get_env().clone().into();
    let mut meta_variables: BTreeMap<String, String> = meta_hash.into_iter().collect();
    for name in fields {
        let node = found.get_node();
        let text = match node.field(name) {
            Some(child) => Some(child.text().to_string()),
            None => {
                let children: Vec<String> = node
                    .children()
                    .filter(|child| child.kind() == name.as_str())
                    .map(|child| child.text().to_string())
                    .collect();
                (!children.is_empty()).then(|| children.join("\n"))
            }
        };
        if let Some(text) = text {
            meta_variables.insert(name.clone(), text);
        }
    }
    AstGrepMatch {
        path: path.to_string(),
        text: found.text().to_string(),
        byte_start: range.start as u32,
        byte_end: range.end as u32,
        start_line: start.line() as u32 + 1,
        start_column: start.column(found) as u32 + 1,
        end_line: end.line() as u32 + 1,
        end_column: end.column(found) as u32 + 1,
        meta_variables,
    }
}

/// The real paths of `roots`, which a candidate's real path is compared with; a root that doesn't resolve stays as given.
fn real_roots(roots: &[String]) -> Vec<PathBuf> {
    roots
        .iter()
        .map(|root| {
            let path = PathBuf::from(root);
            dunce::canonicalize(&path).unwrap_or(path)
        })
        .collect()
}

fn collect_candidates(
    targets: &[String],
    roots: Option<&[PathBuf]>,
    control: &SearchControl,
) -> Result<(Vec<PathBuf>, Vec<AstGrepParseError>)> {
    let mut files = Vec::new();
    let mut seen = HashSet::new();
    let mut walk_errors = Vec::new();
    for target in targets {
        control.check()?;
        let trimmed = target.trim();
        let target_path = PathBuf::from(trimmed);
        match scope_of(trimmed) {
            Scope::Skip => continue,
            Scope::Glob { node_modules } => {
                let base = glob_base(trimmed);
                let mut builder = GlobSetBuilder::new();
                builder.add(build_glob(trimmed)?);
                if target_path.is_relative() {
                    builder.add(build_glob(&absolutize_glob(trimmed)?)?);
                }
                let globset = builder
                    .build()
                    .map_err(|err| Error::from_reason(format!("invalid glob {trimmed}: {err}")))?;
                walk_root(
                    &base,
                    roots,
                    Some(&globset),
                    node_modules,
                    &mut seen,
                    &mut files,
                    &mut walk_errors,
                    control,
                )?;
            }
            Scope::Named { node_modules } => {
                let meta = fs::metadata(&target_path)
                    .map_err(|err| Error::from_reason(format!("path not found {trimmed}: {err}")))?;
                if meta.is_file() {
                    push_file(target_path, roots, &mut seen, &mut files, &mut walk_errors);
                } else if meta.is_dir() {
                    walk_root(
                        &target_path,
                        roots,
                        None,
                        node_modules,
                        &mut seen,
                        &mut files,
                        &mut walk_errors,
                        control,
                    )?;
                }
            }
        }
    }
    files.sort();
    Ok((files, walk_errors))
}

fn walk_root(
    root: &Path,
    roots: Option<&[PathBuf]>,
    globset: Option<&GlobSet>,
    include_node_modules: bool,
    seen: &mut HashSet<PathBuf>,
    files: &mut Vec<PathBuf>,
    walk_errors: &mut Vec<AstGrepParseError>,
    control: &SearchControl,
) -> Result<()> {
    let mut builder = WalkBuilder::new(root);
    builder
        .hidden(false)
        .git_ignore(true)
        .git_global(true)
        .git_exclude(true);
    if !include_node_modules {
        builder.filter_entry(|entry| !is_node_modules(entry));
    }
    for entry in builder.build() {
        control.check()?;
        let entry = match entry {
            Ok(entry) => entry,
            Err(err) => {
                let path = root.to_string_lossy().to_string();
                walk_errors.push(AstGrepParseError {
                    path,
                    message: format!("walk error: {err}"),
                });
                continue;
            }
        };
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        if PddLang::from_path(path).is_none() {
            continue;
        }
        if globset.is_some_and(|set| !set.is_match(path)) {
            continue;
        }
        push_file(path.to_path_buf(), roots, seen, files, walk_errors);
    }
    Ok(())
}

fn push_file(
    path: PathBuf,
    roots: Option<&[PathBuf]>,
    seen: &mut HashSet<PathBuf>,
    files: &mut Vec<PathBuf>,
    walk_errors: &mut Vec<AstGrepParseError>,
) {
    let normalized = match (dunce::canonicalize(&path), roots) {
        (Ok(real), Some(roots)) if !roots.iter().any(|root| real.starts_with(root)) => {
            return skip(path, "its real path is outside the allowed roots", walk_errors);
        }
        (Ok(real), _) => real,
        (Err(_), Some(_)) => return skip(path, "its real path can't be resolved", walk_errors),
        (Err(_), None) => path,
    };
    if seen.insert(normalized.clone()) {
        files.push(normalized);
    }
}

fn skip(path: PathBuf, why: &str, walk_errors: &mut Vec<AstGrepParseError>) {
    walk_errors.push(AstGrepParseError {
        path: path.to_string_lossy().to_string(),
        message: format!("skipped: {why}"),
    });
}

fn is_node_modules(entry: &DirEntry) -> bool {
    entry.file_name().to_str() == Some("node_modules") && entry.path().is_dir()
}

fn build_glob(value: &str) -> Result<globset::Glob> {
    GlobBuilder::new(value)
        .literal_separator(true)
        .build()
        .map_err(|err| Error::from_reason(format!("invalid glob {value}: {err}")))
}

/// The folder a glob's walk starts in: its path's components before the first one that holds a glob byte, or `.`.
fn glob_base(value: &str) -> PathBuf {
    let components: Vec<_> = Path::new(value).components().collect();
    let names: Vec<String> = components
        .iter()
        .map(|component| component.as_os_str().to_string_lossy().into_owned())
        .collect();
    let base: PathBuf = components[..glob_free_prefix(&names)]
        .iter()
        .map(|component| component.as_os_str())
        .collect();
    if base.as_os_str().is_empty() {
        PathBuf::from(".")
    } else {
        base
    }
}

fn absolutize_glob(value: &str) -> Result<String> {
    let cwd = std::env::current_dir().map_err(|err| Error::from_reason(err.to_string()))?;
    Ok(cwd.join(value).to_string_lossy().replace('\\', "/"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use pdd_kit_natives_kernel::scope::{has_glob, mentions_node_modules};
    use std::fs::write;

    /// The rules the kernel's scope replaced, kept as the reference it must agree with.
    fn has_glob_before(value: &str) -> bool {
        value.chars().any(|ch| matches!(ch, '*' | '?' | '[' | '{'))
    }

    fn mentions_node_modules_before(target: &str) -> bool {
        target.split(['/', '\\']).any(|part| part == "node_modules")
    }

    fn glob_base_before(value: &str) -> PathBuf {
        let mut base = PathBuf::new();
        for component in Path::new(value).components() {
            if has_glob_before(&component.as_os_str().to_string_lossy()) {
                break;
            }
            base.push(component.as_os_str());
        }
        if base.as_os_str().is_empty() {
            PathBuf::from(".")
        } else {
            base
        }
    }

    // The kernel decides by a trimmed target's bytes; the caller trims it with str::trim and cuts it into Path's
    // components. On every target joined from these pieces, the kernel's skip, glob, node_modules and glob base agree
    // with the rules it replaced.
    #[test]
    fn the_kernel_scope_agrees_with_the_rules_it_replaced() {
        let pieces = [
            "src", "node_modules", "node_modules2", "*", "?", "[a]", "{a,b}", "/", "\\", ".", "..", "é", " ", "\t",
        ];
        let mut targets = vec![String::new()];
        let mut last = vec![String::new()];
        for _ in 0..4 {
            last = last.iter().flat_map(|target| pieces.iter().map(move |piece| format!("{target}{piece}"))).collect();
            targets.extend(last.iter().cloned());
        }
        for target in targets {
            let trimmed = target.trim();
            assert_eq!(has_glob(trimmed), has_glob_before(trimmed), "glob in {target:?}");
            assert_eq!(mentions_node_modules(trimmed), mentions_node_modules_before(trimmed), "node_modules in {target:?}");
            match scope_of(trimmed) {
                Scope::Skip => assert!(trimmed.is_empty(), "{target:?}"),
                Scope::Glob { node_modules } => {
                    assert!(!trimmed.is_empty() && has_glob_before(trimmed), "{target:?}");
                    assert_eq!(node_modules, mentions_node_modules_before(trimmed), "{target:?}");
                    assert_eq!(glob_base(trimmed), glob_base_before(trimmed), "glob base of {target:?}");
                }
                Scope::Named { node_modules } => {
                    assert!(!trimmed.is_empty() && !has_glob_before(trimmed), "{target:?}");
                    assert_eq!(node_modules, mentions_node_modules_before(trimmed), "{target:?}");
                }
            }
        }
    }
    use tempfile::tempdir;

    fn options(pattern: &str, paths: Vec<String>) -> AstGrepOptions {
        AstGrepOptions {
            patterns: vec![pattern.to_string()],
            paths,
            limit: None,
            offset: None,
            timeout_ms: None,
            kinds: None,
            fields: None,
            selector: None,
            roots: None,
        }
    }

    fn run(pattern: &str, paths: Vec<String>) -> AstGrepResult {
        search(options(pattern, paths), Arc::new(AtomicBool::new(false))).unwrap()
    }

    #[test]
    fn verus_path_keeps_plain_rust_searchable() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("lib.rs");
        write(&path, "fn plain() {}\nverus! { spec fn verified() {} }\n").unwrap();
        let result = run(
            "fn $NAME() { $$$ }",
            vec![path.to_string_lossy().into_owned()],
        );
        assert!(!result.matches.is_empty());
    }

    #[test]
    fn kinds_find_each_declaration_whatever_its_modifiers_and_name_its_fields_and_children() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("Specs.cs");
        write(
            &path,
            "static class Specs {\n    [Spec] public static bool IsSorted(int[] xs) => true;\n    [Pure] static bool Ok(int x) { return true; }\n    bool Wf() { return true; }\n}\n",
        )
        .unwrap();
        let paths = vec![path.to_string_lossy().into_owned()];
        let search_kinds = |kinds: &[&str]| {
            search(
                AstGrepOptions {
                    kinds: Some(kinds.iter().map(|kind| kind.to_string()).collect()),
                    fields: Some(vec!["name".to_string(), "modifier".to_string()]),
                    ..options("", paths.clone())
                },
                Arc::new(AtomicBool::new(false)),
            )
        };
        let methods = search_kinds(&["method_declaration"]).unwrap();
        let named: Vec<(&str, &str)> = methods
            .matches
            .iter()
            .map(|found| {
                let modifiers = found.meta_variables.get("modifier").map_or("", String::as_str);
                (found.meta_variables["name"].as_str(), modifiers)
            })
            .collect();
        assert_eq!(
            named,
            vec![("IsSorted", "public\nstatic"), ("Ok", "static"), ("Wf", "")]
        );
        let unknown = search_kinds(&["function_item"]).err().unwrap();
        assert_eq!(unknown.reason, "`function_item` is no node kind of csharp");
        let unknown_field = search(
            AstGrepOptions {
                kinds: Some(vec!["method_declaration".to_string()]),
                fields: Some(vec!["nmae".to_string()]),
                ..options("", paths.clone())
            },
            Arc::new(AtomicBool::new(false)),
        )
        .err()
        .unwrap();
        assert_eq!(unknown_field.reason, "`nmae` is neither a field nor a node kind of csharp");
    }

    #[test]
    fn a_selector_finds_every_c_call_a_bare_call_pattern_misses() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("clause.c");
        write(
            &path,
            "void clause(void) { (in_range(x) && g(h(y), 2) == 0); }\n",
        )
        .unwrap();
        let paths = vec![path.to_string_lossy().into_owned()];
        assert!(run("$F($$$ARGS)", paths.clone()).matches.is_empty());
        let selected = search(
            AstGrepOptions {
                patterns: vec!["void f(void) { $F($$$ARGS); }".to_string()],
                selector: Some("call_expression".to_string()),
                ..options("", paths)
            },
            Arc::new(AtomicBool::new(false)),
        )
        .unwrap();
        let callees: Vec<&str> = selected
            .matches
            .iter()
            .map(|found| found.meta_variables["F"].as_str())
            .collect();
        assert_eq!(callees, vec!["in_range", "g", "h"]);
    }

    #[test]
    fn pulse_pragma_in_an_fst_file_is_searched_with_the_pulse_grammar() {
        let dir = tempdir().unwrap();
        let pulse = dir.path().join("Counter.fst");
        let fstar = dir.path().join("Plain.fst");
        write(
            &pulse,
            "module Counter\n#lang-pulse\n\nfn incr (r:ref int)\nrequires pts_to r 'v\nensures pts_to r ('v + 1)\n{\n  let v = !r;\n  r := v + 1;\n}\n",
        )
        .unwrap();
        write(&fstar, "module Plain\nlet incr (x:int) : int = x + 1\n").unwrap();
        let result = run(
            "fn $NAME $$$ { $$$ }",
            vec![
                pulse.to_string_lossy().into_owned(),
                fstar.to_string_lossy().into_owned(),
            ],
        );
        assert_eq!(result.matches.len(), 1);
        assert!(result.matches[0].path.ends_with("Counter.fst"));
        assert_eq!(result.matches[0].meta_variables["NAME"], "incr");
        assert_eq!(result.matches[0].start_line, 4);
        // `fn` is an ordinary F* identifier, so the plain F* file parses cleanly and simply has no match.
        assert!(result.parse_errors.is_empty());
        assert_eq!(result.files_searched, 2);
    }

    #[test]
    fn mixed_language_compile_failure_does_not_discard_other_matches() {
        let dir = tempdir().unwrap();
        let ts = dir.path().join("ok.ts");
        let rs = dir.path().join("other.rs");
        write(&ts, "function value() { return 1; }\n").unwrap();
        write(&rs, "fn value() {}\n").unwrap();
        let result = run(
            "function $NAME($$$) { $$$ }",
            vec![
                rs.to_string_lossy().into_owned(),
                ts.to_string_lossy().into_owned(),
            ],
        );
        assert!(!result.matches.is_empty());
        assert!(result
            .parse_errors
            .iter()
            .any(|error| error.path.ends_with("other.rs") && error.message.contains("verus")));
    }

    #[test]
    fn ordering_paging_and_limit_reached_are_global() {
        let dir = tempdir().unwrap();
        let first = dir.path().join("a.py");
        let second = dir.path().join("b.py");
        write(&first, "x = 1\nx = 1\n").unwrap();
        write(&second, "x = 1\n").unwrap();
        let mut page = options(
            "1",
            vec![
                second.to_string_lossy().into_owned(),
                first.to_string_lossy().into_owned(),
            ],
        );
        page.limit = Some(1);
        let all = search(page, Arc::new(AtomicBool::new(false))).unwrap();
        assert_eq!(all.matches.len(), 1);
        assert!(all.limit_reached);
        assert!(all.matches[0].path.ends_with("a.py"));
        assert_eq!((all.total_matches, all.files_with_matches), (3, 2), "the totals count every page");

        let mut second_page = options(
            "1",
            vec![
                first.to_string_lossy().into_owned(),
                second.to_string_lossy().into_owned(),
            ],
        );
        second_page.limit = Some(1);
        second_page.offset = Some(1);
        let result = search(second_page, Arc::new(AtomicBool::new(false))).unwrap();
        assert_eq!(result.matches.len(), 1);
        assert!(result.limit_reached);

        let mut final_page = options(
            "1",
            vec![
                first.to_string_lossy().into_owned(),
                second.to_string_lossy().into_owned(),
            ],
        );
        final_page.limit = Some(1);
        final_page.offset = Some(2);
        let result = search(final_page, Arc::new(AtomicBool::new(false))).unwrap();
        assert_eq!(result.matches.len(), 1);
        assert!(!result.limit_reached);
    }

    #[test]
    fn direct_child_and_recursive_globs_have_distinct_scope() {
        let dir = tempdir().unwrap();
        let nested = dir.path().join("nested");
        std::fs::create_dir(&nested).unwrap();
        write(dir.path().join("direct.ts"), "const value = 1;").unwrap();
        write(nested.join("deep.ts"), "const value = 1;").unwrap();
        let direct = run("1", vec![format!("{}/*.ts", dir.path().display())]);
        assert_eq!(direct.matches.len(), 1);
        let recursive = run("1", vec![format!("{}/**/*.ts", dir.path().display())]);
        assert_eq!(recursive.matches.len(), 2);
    }

    #[test]
    fn node_modules_and_gitignore_scanning_follow_scope_rules() {
        let dir = tempdir().unwrap();
        std::fs::create_dir(dir.path().join("node_modules")).unwrap();
        let git_dir = dir.path().join(".git");
        std::fs::create_dir(&git_dir).unwrap();
        write(git_dir.join("HEAD"), "ref: refs/heads/main\n").unwrap();
        std::fs::create_dir_all(git_dir.join("refs/heads")).unwrap();
        write(dir.path().join("ok.py"), "value = 1\n").unwrap();
        let ignored = dir.path().join("ignored.py");
        write(&ignored, "value = 1\n").unwrap();
        write(dir.path().join(".gitignore"), "ignored.py\n").unwrap();
        let dependency = dir.path().join("node_modules/dependency.py");
        write(&dependency, "value = 1\n").unwrap();
        let result = run("1", vec![dir.path().to_string_lossy().into_owned()]);
        assert_eq!(result.matches.len(), 1);
        let explicit = run("1", vec![dependency.to_string_lossy().into_owned()]);
        assert_eq!(explicit.matches.len(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn roots_keep_the_search_inside_them_even_through_a_symbolic_link() {
        let dir = tempdir().unwrap();
        let root = dir.path().join("project");
        let outside = dir.path().join("outside");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::create_dir_all(&outside).unwrap();
        write(root.join("inside.py"), "value = 1\n").unwrap();
        write(outside.join("secret.py"), "value = 1\n").unwrap();
        std::os::unix::fs::symlink(outside.join("secret.py"), root.join("link.py")).unwrap();
        let fenced = |paths: Vec<String>| {
            search(
                AstGrepOptions {
                    roots: Some(vec![root.to_string_lossy().into_owned()]),
                    ..options("1", paths)
                },
                Arc::new(AtomicBool::new(false)),
            )
            .unwrap()
        };
        let walked = fenced(vec![root.to_string_lossy().into_owned()]);
        assert_eq!(walked.files_searched, 1);
        assert!(walked.matches.iter().all(|found| found.path.ends_with("inside.py")));
        assert_eq!(walked.parse_errors.len(), 1);
        assert!(walked.parse_errors[0].path.ends_with("link.py"));
        assert_eq!(walked.parse_errors[0].message, "skipped: its real path is outside the allowed roots");
        let named = fenced(vec![outside.join("secret.py").to_string_lossy().into_owned()]);
        assert_eq!(named.files_searched, 0);
        assert!(named.matches.is_empty());
        let unfenced = run("1", vec![root.to_string_lossy().into_owned()]);
        assert_eq!(unfenced.files_searched, 2, "without roots the link is followed as before");
    }

    #[test]
    fn syntax_error_nodes_are_reported_without_suppressing_matches() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("broken.py");
        write(&path, "x = 1\ndef broken(:\n    return 1\n").unwrap();
        let result = run("1", vec![path.to_string_lossy().into_owned()]);
        assert!(!result.matches.is_empty());
        assert_eq!(result.parse_errors.len(), 1);
        assert!(
            result.parse_errors[0].message.starts_with("parse error (first at line 2):"),
            "names the first bad line: {}",
            result.parse_errors[0].message
        );
    }

    #[test]
    fn timeout_and_abort_errors_are_distinct() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("value.py");
        write(&path, "value = 1\n").unwrap();
        let mut timeout = options("1", vec![path.to_string_lossy().into_owned()]);
        timeout.timeout_ms = Some(0);
        let timeout_error = match search(timeout, Arc::new(AtomicBool::new(false))) {
            Ok(_) => panic!("timeout search unexpectedly succeeded"),
            Err(error) => error,
        };
        assert_eq!(timeout_error.reason, "Aborted: Timeout");
        let abort_error = match search(
            options("1", vec![path.to_string_lossy().into_owned()]),
            Arc::new(AtomicBool::new(true)),
        ) {
            Ok(_) => panic!("aborted search unexpectedly succeeded"),
            Err(error) => error,
        };
        assert_eq!(abort_error.reason, "Aborted: Signal");
    }
}
