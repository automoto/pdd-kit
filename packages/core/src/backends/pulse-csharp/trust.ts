/**
 * pulse-csharp's trust gate, which the prove command runs through `pdd-kit tool pulse-csharp trust` and CI through the
 * committed trust gate, after palcs has translated the C# (with `--print-ir`, its output kept as `palcs.ir` beside the
 * modules) and pal-csharp's F* has checked every module it wrote with `--report_assumes warn --message_format json`, each
 * module's messages kept beside it as `<module file>.messages`. Every fact it decides on comes from the tools' own output:
 * palcs's diagnostics, IR and modules, F*'s messages, and the C# compiler's own binding of the code, through the
 * compilation palcs itself makes (`Pal.Compiler.Frontend.Loader.Create` in the pinned pal-csharp, read by a small program
 * built against it, so an alias, a `global using`, a partial class, a Unicode escape or a string can't hide or fake an
 * attribute). The C# is read only to find a `// TRUSTED: <why>` comment at a line that output points to. It fails on
 *
 * - palcs's `[Admit]` (PALCS0900) and `Pal.Assume` (PALCS0902) warnings, whatever comment they have, any error it
 *   reports, and C# the compiler can't bind;
 * - a module F* wasn't run on or reported an error for, and any escape F* reports, 335 or 296;
 * - any line of the generated F* that `scanFStarSource` marks (`admit`, `assume`, `magic`, an option other than a solver
 *   limit, a solver override), the raw Pulse an `[IncludePulse]` or `[PulseBody]` brings in included;
 * - each of what pal-csharp's own source names as trust beyond those two (src/Pal.Annotations/Attributes.cs and
 *   doc/soundness-campaign.md, "Trust that must not be hidden", at the pinned commit) without its own TRUSTED comment:
 *   user-supplied Pulse (`[PulseBody]`, `[IncludePulse]`, `[IncludePulseFile]`, `[PulseType]`, and each
 *   `Pal.InlinePulse` palcs's IR shows, in code or a contract's string), the specification bindings (`[SpecBinding]`,
 *   `[SpecType]`, `[SpecOp]`, `[SpecCtor]`, `[SpecCase]`, `[RegionOp]`) and `[NonNull]`, which generates no null
 *   obligation; and a TRUSTED comment that sits on none of them. `[Plain]`, `[Wrapping]` and `Pal.Unreachable` aren't
 *   trust by that source: a plain class derives nothing (doc/translation.md R12.1), wrapping arithmetic is C#'s own
 *   (R22.14), and an unreachable point is a proof obligation (R27.48);
 * - C# the project's Release build compiles otherwise than palcs read it, as `dotnet msbuild` evaluates that build and
 *   the C# compiler reads both (see `markersProgram`), a `[Lemma]` that build keeps (no `[Conditional]`, or one on a
 *   symbol it defines, by the compiler's binding of the attribute, so no alias, target or layout hides it), and `[Wrapping]`
 *   where that build checks overflow, since it throws where palcs takes the arithmetic to wrap;
 * - a member pal-csharp must verify with no function in a module F* verified cleanly at the C# start palcs's provenance
 *   (`source_range_info.json`) records for it: each method, constructor, operator, property or indexer with a body in
 *   the files given, and each lambda palcs lifts, as the C# compiler reads them (`palcsObligations`), unless
 *   pal-csharp's own rules exempt it, which the account prints. A module counts only when F* says it verified it, with
 *   no error and no escape, so a member palcs silently skips, or one F* never verified, is unproved.
 *
 * It imports only Node's own modules and pdd-kit modules that do, since the committed trust gate carries it.
 */
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";

import { pathFrom, repositoryPath, shownPath } from "../../workflows/lib/repository-paths.ts";
import { escapeReport, scanFStarSource, tacticAdmit } from "../fstar-kit/report.ts";
import { readFStarOutput } from "../../readers/fstar.ts";
import { readSourceRanges } from "../../readers/palcs-ranges.ts";
import { commandProgram, notOnPath, spawnProgram } from "../../program-launch.ts";
import { TrustLedger } from "../../trust/ledger.ts";
import { matchTrusted, readSourceText, type Site, type SourceText } from "../trust-kit/sites.ts";
import { dotnetEnv, dotnetProgram, dotnetSdk, projectSdk } from "./dotnet.ts";
import { sdkGlobalJson } from "./setup.ts";
import { printedPath, printedTail, printedText } from "../../workflows/lib/printed-path.ts";

/** The attributes whose every use is trust pal-csharp takes, each of which needs its TRUSTED comment. */
export const trustedAttributes: readonly string[] = ["PulseBody", "IncludePulse", "IncludePulseFile", "PulseType", "SpecBinding", "SpecType", "SpecOp", "SpecCtor", "SpecCase", "RegionOp", "NonNull"];

/** The file palcs's `--print-ir` output is kept in, beside the modules it wrote. */
export const palcsIrFile = "palcs.ir";

/** palcs's build folder in a pal-csharp checkout, which holds the compiler, its annotations and the Roslyn it binds with. */
export const palcsBin = (home: string) => join(home, "src", "Pal.Tool", "bin", "Debug", "net10.0");

/**
 * The program that reads, from the compilation palcs makes of the given files, every attribute the compiler binds to a
 * type in PalLang, each error the compilation has, and each attribute it can't bind: one JSON line apiece with its file
 * and line. Given the build's preprocessor symbols (PDD_KIT_BUILD_DEFINES, with PDD_KIT_BUILD_FILES, the files the build
 * compiles, PDD_KIT_BUILD_LANGVERSION, PDD_KIT_BUILD_USINGS, its global usings, and PDD_KIT_BUILD_NAME, what to call it),
 * it compiles the same files as the build does and prints a `drift` line for each member that isn't a [Spec] or a
 * [Lemma] and reads otherwise there: other tokens, a name bound to another symbol or an expression of another type, or
 * a call ghost in one (PalLang's, a [Spec], a [Lemma], or erased by [Conditional]) and not erased in the other, the C#
 * compiler's own reading of both; a member ghost in one and not the other; a member only the build has; one only palcs's
 * compilation has that isn't ghost or a trust marker; a [Lemma] the build keeps, with no [Conditional] or one on a symbol
 * it defines, and any [Lemma] on a local function or a lambda; and an error the build has. A ghost member may be absent
 * from the build: what would call it there binds to nothing or to another member, which the bindings compared find.
 */
