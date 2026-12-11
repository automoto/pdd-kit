public sealed class NotConditionalAttribute : System.Attribute { public NotConditionalAttribute(string s) {} }
public static class K
{
    [Lemma, NotConditional("PAL")]
    public static void M() {}
}
