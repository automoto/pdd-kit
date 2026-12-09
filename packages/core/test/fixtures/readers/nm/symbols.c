/* One symbol of each kind the link sees, for the nm readers' corpus: each name says what the link makes of it. */
int strong_fn(void) { return 1; }
static int local_fn(void) { return 2; }
__attribute__((weak)) int weak_fn(void) { return local_fn(); }
extern int undef_fn(void);
__attribute__((weak)) extern int weak_ref(void);
int use(void) { return undef_fn() + (weak_ref ? weak_ref() : 0); }
int data_strong = 3;
static int data_local = 4;
__attribute__((weak)) int data_weak = 5;
int bss_var;
const int ro_var = 6;
int *keep(void) { return &data_local; }
