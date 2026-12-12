import { optional, str } from "@/lib/search-params";
import { getTaxonomy } from "@/lib/taxonomy-config.functions";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  cancelListingInvite,
  getListingOwnership,
  inviteListingOwner,
  removeListingOwner,
  type OwnerInfo,
} from "@/lib/listing-owners.functions";
import { Plus } from "lucide-react";
import {
  AdminField,
  AdminFormPanel,
  AdminHeader,
  AdminTable,
  adminBtn,
  adminBtnOutline,
  adminInput,
} from "@/components/admin/AdminLayout";
import { ImageUpload } from "@/components/admin/ImageUpload";
import { GalleryUpload } from "@/components/admin/GalleryUpload";
import { SeoFields } from "@/components/admin/SeoFields";
import { ValidationErrors } from "@/components/admin/ValidationErrors";
import { validateUniqueSlug, validateUrl } from "@/components/admin/validation-utils";
import { readSeo } from "@/components/admin/seo-utils";
import { WeekHoursPicker } from "@/components/admin/WeekHoursPicker";
import { setState, slugify, uid, useStore } from "@/lib/store";
import {
  upsertListingFn,
  deleteListingFn,
  searchGooglePlacesFn,
  getGooglePlaceDetailsFn,
} from "@/lib/content.functions";
import type { Listing, WeekHours } from "@/types";

export const Route = createFileRoute("/admin/listings")({
  validateSearch: (s: Record<string, unknown>) =>
    optional({ edit: str(s.edit), seo: s.seo === "1" || s.seo === 1 ? ("1" as const) : undefined }),
  // Category and area choices come from Admin > Categories, so there's one list to keep up to date
  loader: async () => ({ taxonomy: await getTaxonomy().catch(() => ({}) as Record<string, string[]>) }),
  component: AdminListings,
});

const LISTING_CATEGORIES = ["Restaurants", "Bars & Pubs", "Cafes", "Takeaways", "Shopping", "Entertainment", "Hotels", "Attractions", "Parks", "Leisure & Fitness", "Family Activities"];
const AREAS = [
  "City Centre",
  "Old Town",
  "Marina",
  "Waterfront",
  "Princes Avenue",
  "Newland",
  "Avenues",
];

