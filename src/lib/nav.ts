export interface NavSub {
  slug: string;
  label: string;
  /** No content yet: the address still works, but nothing links to it. */
  hidden?: boolean;
}

export interface NavSection {
  slug: string;
  label: string;
  blurb: string;
  subs: NavSub[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    slug: "whats-on",
    label: "What's On",
    blurb: "Live events, gigs, shows and happenings across the city.",
    subs: [
      { slug: "events", label: "Events" },
      { slug: "this-weekend", label: "This weekend" },
      { slug: "venues", label: "Venues" },
      { slug: "hull-fair", label: "Hull Fair" },
      { slug: "hull-fireworks-2026", label: "Hull Fireworks 2026" },
      { slug: "arts", label: "Arts" },
      { slug: "music", label: "Music" },
      { slug: "sport", label: "Sport" },
      { slug: "hull-kr", label: "Hull KR Fixtures" },
      { slug: "hull-fc", label: "Hull FC Fixtures" },
      { slug: "hull-city", label: "Hull City Fixtures" },
      { slug: "hull-seahawks", label: "Hull Seahawks" },
      { slug: "hull-jets", label: "Hull Jets" },
    ],
  },
  {
    slug: "things-to-do",
    label: "Things to Do",
    blurb: "Days out, shopping trips and adventures around Hull.",
    subs: [
      { slug: "days-out", label: "Days Out", hidden: true },
      { slug: "humber-street-sesh", label: "Humber Street Sesh" },
      { slug: "freedom-festival", label: "Freedom Festival" },
      { slug: "christmas-lights-switch-on", label: "Christmas Lights" },
      { slug: "hull-pride", label: "Pride in Hull" },
      { slug: "shopping", label: "Shopping", hidden: true },
      { slug: "fun", label: "Fun", hidden: true },
      { slug: "outdoors", label: "Outdoors" },
    ],
  },
  {
    slug: "food-and-drink",
    label: "Food & Drink",
    blurb: "Where to eat, drink and graze in the city.",
    subs: [
      { slug: "restaurants", label: "Restaurants" },
      { slug: "takeaways", label: "Takeaways" },
      { slug: "bars", label: "Bars" },
      { slug: "pubs", label: "Pubs" },
      { slug: "lunch", label: "Lunch" },
      { slug: "everything-else", label: "Everything Else", hidden: true },
    ],
  },
  {
    slug: "community",
    label: "Community",
    blurb: "Local life, family, travel and the stories that shape Hull.",
    subs: [
      { slug: "everyday-life", label: "Everyday Life" },
      { slug: "travel", label: "Travel" },
      { slug: "family", label: "Family" },
      { slug: "history", label: "History" },
    ],
  },
  {
    slug: "more",
    label: "More",
    blurb: "Business, health, weddings and the rest.",
    subs: [
      { slug: "business", label: "Business", hidden: true },
      { slug: "health", label: "Health", hidden: true },
      { slug: "animals", label: "Animals", hidden: true },
      { slug: "weddings", label: "Weddings", hidden: true },
    ],
  },
];

/** Sections and pages with something in them, for menus. */
export const VISIBLE_NAV_SECTIONS = NAV_SECTIONS.map((section) => ({
  ...section,
  subs: section.subs.filter((sub) => !sub.hidden),
})).filter((section) => section.subs.length > 0);

export function findSection(slug: string) {
  return NAV_SECTIONS.find((s) => s.slug === slug);
}

export function findSub(sectionSlug: string, subSlug: string) {
  return findSection(sectionSlug)?.subs.find((s) => s.slug === subSlug);
}
