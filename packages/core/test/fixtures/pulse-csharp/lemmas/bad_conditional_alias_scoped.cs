namespace A { using D = System.Diagnostics; }
namespace MyNs { public sealed class ConditionalAttribute : System.Attribute { public ConditionalAttribute(string s) {} } }
namespace B
{
    using D = MyNs;
    public static class K
    {
        [Lemma, D.Conditional("PAL")]
        public static void M() {}
    }
}
