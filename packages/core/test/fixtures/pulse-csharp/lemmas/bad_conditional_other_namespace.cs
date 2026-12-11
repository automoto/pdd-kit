namespace MyNs { public sealed class ConditionalAttribute : System.Attribute { public ConditionalAttribute(string s) {} } }
public static class K
{
    [Lemma, MyNs.Conditional("PAL")]
    public static void M() {}
}
