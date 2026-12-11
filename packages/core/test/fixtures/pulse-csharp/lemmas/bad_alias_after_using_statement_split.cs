using System;
public sealed class D : IDisposable { public void Dispose() {} }
namespace A {
  public class K {
    static D Make() => new D();
    public static void R() {
      using
      (var d = Make()) {}
    }
  }
}
namespace B {
  using L = PalLang.LemmaAttribute;
  public class M {
    [L]
    public static void Bad() {}
  }
}
