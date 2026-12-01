export interface Author {
  id?: string;
  name: string;
  bio: string;
  role: string;
  avatarUrl?: string;
  locationNote?: string;
  socialHandle?: string;
}

// Extend this as new writers join — keyed by the exact name used in articles
export const AUTHORS: Record<string, Author> = {
  "Callum MacInnes": {
    name: "Callum MacInnes",
    role: "Founder & Editor",
    bio: "Hull native and founder of HU NOW. Covering local culture, live music, the food scene, and the best pint in the East Riding.",
    locationNote: "Hull · Avenues & Old Town regular",
    socialHandle: "@hunow",
  },
  "Elena Hartley": {
    name: "Elena Hartley",
    role: "Contributor",
    bio: "",
  },
  "Jordan Mills": {
    name: "Jordan Mills",
    role: "Contributor",
    bio: "",
  },
  "Sam Whitfield": {
    name: "Sam Whitfield",
    role: "Contributor",
    bio: "",
  },
  "Priya Shah": {
    name: "Priya Shah",
    role: "Contributor",
    bio: "",
  },
  "HU NOW": {
    name: "HU NOW",
    role: "Editorial Team",
    bio: "Written by the HU NOW editorial team.",
    locationNote: "Kingston upon Hull",
  },
};

export function getAuthor(name: string): Author {
  return AUTHORS[name] ?? { name, role: "Contributor", bio: "" };
}

export function authorSlug(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

