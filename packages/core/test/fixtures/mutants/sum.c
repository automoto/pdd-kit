#include "pal.h"

// The sum of 1 to n.
int sum_to(int n)
  _requires(0 <= n && n < 100)
  _ensures(return == n * (n + 1) / 2)
{
  int i = 0;
  int s = 0;
  while (i < n)
    _invariant(i <= n && s == i * (i + 1) / 2)
    _decreases(n - i)
  {
    i = i + 1;
    s = s + i;
  }
  _assert(s == n * (n + 1) / 2);
  return s;
}
