import { rm } from "node:fs/promises";

import { nodesOfKinds, structuralMatches } from "../../tools/ast-grep.ts";
import { pinnedSourceFiles } from "../source.ts";
import { palcsSource } from "./sources.ts";

/**
 * pal-csharp's annotations as its pinned source defines them, each by the name C# code writes it with: the attribute
 * that makes a method a spec function, which a contract may call; the attributes that take a string, whose strings are
 * the contracts and the other specifications pal-csharp reads, such as `Requires` or `Decreases`; and the namespace
 * that holds them.
 */
export interface PalcsAnnotations {
  spec: string;
  attributes: ReadonlySet<string>;
  namespace: string;
}

/** The files of pal-csharp's source its annotations are read from. */
const read = [
  "src/Pal.Compiler/Frontend/Declarations.cs",
  "src/Pal.Compiler/Frontend/WellKnown.cs",
  "src/Pal.Annotations/Attributes.cs",
];

/** pal-csharp's annotations, read from its source at the pinned commit. */
export async function palcsAnnotations(signal: AbortSignal): Promise<PalcsAnnotations> {
  const { folder, files: [declarations, wellKnown, attributes] } = await pinnedSourceFiles(palcsSource, read, signal);
  try {
    return await annotationsOf(declarations!, wellKnown!, attributes!, signal);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

/** The name C# code writes an attribute class with: `Requires` for `RequiresAttribute`. */
const written = (attributeClass: string) => attributeClass.replace(/Attribute$/, "");

/**
 * pal-csharp's annotations, read by ast_grep with the C# grammar from its Declarations.cs, WellKnown.cs and
 * Attributes.cs:
 * - the spec attribute is the one the translator's `KindOf` takes a method for a spec function by, the class
 *   `WellKnown` resolves that name to;
 * - the attributes that take a string are the attribute classes whose constructor takes one, such as
 *   `Requires(string predicate)` or `Decreases(string measure)`, and the namespace is the one Attributes.cs declares.
 * Any of them missing means the source changed shape, and the plan check can't read pal-csharp contracts: it throws.
 */
export async function annotationsOf(
  declarations: string,
  wellKnown: string,
  attributes: string,
  signal?: AbortSignal,
): Promise<PalcsAnnotations> {
  const kindOfSpec = "if (Has(method, known.$ATTR)) return CalleeKind.Spec;";
  const kindOf = await structuralMatches([kindOfSpec], [declarations], signal);
  const property = kindOf.matches[0]?.metaVariables?.ATTR;
  const known = await structuralMatches(["$PROPERTY = Type($NAME);"], [wellKnown], signal);
  const resolved = known.matches.find(match => match.metaVariables?.PROPERTY === property)?.metaVariables?.NAME;
  const spec = resolved && /^"(\w+)"$/.exec(resolved)?.[1];
  if (!spec) {
    throw new Error("pal-csharp's source no longer shows which attribute makes a method a spec function "
      + "(KindOf in src/Pal.Compiler/Frontend/Declarations.cs), so its spec functions can't be told");
  }
  const classes = await nodesOfKinds(["class_declaration"], ["name", "parameter_list"], [attributes], signal);
  const taking = new Set(classes.matches.flatMap(match => {
    const { name, parameter_list: parameters } = match.metaVariables ?? {};
    return name && /\bstring\s+\w+/.test(parameters ?? "") ? [written(name)] : [];
  }));
  const namespaces = ["file_scoped_namespace_declaration", "namespace_declaration"];
  const declared = await nodesOfKinds(namespaces, ["name"], [attributes], signal);
  const namespace = declared.matches[0]?.metaVariables?.name;
  if (!taking.size || !namespace) {
    throw new Error("pal-csharp's source declares no attribute that takes a string, or no namespace for them "
      + "(src/Pal.Annotations/Attributes.cs), so its contracts can't be read");
  }
  return { spec: written(spec), attributes: taking, namespace };
}
