export function normalizePath(input: string | number | (string | number)[]): string {
  if (!Array.isArray(input)) {
    input = input.toString().trim();
    return input.replace(/\/\/+$/g, "/");
  }
  return input
    .filter(Boolean)
    .map((part, index) => {
      part = part.toString().trim();
      if (index === 0) {
        return part.replace(/\/+$/g, "");
      }
      return part.replace(/^\/+|\/+$/g, "");
    })
    .join("/")
    .replace(/\/\/+/g, "/");
}
