#include "pal.h"
int f(int x) _requires \
(x < 7) _ensures(return < 8) { return x < 9; }
int g(int x) _requ\
ires(x < 5) { return x > 2; }
