import type { Article, EventItem, Listing } from "@/types";

export function articlePath(article: { subcategory?: string; slug: string }): string {
  if (article.subcategory) return `/${article.subcategory}/${article.slug}`;
  return `/stories/${article.slug}`;
}

export interface Taxonomy {
  slug: string;
  label: string;
  eyebrow: string;
  description: string;
  /** A few short paragraphs (simple HTML) so hub pages say something of their own. */
  intro?: string;
  articleSections?: string[];
  articleSubcategories?: string[];
  articleCategories?: string[];
  eventCategories?: string[];
  /** Events whose title contains any of these are left off this page. */
  excludeEventTitles?: string[];
  /** Search title, when it should differ from "<label> in Hull & East Yorkshire". */
  seoTitle?: string;
  allEvents?: boolean;
  listingCategories?: string[];
  /** Only places with this flag set. */
  listingFlag?: "forHire";
  listingAreas?: string[];
}

export const TAXONOMIES: Taxonomy[] = [
  {
    slug: "events",
    label: "Events",
    eyebrow: "What's On",
    description: "Gigs, openings, markets, shows and things happening across Hull.",
    articleSubcategories: ["events"],
    eventCategories: [],
    allEvents: true,
  },
  {
    slug: "arts",
    label: "Arts",
    eyebrow: "What's On",
    description: "Gallery openings, exhibitions, creative events and cultural stories.",
    articleSubcategories: ["arts"],
    articleCategories: ["Culture"],
    eventCategories: ["Arts", "Theatre", "Exhibitions", "Talks & Lectures"],
    listingCategories: ["Attractions"],
  },
  {
    slug: "music",
    label: "Music",
    eyebrow: "What's On",
    description: "Live music, club nights, local artists and venues.",
    intro:
      '<p>Upcoming gigs, club nights and concerts in Hull and East Yorkshire, with dates taken from the venues. Each listing links to the venue for tickets, and you can save a gig or add it to your calendar.</p><p>For everything else on this month, see <a href="/whats-on">What’s On</a>, or <a href="/whats-on-this-weekend">this weekend</a> for the next few days.</p>',
    articleSubcategories: ["music"],
    eventCategories: ["Music"],
  },
  {
    slug: "sport",
    label: "Sport",
    eyebrow: "What's On",
    description: "Sport fixtures, local clubs and active things to do.",
    intro:
      '<p>Upcoming matches and local sport in Hull. Each club has its own fixture page with every home and away game: <a href="/hull-city-fixtures">Hull City</a>, <a href="/hull-fc-fixtures">Hull FC</a>, <a href="/hull-kr-fixtures">Hull KR</a>, <a href="/hull-seahawks-fixtures">Hull Seahawks</a> and <a href="/hull-jets-fixtures">Hull Jets</a>.</p><p>Kick-off and face-off times can change for TV and cup games, so check with the club before you travel.</p>',
    articleSubcategories: ["sport"],
    eventCategories: ["Sport"],
  },
  {
    slug: "eat",
    label: "Eat",
    eyebrow: "Food & Drink",
    description: "Restaurants, cafes, takeaways and food stories from across Hull.",
    articleSections: ["food-and-drink"],
    articleSubcategories: ["restaurants", "takeaways", "cafes", "lunch", "everything-else"],
    articleCategories: ["Eat & Drink", "Lunch", "Takeaways"],
    eventCategories: ["Food & Drink", "Food"],
    listingCategories: ["Restaurants", "Cafes", "Takeaways", "Eat"],
  },
  {
    slug: "cafes",
    label: "Cafés",
    eyebrow: "Food & Drink",
    description: "Coffee shops, matcha, café menus and places for a daytime break in Hull.",
    articleSubcategories: ["cafes"],
    listingCategories: ["Cafes"],
  },
  {
    slug: "drink",
    label: "Drink",
    eyebrow: "Food & Drink",
    description: "Bars, pubs, coffee shops and places to get a good drink.",
    articleSubcategories: ["bars", "pubs"],
    articleCategories: ["Pubs", "Bars"],
    listingCategories: ["Bars & Pubs", "Drink"],
    eventCategories: ["Nightlife"],
  },
  {
    slug: "restaurants",
    label: "Restaurants",
    eyebrow: "Food & Drink",
    description: "Sit-down spots, new openings and restaurant guides.",
    articleSubcategories: ["restaurants"],
    listingCategories: ["Restaurants", "Eat"],
  },
  {
    slug: "takeaways",
    label: "Takeaways",
    eyebrow: "Food & Drink",
    description: "Takeaway picks and quick food guides.",
    intro:
      '<p>Takeaways and quick food in Hull. Start with our guides to the <a href="/takeaways/best-takeaways-in-hull">best takeaways in Hull</a> and the <a href="/takeaways/best-fish-and-chips-in-hull">best fish and chips</a>.</p><p>Delivery areas and hours vary, so check with the shop or your delivery app before ordering.</p>',
    articleSubcategories: ["takeaways"],
    listingCategories: ["Takeaways"],
  },
  {
    slug: "bars",
    label: "Bars",
    eyebrow: "Food & Drink",
    description: "Cocktail bars, late-night spots and places for a round.",
    articleSubcategories: ["bars"],
    listingCategories: ["Bars & Pubs", "Drink"],
  },
  {
    slug: "pubs",
    label: "Pubs",
    eyebrow: "Food & Drink",
    description: "Local pubs, taprooms and old favourites.",
    intro:
      '<p>Pubs in Hull, from the Old Town’s historic inns to newer favourites. Read our guide to the <a href="/pubs/best-pubs-in-hull">best pubs in Hull</a>, or browse the place pages below, such as <a href="/places/ye-olde-white-harte">Ye Olde White Harte</a> and <a href="/places/ye-olde-black-boy">Ye Olde Black Boy</a>.</p><p>Each place page has the address, a map and what else is nearby, so you can plan a walk between them.</p>',
    articleSubcategories: ["pubs"],
    listingCategories: ["Bars & Pubs", "Drink"],
  },
  {
    slug: "lunch",
    label: "Lunch",
    eyebrow: "Food & Drink",
    description: "Lunch breaks, cafes and daytime food guides.",
    intro:
      '<p>Cafés and places for a daytime bite in Hull, from a quick sandwich in the city centre to a long brunch. Start with our guides to the <a href="/lunch/best-cafes-in-hull">best cafés in Hull</a> and the <a href="/lunch/best-brunches-hull-saturday">best Saturday brunches</a>.</p><p>Café opening hours change more than most, so check the place page or the café itself before a special trip.</p>',
    articleSubcategories: ["lunch"],
    articleCategories: ["Lunch"],
    listingCategories: ["Cafes"],
  },
  {
    slug: "things-to-do",
    label: "Things to Do",
    eyebrow: "City Guide",
    description: "Days out, activities, attractions and guides for exploring Hull.",
    articleSections: ["things-to-do"],
    listingCategories: ["Attractions", "Entertainment", "Things To Do", "Parks", "Leisure & Fitness", "Family Activities"],
  },
  {
    slug: "shopping",
    label: "Shopping",
    eyebrow: "Things to Do",
    description: "Independent shops, markets and retail guides.",
    intro:
      '<p>Where to shop in Hull, from the city centre malls to the independents. <a href="/places/st-stephens">St Stephen’s</a> and <a href="/places/princes-quay">Princes Quay</a> cover the big names, while the Old Town has <a href="/places/trinity-market">Trinity Market</a> and <a href="/places/hepworths-arcade">Hepworth’s Arcade</a>. <a href="/places/paragon-arcade">Paragon Arcade</a> is in the city centre.</p><p>Each place page has the address, opening hours where we have them, and what else is nearby.</p>',
    articleSubcategories: ["shopping"],
    articleCategories: ["Shopping"],
    listingCategories: ["Shopping", "Shops"],
  },
  {
    slug: "shops",
    label: "Shops",
    eyebrow: "Listings",
    description: "Independent shops and places to browse around Hull.",
    articleSubcategories: ["shopping"],
    listingCategories: ["Shopping", "Shops"],
  },
  {
    slug: "attractions",
    label: "Attractions",
    eyebrow: "Listings",
    description: "Museums, galleries, landmarks and visitor favourites.",
    listingCategories: ["Attractions", "Entertainment", "Things To Do", "Parks", "Leisure & Fitness", "Family Activities"],
  },
  {
    slug: "fun",
    label: "Fun",
    eyebrow: "Things to Do",
    description: "Playful things to do, social plans and weekend ideas.",
    articleSubcategories: ["fun"],
  },
  {
    slug: "outdoors",
    label: "Outdoors",
    eyebrow: "Things to Do",
    description: "Fresh-air plans, walks and outdoor days around Hull.",
    articleSubcategories: ["outdoors"],
  },
  {
    slug: "days-out",
    label: "Days Out",
    eyebrow: "Things to Do",
    description: "Longer plans, family days and mini-adventures.",
    articleSubcategories: ["days-out"],
  },
  {
    slug: "community",
    label: "Community",
    eyebrow: "Hull News",
    seoTitle: "Hull News, Council Decisions and Local Life",
    description:
      "Hull news that affects daily life: council decisions, regeneration, transport, parking and the practical things you need to know.",
    intro:
      '<p>This is HU NOW’s local news and “living here” section. We cover the decisions and changes that make a difference to people in Hull, written so you know what’s happening, when, and what it means for you.</p><p>Recent stories include the <a href="/stories/hull-east-bank-urban-village-planning-approved">East Bank homes plan</a>, the council’s <a href="/music/hull-council-play-one-we-know-grassroots-music">new support for grassroots music</a> and our guide to <a href="/travel/parking-hull-city-centre-car-parks-prices">parking in Hull city centre</a>. Markets and community events are listed below.</p>',
    articleSections: ["community"],
    eventCategories: ["Community", "Markets"],
    excludeEventTitles: ["Venue Tour"],
  },
  {
    slug: "everything-else",
    label: "Everything Else",
    eyebrow: "Food & Drink",
    description:
      "Cafes, coffee, bakeries and the food and drink stories that don't fit anywhere else.",
    articleSubcategories: ["everything-else"],
  },
  {
    slug: "everyday-life",
    label: "Everyday Life",
    eyebrow: "Community",
    description: "Local life in Hull: practical guides, weekend ideas and the everyday city.",
    articleSubcategories: ["everyday-life"],
  },
  {
    slug: "family",
    label: "Family",
    eyebrow: "Community",
    description: "Family-friendly events, places and guides.",
    articleSubcategories: ["family"],
    eventCategories: ["Family"],
    listingCategories: ["Parks", "Family Activities", "Leisure & Fitness"],
  },
  {
    slug: "history",
    label: "History",
    eyebrow: "Community",
    description: "Local history, heritage and stories from Hull's past.",
    articleSubcategories: ["history"],
  },
  {
    slug: "travel",
    label: "Travel",
    eyebrow: "Community",
    description: "Getting around, city links and travel stories.",
    intro:
      '<p>Getting to and around Hull, plus where to stay. Our <a href="/travel/best-hotels-in-hull">guide to hotels in Hull</a> compares places in the city centre, Old Town and marina, and our event guides cover buses and parking for the big dates.</p><p>Each hotel listed here has a place page with the address and a map.</p>',
    articleSubcategories: ["travel"],
    listingCategories: ["Hotels"],
  },
  {
    slug: "business",
    label: "Business",
    eyebrow: "More",
    description: "Independent business stories, openings and local trade.",
    articleSubcategories: ["business"],
    articleCategories: ["Independent Business"],
    listingCategories: ["Shops", "Eat", "Drink"],
  },
  {
    slug: "health",
    label: "Health",
    eyebrow: "More",
    description: "Wellbeing, health services and local lifestyle stories.",
    articleSubcategories: ["health"],
  },
  {
    slug: "weddings",
    label: "Weddings",
    eyebrow: "More",
    description: "Venues, suppliers and planning stories for Hull weddings.",
    articleSubcategories: ["weddings"],
  },
  {
    slug: "culture",
    label: "Culture",
    eyebrow: "Stories",
    description: "Culture stories, interviews and creative dispatches.",
    articleCategories: ["Culture"],
  },
  {
    slug: "interviews",
    label: "Interviews",
    eyebrow: "Stories",
    description: "Conversations with people shaping Hull.",
    articleCategories: ["Interviews"],
  },
  {
    slug: "guides",
    label: "Guides",
    eyebrow: "Stories",
    description: "Useful guides for getting more out of the city.",
    articleCategories: ["Guides"],
  },
  {
    slug: "hidden-gems",
    label: "Hidden Gems",
    eyebrow: "City Guide",
    description: "Under-the-radar places and stories worth discovering.",
    articleCategories: ["Hidden Gems"],
    listingCategories: ["Eat", "Drink", "Shops", "Things To Do", "Attractions"],
  },
  {
    slug: "independent-business",
    label: "Independent Business",
    eyebrow: "City Guide",
    description: "Local independents, founders and small business stories.",
    articleCategories: ["Independent Business"],
    listingCategories: ["Eat", "Drink", "Shops"],
  },
  {
    slug: "parks",
    label: "Parks",
    eyebrow: "Things to Do",
    seoTitle: "Parks in Hull: Green Spaces, Playgrounds and Nature Reserves",
    description: "Hull's parks, gardens and nature reserves, with addresses and what each one is good for.",
    articleSubcategories: ["outdoors"],
    listingCategories: ["Parks"],
  },
  {
    slug: "leisure-centres",
    label: "Leisure Centres & Pools",
    eyebrow: "Things to Do",
    seoTitle: "Hull Leisure Centres and Swimming Pools",
    description: "Swimming pools, gyms and leisure centres in Hull, with addresses and phone numbers.",
    listingCategories: ["Leisure & Fitness"],
  },
  {
    slug: "kids-activities",
    label: "Kids' Activities",
    eyebrow: "Family",
    seoTitle: "Soft Play, Trampoline Parks and Kids' Activities in Hull",
    description: "Soft play, trampolining, climbing and indoor activities for children in Hull.",
    listingCategories: ["Family Activities"],
  },
  {
    slug: "venues-for-hire",
    label: "Venues for Hire",
    eyebrow: "Places",
    seoTitle: "Venues for Hire in Hull: Weddings, Parties and Meetings",
    description: "Hull venues that take bookings for weddings, parties, conferences and meetings.",
    listingFlag: "forHire",
  },
];

