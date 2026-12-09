export function renderLogin(name: string) {
  return `hello ${name} (${helperValue()})`;
}

function helperValue() {
  return 42;
}
