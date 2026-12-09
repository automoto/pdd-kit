#include <stdint.h>

uint32_t add_saturating(uint32_t a, uint32_t b)
{
  uint32_t sum = a + b;
  return sum < a ? UINT32_MAX : sum;
}
