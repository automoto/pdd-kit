using System;
public sealed class D : IDisposable { public void Dispose() {} }
public class K
{
    static D Make(int café) => new D();
    public static void R(int café)
    {
        using
        (var d = Make(café)) {}
    }
}