function AdminListings() {
  const { taxonomy } = Route.useLoaderData();
  const listings = useStore((s) => s.listings);
  const offers = useStore((s) => s.offers);
  const [editing, setEditing] = useState<Listing | null>(null);
  const [relatedArticleIds, setRelatedArticleIds] = useState<string[]>([]);
  // A place keeps its current category even if it's no longer in the list, so saving never changes it by accident
  const categoryOptions = [
    ...new Set([...(taxonomy.listing_categories?.length ? taxonomy.listing_categories : LISTING_CATEGORIES), ...(editing?.category ? [editing.category] : [])]),
  ];
  const areaOptions = [...new Set([...(taxonomy.areas?.length ? taxonomy.areas : AREAS), ...AREAS])];
  const [ownership, setOwnership] = useState<OwnerInfo[]>([]);
  const refreshOwnership = useCallback(() => {
    getListingOwnership()
      .then(setOwnership)
      .catch(() => {});
  }, []);
  useEffect(() => refreshOwnership(), [refreshOwnership]);
  const [openSeo, setOpenSeo] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [googleFill, setGoogleFill] = useState<{
    name?: string;
    address?: string;
    phone?: string;
    website?: string;
    openingHours?: string;
    photo?: string;
  } | null>(null);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const verified = listings.filter((l) => l.isVerified).length;
  const independents = listings.filter((l) => l.isIndependent).length;
  const categories = Array.from(new Set(listings.map((l) => l.category))).sort();

  const filtered = listings.filter((l) => {
    const q = query.toLowerCase();
    return (
      (categoryFilter === "all" || l.category === categoryFilter) &&
      (!q ||
        l.name.toLowerCase().includes(q) ||
        l.area?.toLowerCase().includes(q) ||
        l.category.toLowerCase().includes(q))
    );
  });

  const openForm = (listing: Listing | null) => {
    setEditing(listing);
    setRelatedArticleIds(listing?.relatedArticleIds ?? []);
    setErrors([]);
    setOpenSeo(false);
    setShowForm(true);
  };
  // Links from "To fix" open the item straight away
  const { edit: editId, seo: seoShortcut } = Route.useSearch();
  const openedFromLink = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!editId) {
      openedFromLink.current = undefined;
      return;
    }
    const linkKey = `${editId}:${seoShortcut ?? ""}`;
    if (openedFromLink.current === linkKey) return;
    const item = listings.find((x) => x.id === editId);
    if (!item) return;
    openedFromLink.current = linkKey;
    openForm(item);
    setOpenSeo(seoShortcut === "1");
    window.scrollTo({ top: 0 });
  }, [editId, seoShortcut, listings]);


  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name"));
    const slug = String(fd.get("slug") || slugify(name));
    const website = String(fd.get("website") || "");
    const mapUrl = String(fd.get("mapUrl") || "");
    const latitudeRaw = String(fd.get("latitude") || "").trim();
    const longitudeRaw = String(fd.get("longitude") || "").trim();
    const latitude = latitudeRaw ? Number(latitudeRaw) : undefined;
    const longitude = longitudeRaw ? Number(longitudeRaw) : undefined;
    const nextErrors = [
      validateUniqueSlug(
        slug,
        listings.map((listing) => listing.slug),
        editing?.slug,
      ),
      validateUrl(website, "Website"),
      validateUrl(mapUrl, "Map link"),
      validateCoordinatePair(latitudeRaw, longitudeRaw),
      validateCoordinate(latitude, "Latitude", -90, 90),
      validateCoordinate(longitude, "Longitude", -180, 180),
    ].filter(Boolean) as string[];
    if (nextErrors.length > 0) {
      setErrors(nextErrors);
      return;
    }
    const gallery = String(fd.get("gallery") || "")
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean);
    const requestedActiveOfferId = String(fd.get("activeOfferId") || "") || undefined;
    const v: Listing = {
      id: editing?.id ?? uid(),
      name,
      slug,
      description: String(fd.get("description")),
      category: String(fd.get("category")),
      area: String(fd.get("area")),
      address: String(fd.get("address")),
      latitude,
      longitude,
      mapUrl: mapUrl || undefined,
      openingHours: String(fd.get("openingHours") || ""),
      hours: (() => {
        try {
          return JSON.parse(String(fd.get("hours") || "null")) as WeekHours;
        } catch {
          return undefined;
        }
      })(),
      website: website || undefined,
      guideUrl: String(fd.get("guideUrl") || "").trim() || undefined,
      guideLabel: String(fd.get("guideLabel") || "").trim() || undefined,
      instagram: (() => {
        const ig = String(fd.get("instagram") || "").trim().replace(/^@/, "");
        if (!ig) return undefined;
        return /^https?:\/\//.test(ig) ? ig : `https://www.instagram.com/${ig.replace(/\/$/, "")}/`;
      })(),
      phone: String(fd.get("phone") || "") || undefined,
      email: String(fd.get("email") || "") || undefined,
      featuredImage: String(fd.get("featuredImage") || "photo-1568901346375-23c9450c58cd"),
      imageCredit: String(fd.get("imageCredit") || "").trim() || undefined,
      imageCreditUrl: String(fd.get("imageCreditUrl") || "").trim() || undefined,
      gallery: gallery.length > 0 ? gallery : undefined,
      tags: String(fd.get("tags") || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      isFeatured: fd.get("isFeatured") === "on",
      isHiddenGem: fd.get("isHiddenGem") === "on",
      isIndependent: fd.get("isIndependent") === "on",
      isVerified: fd.get("isVerified") === "on",
      // Not on the form: carry them over so saving doesn't drop the owner
      ownerUserId: editing?.ownerUserId,
      status: editing?.status,
      priceRange: editing?.priceRange,
      isSponsored: editing?.isSponsored,
      coordinates: editing?.coordinates,
      activeOfferId: offers.some(
        (offer) =>
          offer.id === requestedActiveOfferId &&
          offer.listingId === (editing?.id ?? "") &&
          offer.status === "active",
      )
        ? requestedActiveOfferId
        : undefined,
      relatedArticleIds,
      seo: readSeo(fd),
    };
    setSaving(true);
    try {
      await upsertListingFn({ data: v });
      setState(
        (s) => ({
          ...s,
          listings: editing ? s.listings.map((x) => (x.id === v.id ? v : x)) : [v, ...s.listings],
        }),
        { persist: false },
      );
      setEditing(null);
      setErrors([]);
      setShowForm(false);
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Save failed. Please try again."]);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (offers.some((offer) => offer.listingId === id)) {
      alert("This listing has offers attached. Delete or reassign those offers first.");
      return;
    }
    if (!confirm("Delete this listing?")) return;
    await deleteListingFn({ data: { id } });
    setState((s) => ({ ...s, listings: s.listings.filter((l) => l.id !== id) }), {
      persist: false,
    });
  };

  return (
    <div>
      <AdminHeader
        title="Listings"
        subtitle={`${listings.length} places · ${verified} verified · ${independents} independent`}
        action={
          <button onClick={() => openForm(null)} className={adminBtn}>
            <Plus className="w-3 h-3" /> New Place
          </button>
        }
      />
      <div className="p-6 md:p-10">
        {showForm && (
          <AdminFormPanel title={editing ? "Edit Place" : "New Place"}>
            <ValidationErrors errors={errors} />
            <GooglePlacesLookup
              onFill={(details) => {
                setErrors([]);
                setGoogleFill(details);
              }}
            />
            <form
              onSubmit={onSubmit}
              className="space-y-6"
              key={`${editing?.id ?? "new"}:${googleFill ? JSON.stringify(googleFill) : ""}`}
            >
              <div className="grid lg:grid-cols-[1fr_340px] gap-6">
                <div className="space-y-4">
                  <AdminField label="Name">
                    <input
                      name="name"
                      defaultValue={googleFill?.name ?? editing?.name}
                      required
                      placeholder="Business or venue name"
                      className={adminInput}
                    />
                  </AdminField>
                  <AdminField label="Description">
                    <textarea
                      name="description"
                      defaultValue={editing?.description}
                      required
                      rows={5}
                      className={adminInput}
                      placeholder="Public listing description"
                    />
                  </AdminField>
                  <div className="grid md:grid-cols-2 gap-3">
                    <AdminField label="Address">
                      <input
                        name="address"
                        defaultValue={googleFill?.address ?? editing?.address}
                        required
                        placeholder="Street, Hull"
                        className={adminInput}
                      />
                    </AdminField>
                    <AdminField label="Opening hours (short description)">
                      <input
                        name="openingHours"
                        defaultValue={editing?.openingHours}
                        placeholder="e.g. Mon–Fri 9:00–17:00"
                        className={adminInput}
                      />
                    </AdminField>
                  </div>
                  <AdminField label="Opening hours by day">
                    <WeekHoursPicker name="hours" defaultValue={editing?.hours} />
                  </AdminField>
                  <div className="grid md:grid-cols-2 gap-3">
                    <AdminField label="Latitude" hint="Optional. Used for the embedded map.">
                      <input
                        name="latitude"
                        type="number"
                        step="0.000001"
                        min="-90"
                        max="90"
                        defaultValue={editing?.latitude ?? ""}
                        placeholder="53.7444"
                        className={adminInput}
                      />
                    </AdminField>
                    <AdminField label="Longitude" hint="Add both coordinates for a pinned map.">
                      <input
                        name="longitude"
                        type="number"
                        step="0.000001"
                        min="-180"
                        max="180"
                        defaultValue={editing?.longitude ?? ""}
                        placeholder="-0.3392"
                        className={adminInput}
                      />
                    </AdminField>
                  </div>
                  <AdminField
                    label="Map link"
                    hint="Optional Google or OpenStreetMap link used by the open-in-maps button."
                  >
                    <input
                      name="mapUrl"
                      type="url"
                      defaultValue={editing?.mapUrl}
                      placeholder="https://maps.google.com/..."
                      className={adminInput}
                    />
                  </AdminField>
                  <GalleryUpload
                    key={editing?.id ?? "new"}
                    name="gallery"
                    defaultValue={editing?.gallery}
                  />
                </div>

                <div className="space-y-4">
                  <AdminField label="Slug">
                    <input
                      name="slug"
                      defaultValue={editing?.slug}
                      placeholder="auto-generated-from-name"
                      className={adminInput}
                    />
                  </AdminField>
                  <AdminField label="Category">
                    <select
                      name="category"
                      defaultValue={editing?.category ?? categoryOptions[0]}
                      required
                      className={adminInput}
                    >
                      {categoryOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </AdminField>
                  <AdminField label="Area">
                    <input
                      name="area"
                      list="admin-listing-areas"
                      defaultValue={editing?.area}
                      required
                      placeholder="City Centre"
                      className={adminInput}
                    />
                    <datalist id="admin-listing-areas">
                      {areaOptions.map((area) => (
                        <option key={area} value={area} />
                      ))}
                    </datalist>
                  </AdminField>
                  <AdminField label="Website">
                    <input
                      name="website"
                      type="url"
                      defaultValue={googleFill?.website ?? editing?.website}
                      placeholder="https://..."
                      className={adminInput}
                    />
                  </AdminField>
                  <AdminField label="Guide or menu page (on-site path)">
                    <input
                      name="guideUrl"
                      defaultValue={editing?.guideUrl}
                      placeholder="/cafes/fioras-hull"
                      pattern="/.*"
                      className={adminInput}
                    />
                  </AdminField>
                  <AdminField label="Guide button text">
                    <input
                      name="guideLabel"
                      defaultValue={editing?.guideLabel}
                      placeholder="Menu, prices & opening times"
                      className={adminInput}
                    />
                  </AdminField>
                  <AdminField label="Instagram (link or @name)">
                    <input
                      name="instagram"
                      defaultValue={editing?.instagram}
                      placeholder="@yourplace"
                      className={adminInput}
                    />
                  </AdminField>
                  <AdminField label="Phone">
                    <input
                      name="phone"
                      defaultValue={googleFill?.phone ?? editing?.phone}
                      className={adminInput}
                    />
                  </AdminField>
                  <AdminField label="Email">
                    <input
                      name="email"
                      type="email"
                      defaultValue={editing?.email}
                      className={adminInput}
                    />
                  </AdminField>
                  <AdminField label="Active offer">
                    <select
                      name="activeOfferId"
                      defaultValue={editing?.activeOfferId ?? ""}
                      disabled={!editing}
                      className={adminInput}
                    >
                      <option value="">
                        {editing ? "No active offer" : "Create the place before linking offers"}
                      </option>
                      {offers
                        .filter((o) => o.status === "active" && o.listingId === editing?.id)
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.title}
                          </option>
                        ))}
                    </select>
                  </AdminField>
                  <ImageUpload
                    key={`img-${editing?.id ?? "new"}`}
                    name="featuredImage"
                    defaultValue={editing?.featuredImage}
                    label="Featured image"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <AdminField label="Photo credit (if it isn't yours)">
                      <input
                        name="imageCredit"
                        defaultValue={editing?.imageCredit}
                        placeholder="Jane Smith / Wikimedia Commons (CC BY-SA 4.0)"
                        className={adminInput}
                      />
                    </AdminField>
                    <AdminField label="Photo credit link">
                      <input
                        name="imageCreditUrl"
                        type="url"
                        defaultValue={editing?.imageCreditUrl}
                        placeholder="https://commons.wikimedia.org/wiki/File:..."
                        className={adminInput}
                      />
                    </AdminField>
                  </div>
                  <AdminField label="Tags / good for (comma-separated)">
                    <input
                      name="tags"
                      defaultValue={editing?.tags?.join(", ")}
                      placeholder="dog-friendly, good for dates, live sport..."
                      className={adminInput}
                    />
                  </AdminField>
                  <div className="grid grid-cols-2 gap-3 text-xs font-mono uppercase">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        name="isFeatured"
                        defaultChecked={editing?.isFeatured}
                      />
                      Featured
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        name="isVerified"
                        defaultChecked={editing?.isVerified}
                      />
                      Verified
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        name="isHiddenGem"
                        defaultChecked={editing?.isHiddenGem}
                      />
                      Hidden Gem
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        name="isIndependent"
                        defaultChecked={editing?.isIndependent}
                      />
                      Independent
                    </label>
                  </div>
                </div>
              </div>
              <RelatedStoriesPicker
                selectedIds={relatedArticleIds}
                onChange={setRelatedArticleIds}
              />
              <SeoFields
                key={editing?.id ?? "new"}
                initiallyOpen={openSeo}
                pagePath={editing ? `/places/${editing.slug}` : undefined}
                fallbackImage={editing?.featuredImage}
                defaultValue={editing?.seo}
                fallbackTitle={editing?.name}
                fallbackDescription={editing?.description}
              />
              <div className="flex flex-wrap gap-3 pt-2">
                <button disabled={saving} className={`${adminBtn} disabled:opacity-50`}>
                  {saving ? "Saving…" : editing ? "Save Place" : "Create Place"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditing(null);
                    setErrors([]);
                  }}
                  className={adminBtnOutline}
                >
                  Cancel
                </button>
              </div>
            </form>
          </AdminFormPanel>
        )}
        <div className="flex flex-wrap gap-3 mb-4">
          <input
            type="search"
            placeholder="Search places…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={`${adminInput} max-w-xs`}
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className={`${adminInput} w-auto`}
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {filtered.length !== listings.length && (
            <span className="text-xs font-mono text-muted-foreground self-center">
              {filtered.length} of {listings.length}
            </span>
          )}
        </div>

        <AdminTable
          headers={["Place", "Category", "Area", "Offer", "Flags", "Actions"]}
          rows={filtered.map((l) => [
            <div>
              <div className="font-bold">{l.name}</div>
              <div className="font-mono text-[10px] uppercase text-muted-foreground">{l.slug}</div>
            </div>,
            l.category,
            l.area,
            l.activeOfferId ? (
              <span className="text-[9px] bg-accent text-background px-1.5 py-0.5 uppercase font-bold">
                Active
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">None</span>
            ),
            <div className="flex flex-wrap gap-1">
              {l.isFeatured && (
                <span className="text-[9px] bg-accent text-background px-1.5 py-0.5 uppercase font-bold">
                  Feat
                </span>
              )}
              {l.isVerified && (
                <span className="text-[9px] bg-foreground text-background px-1.5 py-0.5 uppercase font-bold">
                  Ver
                </span>
              )}
              {l.isHiddenGem && (
                <span className="text-[9px] border border-foreground px-1.5 py-0.5 uppercase font-bold">
                  Gem
                </span>
              )}
              {l.isIndependent && (
                <span className="text-[9px] border border-foreground px-1.5 py-0.5 uppercase font-bold">
                  Indy
                </span>
              )}
            </div>,
            <div className="flex gap-3">
              <Link
                to="/places/$slug"
                params={{ slug: l.slug }}
                className="text-[10px] font-bold uppercase underline"
              >
                View
              </Link>
              <button
                onClick={() => openForm(l)}
                className="text-[10px] font-bold uppercase underline"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  openForm(l);
                  setOpenSeo(true);
                }}
                className="text-[10px] font-bold uppercase underline"
              >
                SEO
              </button>
              <OwnerControl
                listingId={l.id}
                listingName={l.name}
                info={ownership.find((o) => o.listingId === l.id)}
                onChange={refreshOwnership}
              />
              <button
                onClick={() => remove(l.id)}
                className="text-[10px] font-bold uppercase text-red-600 underline"
              >
                Delete
              </button>
            </div>,
          ])}
        />
      </div>
    </div>
  );
}