const markersProgram = `using System.Text.Json;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Operations;

var compilation = Pal.Compiler.Frontend.Loader.Create(args);
void Print(string kind, Location location, string name, string? message = null)
{
    var span = location.GetLineSpan();
    Console.WriteLine(JsonSerializer.Serialize(new { kind, file = span.Path, line = span.StartLinePosition.Line + 1, name, message }));
}
foreach (var error in compilation.GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error)) Print("error", error.Location, error.GetMessage());
foreach (var tree in compilation.SyntaxTrees)
{
    var model = compilation.GetSemanticModel(tree);
    foreach (var attribute in tree.GetRoot().DescendantNodes().OfType<AttributeSyntax>())
    {
        var info = model.GetSymbolInfo(attribute);
        var type = (info.Symbol ?? info.CandidateSymbols.FirstOrDefault())?.ContainingType;
        if (type is null) Print("unbound", attribute.GetLocation(), attribute.Name.ToString());
        else if (type.ContainingNamespace?.ToDisplayString() == "PalLang") Print("attribute", attribute.GetLocation(), type.Name);
    }
}

// The members pal-csharp must verify, each a \`member\` line at the token palcs's provenance records for it: each method,
// constructor, operator, property or indexer with a body in the files given, and each lambda in one. A member pal-csharp's
// own rules exempt carries why in its message: a ghost member, an override of a [Model], a specification binding, a
// member of a specification type, of an exception class, a [Region] class's constructor, or, under
// [assembly: TranslateAnnotatedOnly], an unannotated member; and a lambda passed to PalLang or to another assembly.
bool PalAttribute(AttributeData a) => a.AttributeClass?.ContainingNamespace?.ToDisplayString() == "PalLang";
bool PalNamed(ISymbol? s, params string[] names) => s is not null && s.GetAttributes().Any(a => PalAttribute(a) && names.Contains(a.AttributeClass!.Name));
bool Annotated(ISymbol? s) => s is not null && s.GetAttributes().Any(PalAttribute);
var annotatedOnly = compilation.Assembly.GetAttributes().Any(a => PalAttribute(a) && a.AttributeClass!.Name == "TranslateAnnotatedOnlyAttribute");
bool SpecTypeDeclaration(INamedTypeSymbol? t) => t is not null && (PalNamed(t, "SpecTypeAttribute") || t.GetMembers().Any(m => PalNamed(m, "SpecOpAttribute", "SpecCtorAttribute", "RegionOpAttribute")));
bool ModelChain(ISymbol? s) => s switch
{
    IPropertySymbol p => PalNamed(p, "ModelAttribute") || ModelChain(p.OverriddenProperty),
    IMethodSymbol m => PalNamed(m, "ModelAttribute") || ModelChain(m.OverriddenMethod),
    _ => false,
};
// The framework's System.Exception, from the assembly that declares System.Object, so a type the code declares with
// the same name is never taken for it.
var frameworkException = compilation.GetSpecialType(SpecialType.System_Object).ContainingAssembly.GetTypeByMetadataName("System.Exception");
bool ExceptionClass(INamedTypeSymbol? t)
{
    for (var at = t; at is not null; at = at.BaseType) if (frameworkException is not null && SymbolEqualityComparer.Default.Equals(at, frameworkException)) return true;
    return false;
}
// Whether converting a value to the target type runs no code: an identity conversion, or an implicit numeric, constant,
// null or default literal, enumeration, reference, boxing or nullable one, never to a tuple; not a user-defined one,
// one bound at run time (dynamic), or any other kind, which may call code (a tuple's elements, an interpolated string
// handler, a span, a collection or a target-typed new).
bool PlainConversion(ExpressionSyntax value, ITypeSymbol? target, SemanticModel model)
{
    if (target is null) return false;
    var conversion = model.ClassifyConversion(value, target);
    if (!conversion.Exists || conversion.IsUserDefined || conversion.IsDynamic) return false;
    return conversion.IsIdentity || conversion.IsImplicit && (conversion.IsNumeric || conversion.IsConstantExpression || conversion.IsNullLiteral
        || conversion.IsDefaultLiteral || conversion.IsEnumeration || conversion.IsReference || conversion.IsBoxing
        || conversion.IsNullable && target is INamedTypeSymbol { TypeArguments: [{ IsTupleType: false }] });
}
// Whether a constructor of the type only stores parameters and constants in the new object's own instance fields and
// auto-properties, as pal-csharp models it, the record it builds: each store's destination an instance field or an
// auto-property the type declares, through no setter code and no user-defined conversion; and the constructor it chains
// to, written or not, one that does the same, or System.Object's or System.Exception's own, given only parameters and
// constants.
bool ChainsToStores(IMethodSymbol target, int depth) => target.ContainingType.SpecialType == SpecialType.System_Object
    || frameworkException is not null && SymbolEqualityComparer.Default.Equals(target.ContainingType, frameworkException)
    || target.DeclaringSyntaxReferences.Length > 0 && target.DeclaringSyntaxReferences.All(r => r.GetSyntax() is ConstructorDeclarationSyntax next && OnlyStores(next, compilation.GetSemanticModel(next.SyntaxTree), target.ContainingType, depth + 1));
bool OnlyStores(ConstructorDeclarationSyntax c, SemanticModel model, INamedTypeSymbol type, int depth = 0)
{
    bool Plain(ExpressionSyntax x) => model.GetConstantValue(x).HasValue || model.GetSymbolInfo(x).Symbol is IParameterSymbol;
    bool Own(ISymbol? destination) => destination switch
    {
        IFieldSymbol { IsStatic: false } field => SymbolEqualityComparer.Default.Equals(field.ContainingType, type),
        IPropertySymbol { IsStatic: false } property => SymbolEqualityComparer.Default.Equals(property.ContainingType, type)
            && type.GetMembers().OfType<IFieldSymbol>().Any(f => SymbolEqualityComparer.Default.Equals(f.AssociatedSymbol, property)),
        _ => false,
    };
    bool Store(ExpressionSyntax x) => x is AssignmentExpressionSyntax a && a.IsKind(SyntaxKind.SimpleAssignmentExpression)
        && (a.Left is IdentifierNameSyntax || a.Left is MemberAccessExpressionSyntax { Expression: ThisExpressionSyntax })
        && model.GetSymbolInfo(a.Left).Symbol is { } destination && Own(destination) && Plain(a.Right)
        && PlainConversion(a.Right, model.GetTypeInfo(a.Left).Type, model);
    if (depth > 8) return false;
    if (c.Initializer is { } chained)
    {
        if (model.GetSymbolInfo(chained).Symbol is not IMethodSymbol target || !ChainsToStores(target, depth)) return false;
        if (!chained.ArgumentList.Arguments.All(argument => Plain(argument.Expression) && PlainConversion(argument.Expression, model.GetTypeInfo(argument.Expression).ConvertedType, model))) return false;
    }
    // Without an initializer, a class's constructor still calls its base type's, the one the compiler binds, given only
    // the constant defaults of its optional parameters; a struct's calls none.
    else if ((model.GetOperation(c) as IConstructorBodyOperation)?.Initializer is { } implicitCall)
    {
        if (implicitCall is not IExpressionStatementOperation { Operation: IInvocationOperation call } || !ChainsToStores(call.TargetMethod, depth)
            || !call.Arguments.All(argument => argument.ArgumentKind == ArgumentKind.DefaultValue && argument.Value.ConstantValue.HasValue)) return false;
    }
    else if (!type.IsValueType) return false;
    if (c.ExpressionBody is { } arrow) return Store(arrow.Expression);
    return c.Body is null || c.Body.Statements.All(statement => statement is ExpressionStatementSyntax { Expression: var x } && Store(x));
}
// Whether an initializer runs no code of its own: a constant, a default, or an empty array (new T[0], Array.Empty<T>(),
// which pal-csharp reads as a fresh empty array, R22.8), with any ! or parentheses around it.
bool NoCode(ExpressionSyntax value, SemanticModel model, ITypeSymbol? target)
{
    if (!PlainConversion(value, target, model)) return false;
    while (value is PostfixUnaryExpressionSyntax { RawKind: (int)SyntaxKind.SuppressNullableWarningExpression } or ParenthesizedExpressionSyntax)
        value = value is PostfixUnaryExpressionSyntax suppressed ? suppressed.Operand : ((ParenthesizedExpressionSyntax)value).Expression;
    if (model.GetConstantValue(value).HasValue || value.IsKind(SyntaxKind.DefaultLiteralExpression) || value is DefaultExpressionSyntax) return true;
    if (value is ArrayCreationExpressionSyntax { Initializer: null } array && array.Type.RankSpecifiers.Count == 1 && array.Type.RankSpecifiers[0].Sizes is [var size] && model.GetConstantValue(size) is { HasValue: true, Value: 0 }) return true;
    // The framework's own Array.Empty<T>(), as the compiler knows it: corlib's System.Array, never a type that only shares its name.
    return value is InvocationExpressionSyntax { ArgumentList.Arguments.Count: 0 } call && model.GetSymbolInfo(call).Symbol is IMethodSymbol { Name: "Empty", IsStatic: true, Arity: 1, Parameters.Length: 0, ContainingType.SpecialType: SpecialType.System_Array };
}
// Whether a field's or a property's initializer is code the account asks about: not a specification's, and under
// [assembly: TranslateAnnotatedOnly] only in a type pal-csharp's annotations reach.
bool InitializerAsked(ISymbol member)
{
    if (PalNamed(member, "SpecAttribute", "ModelAttribute") || member.ContainingType is not { } owner || SpecTypeDeclaration(owner) || PalNamed(owner, "SpecAttribute")) return false;
    return !annotatedOnly || owner.GetAttributes().Any(PalAttribute) || owner.GetMembers().Any(m => Annotated(m) || m is IPropertySymbol p && (Annotated(p.GetMethod) || Annotated(p.SetMethod)));
}
string? Exempt(ISymbol symbol)
{
    if (PalNamed(symbol, "SpecAttribute", "LemmaAttribute", "ModelAttribute")) return "ghost: a [Spec], [Lemma] or [Model]";
    if (ModelChain(symbol)) return "an override of a [Model], a specification (R9.6)";
    if (PalNamed(symbol, "SpecOpAttribute", "SpecCtorAttribute", "SpecCaseAttribute", "SpecBindingAttribute")) return "a specification binding, its F* meaning trusted as written";
    if (SpecTypeDeclaration(symbol.ContainingType)) return "a member of a specification type (R11.1a)";
    // An exception class's, or a [Region] class's, constructor that only stores its parameters and constants in the
    // object's own fields: pal-csharp models it as the record it builds and never compiles its body. Any other code in
    // such a class is asked for, and unproved when palcs passes it over.
    if (symbol is IMethodSymbol { MethodKind: MethodKind.Constructor } ctor && (ExceptionClass(symbol.ContainingType) || PalNamed(symbol.ContainingType, "RegionAttribute"))
        && ctor.DeclaringSyntaxReferences.All(r => r.GetSyntax() is ConstructorDeclarationSyntax c && OnlyStores(c, compilation.GetSemanticModel(c.SyntaxTree), ctor.ContainingType)))
        return ExceptionClass(symbol.ContainingType) ? "an exception class's constructor that only stores its parameters, in palcs's Exceptions module (R19.1)" : "a [Region] class's constructor that only stores its parameters (R27.16)";
    // A property's or an indexer's contract may sit on the property or on an accessor (R22.13).
    var annotated = Annotated(symbol) || symbol is IMethodSymbol { AssociatedSymbol: { } owner } && Annotated(owner)
        || symbol is IPropertySymbol p && (Annotated(p.GetMethod) || Annotated(p.SetMethod));
    if (annotatedOnly && !annotated) return "unannotated, outside [assembly: TranslateAnnotatedOnly]'s scope (R20.1, R22.3)";
    return null;
}
void PrintMember(SyntaxToken token, string name, string role, string? exempt, string kind = "member", ISymbol? function = null)
{
    var span = token.GetLocation().GetLineSpan();
    // The function palcs names for it (Pal.Compiler's Naming.Of, R2.1), so a setter's evidence is told from a getter's by its name.
    var named = function is null ? null : Pal.Compiler.Frontend.Naming.Of(function);
    Console.WriteLine(JsonSerializer.Serialize(new { kind, file = span.Path, line = span.StartLinePosition.Line + 1, character = span.StartLinePosition.Character, name, role, message = exempt, function = named }));
}
bool HasBody(SyntaxNode? body) => body is not null;
var given = new HashSet<string>(args.Select(Path.GetFullPath));
foreach (var tree in compilation.SyntaxTrees.Where(t => given.Contains(Path.GetFullPath(t.FilePath))))
{
    var model = compilation.GetSemanticModel(tree);
    // The lambdas palcs lifts into functions of their own in a member it verifies: each passed, with each lambda around
    // it, to a method the compilation declares. One passed to PalLang (Pal.Forall) is specification, and one passed to
    // a method from another assembly (LINQ) is read through that method's image, so neither is a function of its own.
    void Lambdas(SyntaxNode member, ISymbol symbol)
    {
        foreach (var lambda in member.DescendantNodes().OfType<AnonymousFunctionExpressionSyntax>())
        {
            var lifted = true;
            for (SyntaxNode? at = lambda; at is not null && at != member; at = at.Parent)
            {
                if (at is not AnonymousFunctionExpressionSyntax || at.Parent is not ArgumentSyntax { Parent.Parent: InvocationExpressionSyntax call }) continue;
                var target = model.GetSymbolInfo(call).Symbol as IMethodSymbol;
                if (target is null || target.ContainingNamespace?.ToDisplayString() == "PalLang" || target.OriginalDefinition.DeclaringSyntaxReferences.IsEmpty) lifted = false;
            }
            PrintMember(lambda.GetFirstToken(), $"a lambda in {symbol.ToDisplayString()}", "", lifted ? null : "passed to PalLang or to a method another assembly declares, so no function of its own");
        }
    }
    foreach (var node in tree.GetRoot().DescendantNodes())
    {
        switch (node)
        {
            // A method or a constructor, at its name as palcs's provenance records it; an operator, a conversion and any
            // other method declaration at its first token, as palcs takes it (Pal.Compiler's Candidate.Identifier).
            case BaseMethodDeclarationSyntax method when method.Body is not null || method.ExpressionBody is not null:
            {
                if (model.GetDeclaredSymbol(method) is not IMethodSymbol symbol) continue;
                if (method is DestructorDeclarationSyntax) { PrintMember(method.GetFirstToken(), symbol.ToDisplayString(), "", "a destructor, a member shape the trust account doesn't classify", "unclassified"); continue; }
                var token = method switch { MethodDeclarationSyntax m => m.Identifier, ConstructorDeclarationSyntax c => c.Identifier, _ => method.GetFirstToken() };
                var exempt = Exempt(symbol);
                PrintMember(token, symbol.ToDisplayString(), "", exempt);
                if (exempt is null) Lambdas(method, symbol);
                continue;
            }
            // A property or an indexer: each accessor with a body is a function of its own (R9.20, R22.13), all at the
            // property's name or the indexer's this, a setter apart from the getter by its role.
            case BasePropertyDeclarationSyntax property when property is PropertyDeclarationSyntax or IndexerDeclarationSyntax:
            {
                if (model.GetDeclaredSymbol(property) is not IPropertySymbol symbol) continue;
                var token = property is PropertyDeclarationSyntax named ? named.Identifier : ((IndexerDeclarationSyntax)property).ThisKeyword;
                if (property is PropertyDeclarationSyntax { Initializer.Value: var value } && !NoCode(value, model, symbol.Type) && InitializerAsked(symbol))
                    PrintMember(token, symbol.ToDisplayString(), "", "a property initializer that runs code, which the trust account doesn't classify", "unclassified");
                var arrow = property is PropertyDeclarationSyntax p ? p.ExpressionBody : ((IndexerDeclarationSyntax)property).ExpressionBody;
                if (arrow is not null)
                {
                    var exempt = Exempt(symbol);
                    PrintMember(token, symbol.ToDisplayString(), "get", exempt);
                    if (exempt is null) Lambdas(property, symbol);
                    continue;
                }
                foreach (var accessor in property.AccessorList is null ? Enumerable.Empty<AccessorDeclarationSyntax>() : property.AccessorList.Accessors)
                {
                    if (accessor.Body is null && accessor.ExpressionBody is null) continue;
                    var role = accessor.Keyword.ValueText;
                    if (role is not ("get" or "set" or "init")) { PrintMember(accessor.Keyword, $"{symbol.ToDisplayString()}.{role}", role, "an accessor the trust account doesn't classify", "unclassified"); continue; }
                    var exempt = Exempt(symbol) ?? (model.GetDeclaredSymbol(accessor) is { } method ? Exempt(method) : null);
                    PrintMember(token, $"{symbol.ToDisplayString()}.{role}", role == "get" ? "get" : "set", exempt, "member", model.GetDeclaredSymbol(accessor));
                    if (exempt is null) Lambdas(accessor, symbol);
                }
                continue;
            }
            // A field's or an auto-property's initializer that runs code when the object, or the type, is made; palcs passes
            // such code over.
            case VariableDeclaratorSyntax { Initializer.Value: var value, Parent.Parent: FieldDeclarationSyntax or EventFieldDeclarationSyntax } variable
                when !NoCode(value, model, (model.GetDeclaredSymbol(variable) as IFieldSymbol)?.Type ?? (model.GetDeclaredSymbol(variable) as IEventSymbol)?.Type):
            {
                var field = model.GetDeclaredSymbol(variable);
                if (field is null || !InitializerAsked(field)) continue;
                PrintMember(variable.Identifier, field.ToDisplayString(), "", $"{(field is IEventSymbol ? "an event's" : "a field")} initializer that runs code, which the trust account doesn't classify", "unclassified");
                continue;
            }
            // Executable code in a shape the account doesn't classify: never passed over, never exempt.
            case EventDeclarationSyntax e when e.AccessorList?.Accessors.Any(a => a.Body is not null || a.ExpressionBody is not null) == true:
                PrintMember(e.Identifier, model.GetDeclaredSymbol(e)?.ToDisplayString() ?? e.Identifier.ValueText, "", "an event with accessors, a member shape the trust account doesn't classify", "unclassified");
                continue;
            case LocalFunctionStatementSyntax local when local.Body is not null || local.ExpressionBody is not null:
                PrintMember(local.Identifier, local.Identifier.ValueText, "", "a local function, a member shape the trust account doesn't classify", "unclassified");
                continue;
            case GlobalStatementSyntax global:
                PrintMember(global.GetFirstToken(), "a top-level statement", "", "a top-level statement, which the trust account doesn't classify", "unclassified");
                continue;
            case TypeDeclarationSyntax type when type.ParameterList is not null:
                // A primary constructor has no body of its own: its parameters are captured, or for a record are its
                // properties, which the compiler writes. Arguments it passes to a base constructor are code it runs.
                if (type.BaseList?.Types.OfType<PrimaryConstructorBaseTypeSyntax>().Any(b => b.ArgumentList.Arguments.Count > 0) == true)
                    PrintMember(type.Identifier, model.GetDeclaredSymbol(type)?.ToDisplayString() ?? type.Identifier.ValueText, "", "a primary constructor's arguments to its base, which the trust account doesn't classify", "unclassified");
                continue;
        }
    }
}

var defines = Environment.GetEnvironmentVariable("PDD_KIT_BUILD_DEFINES");
if (defines is null) return;
var buildName = Environment.GetEnvironmentVariable("PDD_KIT_BUILD_NAME") ?? "the build";
string[] trustMarkers = [${trustedAttributes.map(name => `"${name}Attribute"`).join(", ")}];
var compiled = new HashSet<string>((Environment.GetEnvironmentVariable("PDD_KIT_BUILD_FILES") ?? "").Split('\\n', StringSplitOptions.RemoveEmptyEntries).Select(Path.GetFullPath));
var options = ((CSharpParseOptions)compilation.SyntaxTrees.First().Options).WithPreprocessorSymbols(defines.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries));
var langVersion = Environment.GetEnvironmentVariable("PDD_KIT_BUILD_LANGVERSION");
if (!string.IsNullOrEmpty(langVersion) && LanguageVersionFacts.TryParse(langVersion, out var version)) options = options.WithLanguageVersion(version);
var pairs = compilation.SyntaxTrees.Select(tree => (Pal: tree, Build: compiled.Contains(Path.GetFullPath(tree.FilePath)) ? CSharpSyntaxTree.ParseText(tree.GetText(), options, tree.FilePath) : null)).ToList();
var build = compilation.RemoveAllSyntaxTrees().AddSyntaxTrees(pairs.Where(pair => pair.Build is not null).Select(pair => pair.Build!));
var usings = Environment.GetEnvironmentVariable("PDD_KIT_BUILD_USINGS") ?? "";
if (usings.Trim().Length > 0) build = build.AddSyntaxTrees(CSharpSyntaxTree.ParseText(usings, options, "PddKitGlobalUsings.g.cs"));
foreach (var error in build.GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error)) Print("drift", error.Location, "", $"{buildName} doesn't compile it as palcs's compilation does: {error.GetMessage()}");

bool HasPalAttribute(ISymbol? symbol, params string[] names) => symbol is not null && symbol.GetAttributes().Any(a => a.AttributeClass?.ContainingNamespace?.ToDisplayString() == "PalLang" && names.Contains(a.AttributeClass.Name));
bool Ghost(ISymbol? symbol) => HasPalAttribute(symbol, "SpecAttribute", "LemmaAttribute");
var releaseSymbols = new HashSet<string>(options.PreprocessorSymbolNames);
// The [Conditional] symbols the compiler reads on a method: an attribute named System.Diagnostics.ConditionalAttribute
// that the compiler takes for the conditional, by its constructor taking one string (Roslyn's
// AttributeDescription.ConditionalAttribute), whatever assembly declares it; one of that name with another constructor
// erases nothing.
List<string> Conditions(ISymbol? symbol) => symbol is IMethodSymbol method
    ? (method.ReducedFrom ?? method).OriginalDefinition.GetAttributes().Where(a => a.AttributeClass?.ToDisplayString() == "System.Diagnostics.ConditionalAttribute" && a.AttributeConstructor is { Parameters.Length: 1 } constructor && constructor.Parameters[0].Type.SpecialType == SpecialType.System_String).Select(a => a.ConstructorArguments.FirstOrDefault().Value as string).OfType<string>().ToList()
    : [];
// Ghost: a [Spec] or a [Lemma], or a method whose every [Conditional] symbol the Release build leaves undefined, so it
// never runs there; the same rule on both sides, read against the Release build's symbols.
bool GhostMember(ISymbol? symbol, SyntaxTree? release)
{
    if (Ghost(symbol)) return true;
    var conditions = Conditions(symbol);
    return conditions.Count > 0 && conditions.All(c => release is null ? !releaseSymbols.Contains(c) : !Defined(release, c));
}
string Why(ISymbol? symbol) => symbol is null ? "absent"
    : HasPalAttribute(symbol, "LemmaAttribute") ? "a [Lemma]" : HasPalAttribute(symbol, "SpecAttribute") ? "a [Spec]"
    : Conditions(symbol).Count > 0 ? $"{string.Join(", ", Conditions(symbol).Select(c => $"[Conditional(\\"{c}\\")]"))}"
    : "ordinary code";
string Named(MemberDeclarationSyntax node, ISymbol? symbol) => symbol?.ToDisplayString() ?? node.Kind().ToString();
string Id(ISymbol? symbol) => symbol is null ? "" : $"{symbol.Kind}:{symbol.GetDocumentationCommentId() ?? symbol.ToDisplayString()}";
string Shown(ISymbol? symbol) => symbol is null ? "nothing" : symbol.ToDisplayString();
bool Header(SyntaxNode node, SyntaxNode root) => node == root || node is not MemberDeclarationSyntax;
List<SyntaxToken> Tokens(MemberDeclarationSyntax node) => (node is BaseTypeDeclarationSyntax ? node.DescendantTokens(child => Header(child, node)) : node.DescendantTokens()).ToList();
List<SyntaxNode> Nodes(MemberDeclarationSyntax node) => (node is BaseTypeDeclarationSyntax ? node.DescendantNodes(child => Header(child, node)).Where(child => child is not MemberDeclarationSyntax) : node.DescendantNodes()).ToList();
bool Defined(SyntaxTree tree, string name)
{
    var symbols = new HashSet<string>(tree.Options.PreprocessorSymbolNames);
    foreach (var directive in tree.GetRoot().DescendantNodes(descendIntoTrivia: true).OfType<DirectiveTriviaSyntax>().Where(d => d.IsActive))
    {
        if (directive is DefineDirectiveTriviaSyntax define) symbols.Add(define.Name.ValueText);
        else if (directive is UndefDirectiveTriviaSyntax undefine) symbols.Remove(undefine.Name.ValueText);
    }
    return symbols.Contains(name);
}
Dictionary<string, (MemberDeclarationSyntax Node, ISymbol? Symbol)> Members(SyntaxTree tree, SemanticModel model)
{
    var members = new Dictionary<string, (MemberDeclarationSyntax, ISymbol?)>();
    var seen = new Dictionary<string, int>();
    foreach (var node in tree.GetRoot().DescendantNodes().OfType<MemberDeclarationSyntax>())
    {
        if (node is BaseNamespaceDeclarationSyntax) continue;
        var symbol = node is BaseFieldDeclarationSyntax field ? field.Declaration.Variables.Select(v => model.GetDeclaredSymbol(v)).FirstOrDefault() : model.GetDeclaredSymbol(node);
        var id = symbol?.GetDocumentationCommentId() ?? node.Kind().ToString();
        var count = seen.GetValueOrDefault(id);
        seen[id] = count + 1;
        members[$"{id}#{count}"] = (node, symbol);
    }
    return members;
}
string Text(IEnumerable<SyntaxToken> tokens)
{
    var texts = tokens.Select(t => t.Text).ToList();
    return texts.Count == 0 ? "nothing" : texts.Count > 16 ? string.Join(" ", texts.Take(16)) + " …" : string.Join(" ", texts);
}
void Differs(List<SyntaxToken> pal, List<SyntaxToken> built, string name)
{
    var prefix = 0;
    while (prefix < pal.Count && prefix < built.Count && pal[prefix].Text == built[prefix].Text) prefix++;
    var suffix = 0;
    while (suffix < pal.Count - prefix && suffix < built.Count - prefix && pal[pal.Count - 1 - suffix].Text == built[built.Count - 1 - suffix].Text) suffix++;
    while (prefix > 0 && pal[prefix - 1].Text is not (";" or "{" or "}")) prefix--;
    int End(List<SyntaxToken> list)
    {
        var last = list.Count - suffix;
        while (last < list.Count && last > prefix && list[last - 1].Text is not (";" or "}")) last++;
        return last;
    }
    var palPart = pal.Skip(prefix).Take(End(pal) - prefix).ToList();
    var builtPart = built.Skip(prefix).Take(End(built) - prefix).ToList();
    var at = palPart.Count > 0 ? palPart[0] : prefix > 0 ? pal[prefix - 1] : pal.FirstOrDefault();
    Print("drift", at.GetLocation(), name, $"palcs reads \`{Text(palPart)}\` where {buildName} compiles \`{Text(builtPart)}\`");
}
void Bound(MemberDeclarationSyntax pal, SemanticModel palModel, MemberDeclarationSyntax built, SemanticModel buildModel, string name)
{
    var palNodes = Nodes(pal);
    var builtNodes = Nodes(built);
    for (var index = 0; index < palNodes.Count && index < builtNodes.Count; index++)
    {
        var (p, b) = (palNodes[index], builtNodes[index]);
        if (p.RawKind != b.RawKind) { Print("drift", p.GetLocation(), name, $"\`{p}\` parses as a {p.Kind()} in palcs's compilation and as a {b.Kind()} in {buildName}"); return; }
        var (ps, bs) = (palModel.GetSymbolInfo(p).Symbol, buildModel.GetSymbolInfo(b).Symbol);
        if (Id(ps) != Id(bs)) { Print("drift", p.GetLocation(), name, $"\`{p}\` is {Shown(ps)} in palcs's compilation and {Shown(bs)} in {buildName}"); return; }
        if (p is ExpressionSyntax)
        {
            var (pt, bt) = (palModel.GetTypeInfo(p), buildModel.GetTypeInfo(b));
            if (Id(pt.Type) != Id(bt.Type) || Id(pt.ConvertedType) != Id(bt.ConvertedType)) { Print("drift", p.GetLocation(), name, $"\`{p}\` is a {Shown(pt.ConvertedType)} in palcs's compilation and a {Shown(bt.ConvertedType)} in {buildName}"); return; }
        }
        if (p is InvocationExpressionSyntax && ps is IMethodSymbol method)
        {
            // A call is ghost in palcs's reading when its target is PalLang's, a [Spec], a [Lemma], or erased there by
            // [Conditional]; the Release build must erase it too, by [Conditional] on a symbol it leaves undefined (a
            // target it doesn't have counts as erased), and must not erase a call palcs reads as running.
            var target = (method.ReducedFrom ?? method).OriginalDefinition;
            var conditions = Conditions(target);
            var ghost = target.ContainingNamespace?.ToDisplayString() == "PalLang" || Ghost(target) || (conditions.Count > 0 && !conditions.Any(c => Defined(p.SyntaxTree, c)));
            var released = Conditions(bs);
            var erased = bs is null || (released.Count > 0 && !released.Any(c => Defined(b.SyntaxTree, c)));
            var shown = target.ContainingNamespace?.ToDisplayString() == "PalLang" ? "PalLang's" : Why(target);
            if (ghost && !erased) Print("drift", p.GetLocation(), name, $"the call to {target.ToDisplayString()}, {shown}, runs in {buildName} and not in palcs's compilation");
            else if (!ghost && erased) Print("drift", p.GetLocation(), name, $"the call to {target.ToDisplayString()}, {shown}, runs in palcs's compilation and not in {buildName}");
        }
    }
}
foreach (var (palTree, buildTree) in pairs)
{
    var palModel = compilation.GetSemanticModel(palTree);
    var palMembers = Members(palTree, palModel);
    var buildModel = buildTree is null ? null : build.GetSemanticModel(buildTree);
    var buildMembers = buildTree is null ? [] : Members(buildTree, buildModel!);
    foreach (var (key, (node, symbol)) in buildMembers)
    {
        // A [Lemma], however its attribute is written, runs in the build unless it has a [Conditional] and every one names
        // a symbol the build leaves undefined, in the project and in its own file: C# keeps a call when any is defined.
        var lemmaConditions = Conditions(symbol);
        if (HasPalAttribute(symbol, "LemmaAttribute") && (lemmaConditions.Count == 0 || lemmaConditions.Any(c => releaseSymbols.Contains(c) || Defined(buildTree!, c)))) Print("drift", node.GetLocation(), Named(node, symbol), $"it is a [Lemma] that {buildName} keeps: it has no [Conditional], or one names a symbol that build defines, so calls to it run there");
        if (!palMembers.TryGetValue(key, out var pal)) { Print("drift", node.GetLocation(), Named(node, symbol), $"{buildName} compiles it, and palcs's compilation has no such member"); continue; }
        // A member ghost in one and not the other runs where the proof took it for ghost, or the reverse.
        var (palGhost, builtGhost) = (GhostMember(pal.Symbol, buildTree), GhostMember(symbol, buildTree));
        if (palGhost != builtGhost) { Print("drift", node.GetLocation(), Named(pal.Node, pal.Symbol), $"it is {Why(pal.Symbol)} in palcs's compilation and {(builtGhost ? Why(symbol) : "ordinary code")} in {buildName}"); continue; }
        if (palGhost) continue;
        var (palTokens, builtTokens) = (Tokens(pal.Node), Tokens(node));
        if (!palTokens.Select(t => t.Text).SequenceEqual(builtTokens.Select(t => t.Text))) Differs(palTokens, builtTokens, Named(pal.Node, pal.Symbol));
        else Bound(pal.Node, palModel, node, buildModel!, Named(pal.Node, pal.Symbol));
    }
    // A local function or a lambda is no member, so the loop above never reads a [Lemma] on one: the build keeps such a
    // lemma's calls unless the [Conditional] rule above holds for it too, which the gate doesn't check there.
    if (buildTree is not null)
        foreach (var function in buildTree.GetRoot().DescendantNodes().Where(n => n is LocalFunctionStatementSyntax or AnonymousFunctionExpressionSyntax))
        {
            var bound = function is LocalFunctionStatementSyntax local ? buildModel!.GetDeclaredSymbol(local) : buildModel!.GetSymbolInfo(function).Symbol;
            if (HasPalAttribute(bound, "LemmaAttribute")) Print("drift", function.GetLocation(), bound?.ToDisplayString() ?? function.Kind().ToString(), "it is a [Lemma] on a local function or a lambda, which the gate reads only on a member; make it a member with [Conditional(\\"PAL\\")]");
        }
    foreach (var (key, (node, symbol)) in palMembers)
    {
        // A ghost member may be absent from the build: what would run it there names nothing, or names another member,
        // which the bindings compared above find.
        if (buildMembers.ContainsKey(key) || node is BaseTypeDeclarationSyntax || GhostMember(symbol, buildTree) || HasPalAttribute(symbol, trustMarkers)) continue;
        Print("drift", node.GetLocation(), Named(node, symbol), buildTree is null ? $"palcs's compilation has it, and {buildName} doesn't compile its file" : $"palcs's compilation has it, and {buildName} has no such member");
    }
}
`;

