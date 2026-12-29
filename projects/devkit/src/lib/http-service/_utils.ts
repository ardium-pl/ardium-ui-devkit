export function normalizePath(input: string | number | (string | number)[]): string {
  if (!Array.isArray(input)) {
    input = input.toString().trim();
    return input.replace(/\/\/+$/g, "/");
  }
  return input
    // 0 is a valid segment, e.g. an ID
    .filter((part) => part === 0 || Boolean(part))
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
