export type Status = "draft" | "published" | "pending" | "expired" | "scheduled" | "archived";

export interface SeoMeta {
  title?: string;
  description?: string;
  ogImage?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
}

export interface HonestVerdict {
  theGood?: string;
  theCatch?: string;
  proTip?: string;
}

export interface AuthorProfile {
  id: string;
  name: string;
  slug: string;
  role: string;
  bio: string;
  avatarUrl?: string;
  locationNote?: string;
  socialHandle?: string;
}

export interface Article {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  tags: string[];
  featuredImage: string;
  featuredImageAlt?: string;
  author: string;
  status: Status;
  /** Set from the article list in admin: published, but never promoted on the homepage. */
  hideFromHome?: boolean;
  isFeatured: boolean;
  isSponsored: boolean;
  sponsorName?: string;
  readingMinutes: number;
  publishedAt: string;
  scheduledFor?: string;
  section?: string;
  subcategory?: string;
  series?: string;
  seriesOrder?: number;
  pollId?: string;
  seo?: SeoMeta;
  /** Credit line for photos that need one, with a link to the licence or source */
  imageCredit?: string;
  imageCreditUrl?: string;
  verifiedDate?: string;
  verifiedNote?: string;
  honestVerdict?: HonestVerdict;
  priceCheck?: string;
  editorialBadge?: string;
}

export interface EventItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  content?: string; // rich HTML body
  category: string;
  startDate: string; // ISO
  endDate?: string; // ISO — for multi-day events
  startTime: string;
  endTime?: string;
  locationName: string;
  address: string;
  price: string;
  isFree: boolean;
  ticketUrl?: string;
  featuredImage: string;
  gallery?: string[]; // additional image IDs/URLs
  status: Status;
  isFeatured: boolean;
  isSponsored: boolean;
  scheduledFor?: string;
  area?: string;
  tags?: string[];
  coordinates?: { lat: number; lng: number };
  /** A local team's match somewhere else: shown on fixture pages, not among events in Hull. */
  isAway?: boolean;
  /** Set by the venue importer, which keeps dates and times on these records in step with the venue. */
  importVersion?: number;
  recurrence?: { type: "weekly" | "biweekly" | "monthly" | "annual"; until?: string };
  seo?: SeoMeta;
  /** Set when an editor corrects a synced fixture; the sync then leaves it alone. */
  scheduleLocked?: boolean;
}

export interface Listing {
  id: string;
  /** Takes bookings for weddings, parties or meetings. */
  forHire?: boolean;
  /** The venue's own hire or events page. */
  hireUrl?: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  area: string;
  address: string;
  latitude?: number;
  longitude?: number;
  coordinates?: { lat: number; lng: number };
  priceRange?: string;
  status?: Status;
  isSponsored?: boolean;
  mapUrl?: string;
  openingHours: string;
  website?: string;
  /** Full Instagram profile link */
  instagram?: string;
  phone?: string;
  email?: string;
  featuredImage: string;
  imageCredit?: string;
  imageCreditUrl?: string;
  gallery?: string[];
  hours?: WeekHours;
  tags?: string[];
  isFeatured: boolean;
  isHiddenGem: boolean;
  isIndependent: boolean;
  isVerified?: boolean;
  ownerUserId?: string;
  activeOfferId?: string;
  relatedArticleIds?: string[];
  /** Optional on-site guide or menu page, e.g. /cafes/fioras-hull */
  guideUrl?: string;
  guideLabel?: string;
  seo?: SeoMeta;
}

export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type DayHours = { open: string; close: string } | null; // null = closed
export type WeekHours = Record<DayKey, DayHours>;

export interface Offer {
  id: string;
  title: string;
  listingId: string;
  listingSlug?: string;
  businessName: string;
  description: string;
  terms: string;
  code?: string;
  startDate: string;
  endDate: string;
  redemptionCount: number;
  usageLimit?: number; // 0 or undefined = unlimited, N = N times per user
  category: string;
  status: "pending" | "active" | "expired" | "rejected";
  isFeatured?: boolean;
  submittedByUserId?: string;
  adminNote?: string;
  seo?: SeoMeta;
}

export interface Submission {
  id: string;
  type: "event" | "listing" | "contact";
  title: string;
  contactName: string;
  contactEmail: string;
  data: Record<string, string>;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

export interface AdPlacement {
  id: string;
  advertiserName: string;
  placement: string;
  image: string;
  url: string;
  startDate: string;
  endDate: string;
  impressions: number;
  clicks: number;
  status: "active" | "paused" | "expired";
}

export interface Redirect {
  id: string;
  from: string;
  to: string;
  permanent: boolean;
  createdAt: string;
}

export interface MediaAsset {
  id: string;
  url: string;
  fileName: string;
  alt: string;
  credit?: string;
  focalPoint?: string;
  createdAt: string;
}

export type CollectionItemKind = "article" | "event" | "listing" | "offer";

export interface EditorialCollectionItem {
  kind: CollectionItemKind;
  id: string;
}

export interface EditorialCollection {
  id: string;
  title: string;
  slug: string;
  description: string;
  status: "draft" | "published";
  featuredImage?: string;
  items: EditorialCollectionItem[];
  updatedAt: string;
}
