method Max(a: int, b: int) returns (m: int)
  ensures m >= a && m >= b
{
  if a > b { m := a; } else { m := b; }
}

lemma Double(x: int)
  ensures x + x == 2 * x
{
}

function Twice(x: int): int { x + x }