const escapeXml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;");

type Ran = { code: number | null; stdout: string; stderr: string };
const runIn = (argv: readonly string[], cwd: string, env: Record<string, string> = {}): Promise<Ran> => new Promise(done => {
  const childEnvironment = { ...process.env, ...env };
  const file = commandProgram(argv[0]!, cwd, childEnvironment);
  if (file === undefined) return done({ code: null, stdout: "", stderr: notOnPath(argv[0]!) });
  const child = spawnProgram(file, argv.slice(1), { cwd, env: childEnvironment, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  child.on("error", error => done({ code: null, stdout, stderr: `${stderr}${error.message}` }));
  child.on("close", code => done({ code, stdout, stderr }));
});

/**
 * What the markers program prints: an attribute, an error or an unbound attribute palcs's compilation has, a drift from
 * the build, with what it says, or a member pal-csharp must verify, at the token palcs's provenance records for it (its
 * 0-based character), a setter apart from a getter by its role, with why pal-csharp's rules exempt it when they do; or
 * executable code in a shape the account doesn't classify.
 */
export type Marker = { kind: "attribute" | "error" | "unbound" | "drift" | "member" | "unclassified"; file: string; line: number; name: string; message?: string | null; character?: number; role?: string; function?: string | null };

/**
 * What the build that ships compiles, as MSBuild evaluates the project's Release configuration: what to call it, its
 * preprocessor symbols (the SDK's implicit ones included), language version, whether it checks overflow, the C# files it
 * compiles, and its global usings as C#.
 */
export type ReleaseBuild = { project: string; name: string; defines: string; langVersion: string; checksOverflow: boolean; files: string[]; usings: string; sdk: string };

/** The project that compiles `file`: the one .csproj in the nearest folder above it that has one, up to `root`; or why there is none. */
async function projectOf(file: string, root: string): Promise<string> {
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    const projects = (await readdir(dir).catch(() => [] as string[])).filter(name => name.endsWith(".csproj"));
    if (projects.length === 1) return join(dir, projects[0]!);
    if (projects.length > 1) throw new Error(`${printedPath(dir)} holds ${projects.length} projects, so which one compiles ${printedPath(file)} can't be told`);
    if (dir === root || dirname(dir) === dir) throw new Error(`no project above ${printedPath(file)} compiles it`);
  }
}

/**
 * The Release build of `project`, else of the project above the first of `files`, as `dotnet msbuild` evaluates it
 * (running the SDK's AddImplicitDefineConstants target for its implicit symbols), with the SDK the project's own
 * global.json selects, the one its real build uses; or why it can't be read. A build that compiles no file can't be read.
 */
export async function releaseBuild(files: readonly string[], root: string, project?: string): Promise<ReleaseBuild | string> {
  let csproj: string;
  let dotnet: string;
  try {
    csproj = project === undefined ? await projectOf(resolve(root, files[0]!), resolve(root)) : resolve(root, project);
    dotnet = dotnetProgram();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  const sdk = await projectSdk(dotnet, dirname(csproj));
  const evaluated = await runIn([dotnet, "msbuild", csproj, "-t:AddImplicitDefineConstants", "-getProperty:DefineConstants", "-getProperty:CheckForOverflowUnderflow", "-getProperty:LangVersion", "-getItem:Compile", "-getItem:Using", "-p:Configuration=Release", "-nologo"], dirname(csproj));
  if (evaluated.code !== 0) return `dotnet msbuild can't evaluate the Release build of ${csproj}: ${printedTail((evaluated.stdout + evaluated.stderr).trim().split("\n").slice(-3).join(" "))}`;
  try {
    const value = JSON.parse(evaluated.stdout) as { Properties?: Record<string, string>; Items?: Record<string, { Identity?: string; FullPath?: string; Alias?: string; Static?: string }[]> };
    const usings = (value.Items?.Using ?? []).map(item => `global using ${item.Static === "true" ? "static " : ""}${item.Alias ? `${item.Alias} = ` : ""}global::${item.Identity};`);
    const compiled = (value.Items?.Compile ?? []).map(item => item.FullPath ?? resolve(dirname(csproj), item.Identity ?? "")).filter(file => !file.split(sep).some(part => part === "obj" || part === "bin"));
    if (!compiled.length) return `dotnet msbuild evaluates the Release build of ${csproj} with no Compile item outside obj and bin (.NET SDK ${sdk})`;
    return {
      project: csproj,
      name: `the Release build of ${relative(resolve(root), csproj).split(sep).join("/")}`,
      defines: value.Properties?.DefineConstants ?? "",
      langVersion: value.Properties?.LangVersion ?? "",
      checksOverflow: (value.Properties?.CheckForOverflowUnderflow ?? "").toLowerCase() === "true",
      files: compiled,
      usings: usings.join("\n"),
      sdk,
    };
  } catch (error) {
    return `dotnet msbuild printed no Release build of ${csproj}: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/**
 * The PalLang attributes of `files` as the compiler binds them in palcs's own compilation, and with `build`, how each
 * member drifts from what that build compiles, by a program built against the pal-csharp checkout's compiler; or why
 * they can't be read. The program is built for each read in a folder of the read's own, which mkdtemp makes for this
 * user alone, and removed after, so no program a checkout, a repository or an earlier run left is ever run: what it
 * prints is the source of the account's obligations, and an empty answer would say a file holds nothing to verify. The
 * build reads none of the repository's .NET settings: its own global.json pins the .NET SDK pdd-kit pins, with no
 * roll-forward, and no Directory.Build, Directory.Packages, .editorconfig or .globalconfig file or MSBuild response file
 * above its folder is read. NuGet's configuration still applies, though the program has no package to restore. Its
 * .csproj names palcs's assemblies by absolute path, from `home` read in the folder pdd-kit runs in, since a relative
 * one would be read from the program's own folder.
 */
export async function boundMarkers(home: string, files: readonly string[], cwd: string, build?: ReleaseBuild): Promise<Marker[] | string> {
  const bin = palcsBin(resolve(home));
  const csproj = [
    "<Project Sdk=\"Microsoft.NET.Sdk\">",
    "  <PropertyGroup>",
    "    <TargetFramework>net10.0</TargetFramework>",
    "    <OutputType>Exe</OutputType>",
    "    <AssemblyName>TrustMarkers</AssemblyName>",
    "    <Nullable>enable</Nullable>",
    "    <ImplicitUsings>enable</ImplicitUsings>",
    "    <ImportDirectoryBuildProps>false</ImportDirectoryBuildProps>",
    "    <ImportDirectoryBuildTargets>false</ImportDirectoryBuildTargets>",
    "  </PropertyGroup>",
    "  <ItemGroup>",
    ...["Pal.Compiler", "Pal.Annotations", "Microsoft.CodeAnalysis", "Microsoft.CodeAnalysis.CSharp"].map(name => `    <Reference Include="${name}"><HintPath>${escapeXml(join(bin, `${name}.dll`))}</HintPath></Reference>`),
    "  </ItemGroup>",
    "</Project>",
    "",
  ].join("\n");
  const globalJson = sdkGlobalJson;
  const options = ["-c", "Release", "-nologo", "-noAutoResponse",
    ...["ImportDirectoryBuildProps", "ImportDirectoryBuildTargets", "ImportDirectoryPackagesProps", "DiscoverEditorConfigFiles", "DiscoverGlobalAnalyzerConfigFiles"].map(name => `-p:${name}=false`)];
  let dotnet: string;
  try {
    dotnet = await dotnetSdk();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  const project = await mkdtemp(join(tmpdir(), "pdd-kit-trust-markers-"));
  const program = join(project, "bin", "TrustMarkers.dll");
  let read: Ran;
  try {
    await writeFile(join(project, "TrustMarkers.csproj"), csproj);
    await writeFile(join(project, "Program.cs"), markersProgram);
    await writeFile(join(project, "global.json"), globalJson);
    const built = await runIn([dotnet, "build", join(project, "TrustMarkers.csproj"), "-o", join(project, "bin"), ...options], project, dotnetEnv(dotnet));
    if (built.code !== 0) return `the program that reads palcs's compilation doesn't build against ${bin}: ${printedTail((built.stdout + built.stderr).trim().split("\n").slice(-5).join(" "))}`;
    read = await runIn([dotnet, program, ...files], cwd, build === undefined ? dotnetEnv(dotnet) : {
      ...dotnetEnv(dotnet),
      PDD_KIT_BUILD_DEFINES: build.defines, PDD_KIT_BUILD_FILES: build.files.join("\n"), PDD_KIT_BUILD_LANGVERSION: build.langVersion, PDD_KIT_BUILD_USINGS: build.usings, PDD_KIT_BUILD_NAME: build.name,
    });
  } finally {
    await rm(project, { recursive: true, force: true });
  }
  if (read.code !== 0) return `the program that reads palcs's compilation exited ${read.code ?? "without starting"}: ${printedTail(read.stderr.trim().split("\n").slice(-3).join(" "))}`;
  const markers: Marker[] = [];
  for (const line of read.stdout.split("\n").filter(Boolean)) {
    try {
      const value = JSON.parse(line) as Marker;
      markers.push({ ...value, file: resolve(cwd, value.file) });
    } catch {
      return `the program that reads palcs's compilation printed a line that isn't JSON: ${printedTail(line.slice(0, 200))}`;
    }
  }
  return markers;
}

/** Each `Pal.InlinePulse` palcs's IR shows, by the file and line palcs gives it, once each. */
export function irInlinePulses(ir: string, cwd: string): { file: string; line: number }[] {
  const found = new Map<string, { file: string; line: number }>();
  for (const match of ir.matchAll(/IrInlinePulse \{ Loc = (.+?)\((\d+),(\d+)\)/g)) found.set(`${match[1]}\0${match[2]}\0${match[3]}`, { file: resolve(cwd, match[1]!), line: Number(match[2]) });
  return [...found.values()];
}

export type PalcsTrustOptions = {
  files: readonly string[];
  out: string;
  root: string;
  /** The pal-csharp checkout palcs ran from. */
  palcs: string;
  owned?: (path: string) => boolean;
  /** The project whose compiled files these are, as CI runs it; without one, the project above the first file. */
  project?: string;
  /** The markers, as `boundMarkers` reads them, and the build, as `releaseBuild` reads it; for a test. */
  markers?: Marker[];
  build?: ReleaseBuild | string;
};

/** The key a member is matched by: its file, the 0-based line and character palcs records, and whether it is a setter. */
const memberKey = (file: string, line: number, character: number, setter: boolean) => `${file}:${line}:${character}${setter ? ":set" : ""}`;

/**
 * The obligation source of a palcs run: each member the markers program reads that pal-csharp's rules don't exempt, an
 * obligation of kind `verified` keyed by its file, the 0-based line and character palcs's provenance records for it, and
 * whether it is a setter, from the file it is in; and each piece of executable code the markers program can't classify,
 * unread. An exempt member gets a line saying why. A file the markers were read for whole with nothing
 * to verify is declared to hold nothing to check; when the markers couldn't be read, no file is.
 */
export function palcsObligations(ledger: TrustLedger, members: readonly Marker[] | undefined, files: readonly string[], show: (path: string) => string, key: (path: string) => string): string[] {
  const lines: string[] = [];
  const asked = new Set<string>();
  for (const member of members ?? []) {
    const from = show(member.file);
    if (member.kind === "unclassified") {
      lines.push(ledger.unread(`UNREAD     ${from}:${member.line}  ${member.name}: ${member.message ?? "a member shape the trust account doesn't classify"}`));
      asked.add(key(member.file));
      continue;
    }
    if (member.message) {
      lines.push(`EXEMPT     ${from}:${member.line}  ${member.name}: ${member.message}`);
      continue;
    }
    asked.add(key(member.file));
    const unknown = ledger.obligation(from, "verified", memberKey(key(member.file), member.line - 1, member.character ?? -1, member.role === "set"), `${from}:${member.line} ${member.name}`);
    if (unknown !== undefined) lines.push(unknown);
  }
  if (members !== undefined) for (const file of files) if (!asked.has(key(file))) ledger.nothingToCheck(show(file));
  return lines;
}

/** The trust account of one palcs run, as lines ending with the verdict, and whether it holds. */
export async function palcsTrust(options: PalcsTrustOptions): Promise<{ text: string; ok: boolean }> {
  const root = resolve(options.root);
  const out = resolve(root, options.out);
  const show = (path: string) => shownPath(root, path);
  /** One key for every spelling of a file the tools and the build report (a link, a Windows 8.3 short name): its repository path. */
  const key = (path: string) => repositoryPath(root, path) ?? resolve(path);
  const lines: string[] = [];
  const ledger = new TrustLedger();
  const fail = (line: string) => { lines.push(ledger.refusal(line)); };
  const files = options.files.map(file => resolve(root, file));
  for (const file of files) ledger.source(show(file));

  const diagnostics = await readFile(join(out, "diagnostics.json"), "utf8").catch(() => undefined);
  if (diagnostics === undefined) lines.push(ledger.incomplete(`PALCS      ${show(out)}/diagnostics.json is missing`));
  else {
    let entries: { severity?: string; code?: string; message?: string; file?: string; range?: { start?: { line?: number } } }[] = [];
    try {
      entries = JSON.parse(diagnostics);
      if (!Array.isArray(entries)) throw new Error("not a list");
    } catch (error) {
      lines.push(ledger.incomplete(`PALCS      diagnostics.json isn't a list of diagnostics: ${printedText(error instanceof Error ? error.message : String(error))}`));
    }
    for (const entry of entries) {
      const at = `${show(resolve(root, entry.file ?? ""))}:${(entry.range?.start?.line ?? -1) + 1}`;
      if (entry.code === "PALCS0900" || entry.code === "PALCS0902") fail(`ASSUMPTION ${entry.code} ${at}  ${printedText(entry.message ?? "")}  (an [Admit] or a Pal.Assume is never trusted, whatever comment it has: prove it instead)`);
      else if (entry.severity === "error") fail(`PALCS      ${printedText(entry.code ?? "?")} ${at}  ${printedText(entry.message ?? "")}`);
    }
  }

  // The modules F* verified with no error and no escape, by module name: the evidence a member was verified comes only from these.
  const verified = new Set<string>();
  const modules = (await readdir(out).catch(() => [] as string[])).filter(name => name.endsWith(".fst") || name.endsWith(".fsti")).sort();
  for (const name of modules) {
    const messages = await readFile(join(out, `${name}.messages`), "utf8").catch(() => undefined);
    let clean = messages !== undefined;
    if (messages === undefined) lines.push(ledger.incomplete(`F*         ${printedPath(name)}: F* wasn't run on it, or its messages weren't kept in ${printedPath(`${name}.messages`)}`));
    else {
      const before = lines.length;
      const read = ledger.records(readFStarOutput(messages), printedPath(`${name}.messages`), lines);
      if (lines.length > before) clean = false;
      const issues = read.flatMap(record => record.kind === "issue" ? [record.issue] : []);
      const errorsReported = Math.max(0, ...read.flatMap(record => record.kind === "errors" ? [record.count] : []));
      // F*'s own count of the errors it reported is evidence of an error even when none of them is in the file.
      if (errorsReported > 0 && !issues.some(issue => issue.level === "Error")) { clean = false; fail(`F*         ${printedPath(name)}: F* says it reported ${errorsReported} error(s), and none of them is in its messages`); }
      for (const issue of issues) {
        const at = `${printedPath(basename(issue.file ?? name))}:${issue.line}`;
        if (issue.level === "Error") { clean = false; fail(`F*         ERROR ${issue.number ?? -1} ${at}: ${printedText(issue.text.slice(0, 300))}`); }
        else if (issue.number === escapeReport || issue.number === tacticAdmit) { clean = false; fail(`ESCAPE     F* reports ${issue.number}, ${at}: ${printedText(issue.text.slice(0, 300))}`); }
      }
      if (clean) for (const record of read) if (record.kind === "verified" && !record.iface && `${record.module}.fst` === name) verified.add(record.module);
    }
    const escapes = scanFStarSource(await readFile(join(out, name), "utf8"));
    if (escapes.length) verified.delete(name.replace(/\.fsti?$/, ""));
    for (const marker of escapes) fail(`ESCAPE     generated ${printedPath(name)}:${marker.line}: ${marker.marker}: ${printedText(marker.text)}  (an assume or admit is never trusted, whatever comment it has: prove it instead)`);
  }
  // What palcs records of the C# each construct came from, read whole; matched to the members below.
  const ranges = await readFile(join(out, "source_range_info.json"), "utf8").catch(() => undefined);
  if (ranges === undefined) lines.push(ledger.incomplete(`PALCS      ${show(out)}/source_range_info.json is missing: palcs's record of the C# each construct came from wasn't kept`));
  const constructs = ranges === undefined ? [] : ledger.records(readSourceRanges(ranges), "source_range_info.json", lines);

  const sources = new Map<string, SourceText>();
  for (const path of files) {
    const text = await readFile(path, "utf8").catch(() => undefined);
    if (text === undefined) lines.push(ledger.incomplete(`PROBLEM    ${show(path)} can't be read`));
    else sources.set(key(path), readSourceText(path, text, "csharp"));
  }
  const sites: Site[] = [];
  const place = (label: string, file: string, line: number): Site => {
    const source = sources.get(key(file));
    return source === undefined ? { label: `${label}, which the tools place outside the files given (${show(file)}:${line})`, anchors: [] } : { label, source, anchors: [line] };
  };
  // What the build that ships compiles, which palcs's compilation must match member for member.
  const build = options.build ?? await releaseBuild(files, root, options.project);
  if (typeof build === "string") fail(`DRIFT      ${build}, so what palcs proved can't be compared with what the build compiles`);
  else {
    lines.push(`compared   ${files.map(show).join(" ")}  as palcs reads them and as ${build.name} compiles them, with .NET SDK ${build.sdk} as the project's own global.json selects`);
    // As written, as the compiler helper matches the Release build's trees to palcs's: a file the build reaches by another
    // spelling (through a link) is refused, never taken for the file palcs read, which the helper doesn't compare it with.
    if (options.project !== undefined) for (const file of build.files.filter(entry => !files.includes(entry))) fail(`DRIFT      ${printedPath(pathFrom(root, file))}  ${build.name} compiles it, and palcs translated it with none of the project's other files`);
  }
  const markers = options.markers ?? await boundMarkers(options.palcs, files, root, typeof build === "string" ? undefined : build);
  if (typeof markers === "string") lines.push(ledger.incomplete(`PROBLEM    ${markers}`));
  else {
    for (const marker of markers) {
      if (marker.kind === "member" || marker.kind === "unclassified") continue;
      if (marker.kind === "error") fail(`C#         ${show(marker.file)}:${marker.line}  the compiler can't compile it as palcs does: ${marker.name}`);
      else if (marker.kind === "unbound") fail(`C#         ${show(marker.file)}:${marker.line}  the compiler binds the attribute [${marker.name}] to nothing, so what it is can't be read`);
      else if (marker.kind === "drift") fail(`DRIFT      ${show(marker.file)}:${marker.line}  ${marker.name ? `${marker.name}: ` : ""}${marker.message ?? ""}`);
      else {
        const name = marker.name.replace(/Attribute$/, "");
        if (trustedAttributes.includes(name)) sites.push(place(`[${name}], which pal-csharp takes on trust`, marker.file, marker.line));
        if (name === "Wrapping" && typeof build !== "string" && build.checksOverflow) fail(`OVERFLOW   ${show(marker.file)}:${marker.line}  [Wrapping] has palcs take this arithmetic as two's complement, but ${build.name} checks overflow (CheckForOverflowUnderflow), where it throws`);
      }
    }
  }
  const members = typeof markers === "string" ? undefined : markers.filter(marker => marker.kind === "member" || marker.kind === "unclassified");
  lines.push(...palcsObligations(ledger, members, files, show, key));
  // Each function palcs emitted for a member, from a module F* verified cleanly: the member's evidence, at its C# start.
  // A setter's function is the one palcs names for the setter (Naming.Of, R2.1); every other function at a member's
  // start, a getter's, a method's, a view's variant of it (R32.13), is the member's own.
  const setters = new Set((members ?? []).filter(member => member.role === "set" && member.function).map(member => `${memberKey(key(member.file), member.line - 1, member.character ?? -1, false)}\0${member.function}`));
  for (const construct of constructs) {
    if (!construct.construct.startsWith("func_") || construct.module !== `Func_${construct.construct.slice(5)}` || !verified.has(construct.module)) continue;
    const at = memberKey(key(resolve(root, construct.file)), construct.line, construct.character, false);
    ledger.evidence("verified", memberKey(key(resolve(root, construct.file)), construct.line, construct.character, setters.has(`${at}\0${construct.construct.slice(5)}`)), construct.module);
  }
  const ir = await readFile(join(out, palcsIrFile), "utf8").catch(() => undefined);
  if (ir === undefined) lines.push(ledger.incomplete(`PALCS      ${show(out)}/${palcsIrFile} is missing: the IR \`palcs --print-ir\` prints, which shows each Pal.InlinePulse, wasn't kept`));
  else for (const inline of irInlinePulses(ir, root)) sites.push(place("Pal.InlinePulse, raw Pulse pal-csharp takes as written", inline.file, inline.line));

  const trust = matchTrusted(sites, [...sources.values()], options.owned ?? (() => true), root);
  for (const line of trust.lines) lines.push(/^(?:MISSING|STRAY) /.test(line) ? ledger.refusal(line) : line);
  const verdict = ledger.verdict();
  lines.push(...verdict.lines);
  return { text: lines.join("\n"), ok: verdict.justified };
}

/**
 * The C# files the project `csproj` compiles with PAL defined, as MSBuild itself evaluates its Compile items, when the
 * project references pal-csharp's annotations (a Reference, ProjectReference or PackageReference naming
 * Pal.Annotations); none when it doesn't. CI translates each such project's files with palcs, as one compilation.
 */
export async function csharpProjectFiles(csproj: string, cwd: string): Promise<string[] | string> {
  let dotnet: string;
  try {
    dotnet = dotnetProgram();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  const project = resolve(cwd, csproj);
  // From the project's own folder, as releaseBuild evaluates it: the SDK its own global.json selects.
  const evaluated = await runIn([dotnet, "msbuild", project, "-getItem:Compile", "-getItem:Reference", "-getItem:ProjectReference", "-getItem:PackageReference", "-p:DefineConstants=PAL", "-nologo"], dirname(project));
  if (evaluated.code !== 0) return `dotnet msbuild can't evaluate ${csproj}: ${printedTail((evaluated.stdout + evaluated.stderr).trim().split("\n").slice(-3).join(" "))}`;
  try {
    const items = (JSON.parse(evaluated.stdout) as { Items?: Record<string, { Identity?: string; FullPath?: string; HintPath?: string }[]> }).Items ?? {};
    const references = [...items.Reference ?? [], ...items.ProjectReference ?? [], ...items.PackageReference ?? []];
    if (!references.some(item => /Pal\.Annotations/i.test(`${item.Identity ?? ""} ${item.HintPath ?? ""}`))) return [];
    const compiled = (items.Compile ?? []).map(item => item.FullPath ?? resolve(dirname(project), item.Identity ?? "")).filter(file => !file.split(sep).some(part => part === "obj" || part === "bin"));
    if (!compiled.length) return `dotnet msbuild evaluates ${csproj}, which references pal-csharp's annotations, with no Compile item outside obj and bin`;
    return compiled;
  } catch (error) {
    return `dotnet msbuild printed no items for ${csproj}: ${error instanceof Error ? error.message : String(error)}`;
  }
}
