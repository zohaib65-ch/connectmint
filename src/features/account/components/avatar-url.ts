/** Only URLs a browser can load: relative paths and https. Mock uploads ("mock-upload:…") show initials instead. */
export const displayableAvatar = (url?: string) => (url && (url.startsWith("/") || url.startsWith("https:")) ? url : undefined);

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