export function findTaxonomy(slug: string) {
  return TAXONOMIES.find((taxonomy) => taxonomy.slug === slug);
}

export function taxonomyPath(slug: string) {
  return `/${slug}`;
}

export function sectionTaxonomySlug(sectionSlug: string) {
  if (sectionSlug === "food-and-drink") return "eat";
  return findTaxonomy(sectionSlug) ? sectionSlug : undefined;
}

// The canonical landing page for each top-level nav section
export function sectionHref(sectionSlug: string): string {
  if (sectionSlug === "whats-on") return "/whats-on";
  const taxonomy = sectionTaxonomySlug(sectionSlug);
  if (taxonomy) return `/${taxonomy}`;
  return `/c/${sectionSlug}`;
}

export function articleMatchesTaxonomy(article: Article, taxonomy: Taxonomy) {
  return (
    hasMatch(taxonomy.articleSections, article.section) ||
    hasMatch(taxonomy.articleSubcategories, article.subcategory) ||
    hasMatch(taxonomy.articleCategories, article.category)
  );
}

export function eventMatchesTaxonomy(event: EventItem, taxonomy: Taxonomy) {
  if (taxonomy.excludeEventTitles?.some((t) => event.title.toLowerCase().includes(t.toLowerCase()))) return false;
  if (taxonomy.allEvents) return true;
  return hasMatch(taxonomy.eventCategories, event.category);
}

export function listingMatchesTaxonomy(listing: Listing, taxonomy: Taxonomy) {
  if (taxonomy.slug === "hidden-gems") return listing.isHiddenGem;
  if (taxonomy.slug === "independent-business") return listing.isIndependent;
  if (taxonomy.listingFlag) return Boolean(listing[taxonomy.listingFlag]);
  return (
    hasMatch(taxonomy.listingCategories, listing.category) ||
    hasMatch(taxonomy.listingAreas, listing.area)
  );
}

function hasMatch(values: string[] | undefined, value: string | undefined) {
  if (!values || !value) return false;
  const normalised = value.toLowerCase();
  return values.some((item) => item.toLowerCase() === normalised);
}
