// A GNU unique global (u): a template's static data, which GCC binds as STB_GNU_UNIQUE.
template <typename T> struct Box { static int value; };
template <typename T> int Box<T>::value = 1;
int read_box(void) { return Box<int>::value; }
