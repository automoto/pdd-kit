public static class Sum
{
    public static int Total(int[] values)
    {
        int total = 0;
        for (int i = 0; i < values.Length; i++)
        {
            Pal.Invariant(0 <= i && i <= values.Length);
            total += values[i];
        }
        return total;
    }
}