function RelatedStoriesPicker({
  selectedIds,
  onChange,
}: {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const articles = useStore((s) => s.articles);
  const [query, setQuery] = useState("");
  const selected = new Set(selectedIds);
  const search = query.trim().toLowerCase();
  const matches = articles.filter(
    (article) => !selected.has(article.id) && article.title.toLowerCase().includes(search),
  );

  return (
    <fieldset className="space-y-3 border border-border p-4">
      <legend className="px-1 font-semibold">Related stories</legend>
      <p className="text-sm text-muted-foreground">
        Selected stories appear first on the place page once published.
      </p>
      {selectedIds.length > 0 && (
        <ul className="space-y-2">
          {selectedIds.map((id) => {
            const article = articles.find((item) => item.id === id);
            return (
              <li key={id}>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked
                    className="mt-0.5"
                    onChange={() => onChange(selectedIds.filter((selectedId) => selectedId !== id))}
                  />
                  <span>
                    {article?.title ?? "Unavailable story"}
                    {article && article.status !== "published" && ` (${article.status})`}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <input
        type="search"
        aria-label="Search stories by title"
        placeholder="Search stories by title…"
        className={adminInput}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {matches.length > 0 ? (
        <ul className="max-h-48 space-y-2 overflow-y-auto border border-border p-3">
          {matches.map((article) => (
            <li key={article.id}>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={false}
                  className="mt-0.5"
                  onChange={() => onChange([...selectedIds, article.id])}
                />
                <span>
                  {article.title}
                  {article.status !== "published" && ` (${article.status})`}
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No stories to add.</p>
      )}
    </fieldset>
  );
}

function OwnerControl({
  listingId,
  listingName,
  info,
  onChange,
}: {
  listingId: string;
  listingName: string;
  info?: OwnerInfo;
  onChange: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");

  const label = info?.owner
    ? `Owner: ${info.owner.name}`
    : info?.invite
      ? info.invite.expired
        ? "Invite expired"
        : "Invite sent"
      : "Add owner";

  async function send(target = email, targetName = name) {
    if (!target.trim()) return;
    setBusy(true);
    setLink("");
    try {
      const res = await inviteListingOwner({ data: { listingId, email: target.trim(), name: targetName.trim() || undefined } });
      if (res.status === "assigned") {
        toast.success(`${res.name} now manages ${listingName}`, {
          description: res.emailed ? "We've emailed them to let them know." : "The email to let them know didn't send.",
        });
        setOpen(false);
      } else {
        if (res.emailed) {
          toast.success(`Invite sent to ${target.trim()}`);
          setOpen(false);
        } else {
          toast.error("The invite email didn't send. Copy the link below and send it yourself.");
          setLink(res.inviteUrl);
        }
      }
      setEmail("");
      setName("");
      onChange();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-left text-sm underline underline-offset-4">
        {label}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`owner-${listingId}`}
            className="w-full max-w-md space-y-4 rounded-xl bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id={`owner-${listingId}`} className="text-lg font-semibold">
              Owner of {listingName}
            </h2>
            {info?.owner ? (
              <div className="rounded-lg border border-border p-3">
                <div className="font-medium">{info.owner.name}</div>
                <div className="text-sm text-muted-foreground">{info.owner.email}</div>
                <button
                  type="button"
                  className="mt-2 text-sm text-red-700 underline"
                  onClick={async () => {
                    if (!confirm(`Remove ${info.owner!.name} as owner of ${listingName}? Their account stays.`)) return;
                    await removeListingOwner({ data: { listingId } });
                    toast.success("Owner removed");
                    onChange();
                    setOpen(false);
                  }}
                >
                  Remove as owner
                </button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No one manages this place yet.</p>
            )}
            {info?.invite && (
              <div className="rounded-lg border border-border p-3 text-sm">
                <div>
                  Invite {info.invite.expired ? "expired" : "sent"} to <strong>{info.invite.email}</strong> on{" "}
                  {new Date(info.invite.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                </div>
                <div className="mt-2 flex gap-3">
                  <button type="button" disabled={busy} onClick={() => send(info.invite!.email, "")} className="underline">
                    Send again
                  </button>
                  <button
                    type="button"
                    className="text-red-700 underline"
                    onClick={async () => {
                      await cancelListingInvite({ data: { inviteId: info.invite!.id } });
                      toast.success("Invite cancelled");
                      onChange();
                    }}
                  >
                    Cancel invite
                  </button>
                </div>
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
              className="space-y-3"
            >
              <p className="text-sm text-muted-foreground">
                {info?.owner ? "Give it to someone else:" : "Enter the business's email."} If they already have a HU NOW
                account, they get access straight away. If not, we email them an invite to create one.
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@business.co.uk"
                aria-label="Owner's email"
                className={adminInput}
              />
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Their name (optional)"
                aria-label="Owner's name (optional)"
                className={adminInput}
              />
              <div className="flex gap-2">
                <button type="submit" disabled={busy || !email.trim()} className={`${adminBtn} flex-1`}>
                  {busy ? "Sending…" : "Send invite"}
                </button>
                <button type="button" onClick={() => setOpen(false)} className={adminBtnOutline}>
                  Close
                </button>
              </div>
            </form>
            {link && (
              <div className="rounded-lg bg-muted p-3 text-sm">
                <div className="mb-1 font-medium">Invite link (valid for 14 days)</div>
                <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" className={adminInput} />
                <button type="button" onClick={() => void navigator.clipboard.writeText(link).then(() => toast.success("Copied"))} className="mt-2 underline">
                  Copy link
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function validateCoordinatePair(latitudeRaw: string, longitudeRaw: string) {
  if ((latitudeRaw && !longitudeRaw) || (!latitudeRaw && longitudeRaw)) {
    return "Latitude and longitude must be entered together.";
  }
  return undefined;
}

function validateCoordinate(value: number | undefined, label: string, min: number, max: number) {
  if (value === undefined) return undefined;
  if (!Number.isFinite(value)) return `${label} must be a number.`;
  if (value < min || value > max) return `${label} must be between ${min} and ${max}.`;
  return undefined;
}

type PlaceFill = {
  name?: string;
  address?: string;
  phone?: string;
  website?: string;
  openingHours?: string;
  photo?: string;
};

function GooglePlacesLookup({ onFill }: { onFill: (d: PlaceFill) => void }) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Array<{ placeId: string; description: string }>>(
    [],
  );
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = (q: string) => {
    setQuery(q);
    if (debounce.current) clearTimeout(debounce.current);
    if (!q.trim()) {
      setSuggestions([]);
      return;
    }
    debounce.current = setTimeout(async () => {
      setLoading(true);
      try {
        const results = await searchGooglePlacesFn({ data: { query: q } });
        setSuggestions(results);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 400);
  };

  const pick = async (placeId: string) => {
    setLoading(true);
    setStatus("");
    setSuggestions([]);
    setQuery("");
    try {
      const d = await getGooglePlaceDetailsFn({ data: { placeId } });
      onFill({
        name: d.name,
        address: d.address,
        phone: d.phone,
        website: d.website,
        openingHours: d.openingHours,
        photo: d.photo,
      });
      setStatus(`✓ Filled from Google Places: ${d.name}`);
    } catch (err) {
      setStatus(`Error: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mb-6 p-4 border border-blue-200 bg-blue-50">
      <div className="font-mono text-[10px] uppercase tracking-widest text-blue-600 mb-2">
        Auto-fill from Google Places
      </div>
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Search for a business name in Hull…"
          className="w-full border border-border px-3 py-2 text-sm bg-white focus:outline-none"
        />
        {loading && (
          <span className="absolute right-3 top-2.5 text-xs text-muted-foreground">…</span>
        )}
        {suggestions.length > 0 && (
          <div className="absolute z-20 top-full left-0 right-0 bg-white border border-border shadow-lg">
            {suggestions.map((s) => (
              <button
                key={s.placeId}
                type="button"
                onClick={() => pick(s.placeId)}
                className="w-full text-left px-3 py-2 text-sm hover:bg-accent/10 border-b border-border/50 last:border-0"
              >
                {s.description}
              </button>
            ))}
          </div>
        )}
      </div>
      {status && <p className="mt-2 text-xs font-mono text-blue-700">{status}</p>}
    </div>
  );
}
