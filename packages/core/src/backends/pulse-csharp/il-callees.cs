#:property PublishAot=false
#:property Nullable=enable
// pulse-csharp's IL check, run as a .NET file-based app: `dotnet run il-callees.cs -- <assembly>`.
//
// It prints one line per method body in the assembly that still calls into the PalLang namespace, where pal-csharp's
// annotations live: "<Type>::<Method> -> <Namespace>.<Type>::<Callee>". With PAL undefined, every Pal.* intrinsic is
// [Conditional("PAL")] and every annotation an inert attribute, so a production build must print nothing. The bodies of
// [Spec] and [Lemma] methods are specification only, never run, and are left out, as pal-csharp's own erasure test
// (test/annotations) leaves out [Spec]. It reads the metadata itself, with System.Reflection.Metadata, so nothing in
// the assembly runs. It exits 2 when the file isn't an assembly with metadata.
using System.Reflection.Metadata;
using System.Reflection.Metadata.Ecma335;
using System.Reflection.PortableExecutable;

if (args.Length != 1)
{
    Console.Error.WriteLine("usage: dotnet run il-callees.cs -- <assembly>");
    return 2;
}
using var stream = File.OpenRead(args[0]);
using var pe = new PEReader(stream);
if (!pe.HasMetadata)
{
    Console.Error.WriteLine($"{args[0]} has no metadata");
    return 2;
}
var reader = pe.GetMetadataReader();
var found = 0;

string TypeNamespace(EntityHandle handle) => handle.Kind switch
{
    HandleKind.TypeReference => reader.GetString(reader.GetTypeReference((TypeReferenceHandle)handle).Namespace),
    HandleKind.TypeDefinition => reader.GetString(reader.GetTypeDefinition((TypeDefinitionHandle)handle).Namespace),
    HandleKind.TypeSpecification => SpecifiedNamespace((TypeSpecificationHandle)handle),
    _ => "",
};

string TypeName(EntityHandle handle) => handle.Kind switch
{
    HandleKind.TypeReference => reader.GetString(reader.GetTypeReference((TypeReferenceHandle)handle).Name),
    HandleKind.TypeDefinition => reader.GetString(reader.GetTypeDefinition((TypeDefinitionHandle)handle).Name),
    _ => "?",
};

// A generic instantiation such as Spec<int> is a blob: its first type after GENERICINST is the generic type itself.
string SpecifiedNamespace(TypeSpecificationHandle handle)
{
    var blob = reader.GetBlobReader(reader.GetTypeSpecification(handle).Signature);
    if (blob.ReadSignatureTypeCode() != SignatureTypeCode.GenericTypeInstance) return "";
    blob.ReadSignatureTypeCode();
    return TypeNamespace(blob.ReadTypeHandle());
}

(EntityHandle Parent, string Name) Callee(EntityHandle handle) => handle.Kind switch
{
    HandleKind.MemberReference => (reader.GetMemberReference((MemberReferenceHandle)handle).Parent, reader.GetString(reader.GetMemberReference((MemberReferenceHandle)handle).Name)),
    HandleKind.MethodDefinition => (reader.GetMethodDefinition((MethodDefinitionHandle)handle).GetDeclaringType(), reader.GetString(reader.GetMethodDefinition((MethodDefinitionHandle)handle).Name)),
    HandleKind.MethodSpecification => Callee(reader.GetMethodSpecification((MethodSpecificationHandle)handle).Method),
    _ => (default, ""),
};

string ParentNamespace(EntityHandle parent) => parent.Kind == HandleKind.MethodDefinition
    ? TypeNamespace(reader.GetMethodDefinition((MethodDefinitionHandle)parent).GetDeclaringType())
    : TypeNamespace(parent);

bool IsSpecification(MethodDefinition method)
{
    foreach (var handle in method.GetCustomAttributes())
    {
        var (parent, _) = Callee(reader.GetCustomAttribute(handle).Constructor);
        if (ParentNamespace(parent) == "PalLang" && TypeName(parent) is "SpecAttribute" or "LemmaAttribute") return true;
    }
    return false;
}

// The operand size of each opcode, from ECMA-335 Partition III; `switch` (0x45) is read on its own.
static int OperandSize(int code) => code switch
{
    0x0E or 0x0F or 0x10 or 0x11 or 0x12 or 0x13 or 0x1F or (>= 0x2B and <= 0x37) or 0xDE => 1,
    0x20 or 0x22 or 0x27 or 0x28 or 0x29 or (>= 0x38 and <= 0x44) or 0x6F or 0x70 or 0x71 or 0x72 or 0x73 or 0x74 or 0x75 or 0x79
        or 0x7B or 0x7C or 0x7D or 0x7E or 0x7F or 0x80 or 0x81 or 0x8C or 0x8D or 0x8F or 0xA3 or 0xA4 or 0xA5 or 0xC2 or 0xC6 or 0xD0 or 0xDD => 4,
    0x21 or 0x23 => 8,
    0xFE09 or 0xFE0A or 0xFE0B or 0xFE0C or 0xFE0D or 0xFE0E => 2,
    0xFE12 or 0xFE19 => 1,
    0xFE06 or 0xFE07 or 0xFE15 or 0xFE16 or 0xFE1C => 4,
    _ => 0,
};

foreach (var typeHandle in reader.TypeDefinitions)
{
    var type = reader.GetTypeDefinition(typeHandle);
    foreach (var methodHandle in type.GetMethods())
    {
        var method = reader.GetMethodDefinition(methodHandle);
        if (method.RelativeVirtualAddress == 0 || IsSpecification(method)) continue;
        var il = pe.GetMethodBody(method.RelativeVirtualAddress).GetILReader();
        while (il.RemainingBytes > 0)
        {
            int code = il.ReadByte();
            if (code == 0xFE) code = 0xFE00 | il.ReadByte();
            if (code == 0x45)
            {
                var targets = il.ReadInt32();
                il.Offset += 4 * targets;
                continue;
            }
            if (code is 0x28 or 0x6F or 0x73 or 0x27 or 0xFE06 or 0xFE07)
            {
                var (parent, name) = Callee(MetadataTokens.EntityHandle(il.ReadInt32()));
                if (ParentNamespace(parent) != "PalLang") continue;
                Console.WriteLine($"{reader.GetString(type.Name)}::{reader.GetString(method.Name)} -> PalLang.{TypeName(parent.Kind == HandleKind.MethodDefinition ? reader.GetMethodDefinition((MethodDefinitionHandle)parent).GetDeclaringType() : parent)}::{name}");
                found++;
                continue;
            }
            il.Offset += OperandSize(code);
        }
    }
}
return found == 0 ? 0 : 1;
