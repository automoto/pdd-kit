#include "pal.h"
// _requires(x < 1) is an example
int real(int x) _requires(x < 5) { return x > 2; }
