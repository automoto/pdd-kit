/* An ELF indirect function: nm letters it i whatever its binding, so its binding can't be read from the letter. */
static int impl(void) { return 7; }
static int (*resolver(void))(void) { return impl; }
int ifunc_fn(void) __attribute__((ifunc("resolver")));
int use_ifunc(void) { return ifunc_fn(); }
