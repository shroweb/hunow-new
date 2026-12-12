import { optional, str } from "@/lib/search-params";
import { createFileRoute, Link } from "@tanstack/react-router";
import { articlePath } from "@/lib/taxonomy";
import { useRef, useState, useEffect, type FormEvent } from "react";
import { Plus } from "lucide-react";
import {
  AdminField,
  AdminFormPanel,
  AdminHeader,
  AdminStatus,
  AdminTable,
  adminBtn,
  adminBtnOutline,
  adminInput,
} from "@/components/admin/AdminLayout";
import { ImageUpload } from "@/components/admin/ImageUpload";
import { PublishWorkflow } from "@/components/admin/PublishWorkflow";
import { SeoFields } from "@/components/admin/SeoFields";
import { ValidationErrors } from "@/components/admin/ValidationErrors";
import { validateUniqueSlug } from "@/components/admin/validation-utils";
import { readSeo } from "@/components/admin/seo-utils";
import { TiptapEditor } from "@/components/admin/TiptapEditor";
import { NAV_SECTIONS } from "@/lib/nav";
import { TAXONOMIES, articleMatchesTaxonomy } from "@/lib/taxonomy";

// Every URL category an article can live under (/<category>/<slug>). These must be real section
// routes, otherwise the article 404s. "events" is excluded because /events/* is the event page route.
const URL_CATEGORY_GROUPS = Array.from(
  TAXONOMIES.filter((t) => t.slug !== "events").reduce((groups, t) => {
    const list = groups.get(t.eyebrow) ?? [];
    list.push({ slug: t.slug, label: t.label });
    groups.set(t.eyebrow, list);
    return groups;
  }, new Map<string, { slug: string; label: string }[]>()),
);
const sectionForUrlCategory = (slug: string) =>
  NAV_SECTIONS.find((s) => s.subs.some((sub) => sub.slug === slug))?.slug;
import { setState, slugify, uid, useStore } from "@/lib/store";
import { upsertArticleFn, deleteArticleFn } from "@/lib/content.functions";
import { getAuthorsFn } from "@/lib/authors.functions";
import { getAdminPolls } from "@/lib/polls.functions";
import { getTaxonomy, updateTaxonomyKey } from "@/lib/taxonomy-config.functions";
import { getSettings, saveSetting } from "@/lib/settings.functions";

import { HOME_SETTINGS, MAX_LEADS, chosenLeadIds, curateHomeStories, idList } from "@/lib/home-curation";
import { toast } from "sonner";

import type { Article } from "@/types";
import type { PollRow } from "@/lib/db.server";
import type { Author } from "@/lib/authors";

export const Route = createFileRoute("/admin/articles")({
  validateSearch: (s: Record<string, unknown>) =>
    optional({ edit: str(s.edit), seo: s.seo === "1" || s.seo === 1 ? ("1" as const) : undefined }),
  loader: async () => {
    try {
      const [polls, authors, taxonomy, settings] = await Promise.all([
        getAdminPolls().catch(() => []),
        getAuthorsFn().catch(() => []),
        getTaxonomy().catch(() => ({})),
        getSettings().catch(() => ({}) as Record<string, string>),
      ]);
      return {
        polls: polls ?? [],
        authors: authors ?? [],
        taxonomy: taxonomy ?? {},
        settings: settings as Record<string, string>,
      };
    } catch {
      return { polls: [], authors: [], taxonomy: {}, settings: {} };
    }
  },
  component: AdminArticles,
});

const DEFAULT_ARTICLE_CATEGORIES = [
  "Culture",
  "Eat & Drink",
  "Events",
  "Guides",
  "Hidden Gems",
  "Independent Business",
  "Interviews",
  "Outdoors",
  "Shopping",
  "Sport",
];

const POST_TEMPLATES = {
  review: {
    label: "First-hand review",
    category: "Eat & Drink",
    headings: ["What we tried", "Menu and prices", "Opening hours and where to find it"],
  },
  news: {
    label: "Local news",
    category: "News",
    headings: ["What happened", "What it means for Hull", "What happens next"],
  },
  guide: {
    label: "Seasonal guide",
    category: "Guides",
    headings: ["Dates and times", "What’s on", "Prices and booking", "Getting there"],
  },
} as const;

type PostTemplate = keyof typeof POST_TEMPLATES;

function AdminArticles() {
  const loaderData = Route.useLoaderData() as
    | {
        polls?: PollRow[];
        authors?: Author[];
        taxonomy?: Record<string, string[]>;
        settings?: Record<string, string>;
      }
    | undefined;
  const polls = loaderData?.polls ?? [];
  const authors = loaderData?.authors ?? [];
  const articles = useStore((s) => s.articles);
  const [editing, setEditing] = useState<Article | null>(null);
  const [homeSettings, setHomeSettings] = useState<Record<string, string>>(loaderData?.settings ?? {});
  const [leadSaving, setLeadSaving] = useState(false);
  const [openSeo, setOpenSeo] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [section, setSection] = useState(editing?.section ?? "");
  const [subcategory, setSubcategory] = useState(editing?.subcategory ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [template, setTemplate] = useState<PostTemplate | null>(null);
  const [seoFilter, setSeoFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [slugDraft, setSlugDraft] = useState("");
  const [slugManual, setSlugManual] = useState(false);

  // Dynamic categories from taxonomy and existing articles
  const taxonomyCategories = loaderData?.taxonomy?.article_categories ?? DEFAULT_ARTICLE_CATEGORIES;
  const existingArticleCategories = Array.from(
    new Set(articles.map((a) => a.category).filter(Boolean)),
  );
  const allCategories = Array.from(
    new Set([...taxonomyCategories, ...existingArticleCategories, ...(template ? [POST_TEMPLATES[template].category] : [])]),
  ).sort();

  const [selectedCategory, setSelectedCategory] = useState(editing?.category ?? "Guides");
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategory, setCustomCategory] = useState("");

  const published = articles.filter((a) => a.status === "published").length;
  const drafts = articles.filter((a) => a.status === "draft").length;
  const today = new Date().toISOString().slice(0, 10);

  // Reset slug state when the form opens for a different article
  useEffect(() => {
    setSlugDraft(editing?.slug ?? "");
    setSlugManual(!!editing?.slug);
  }, [editing?.id, showForm]);

  const filtered = articles.filter((a) => {
    const q = query.trim().toLowerCase();
    return (
      (statusFilter === "all" || a.status === statusFilter) &&
      (categoryFilter === "all" || a.category === categoryFilter) &&
      (seoFilter !== "missing-summary" || !(a.seo?.description?.trim() || a.excerpt?.trim())) &&
      (seoFilter !== "noindex" || a.seo?.noIndex === true) &&
      (!q || [a.title, a.category, a.slug, a.author, ...a.tags].some((value) => value?.toLowerCase().includes(q)))
    );
  });

  const openForm = (article: Article | null, starter: PostTemplate | null = null) => {
    setTemplate(starter);
    setEditing(article);
    setSection(article?.section ?? "");
    setSubcategory(article?.subcategory ?? "");
    const cat = article?.category ?? (starter ? POST_TEMPLATES[starter].category : allCategories[0] || "Guides");
    setSelectedCategory(cat);
    setIsCustomCategory(false);
    setCustomCategory("");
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
    const item = articles.find((x) => x.id === editId);
    if (!item) return;
    openedFromLink.current = linkKey;
    openForm(item);
    setOpenSeo(seoShortcut === "1");
    window.scrollTo({ top: 0 });
  }, [editId, seoShortcut, articles]);


  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const keepEditing = submitter?.getAttribute("value") === "continue";
    const fd = new FormData(e.currentTarget);
    const wordCount = String(fd.get("content") ?? "").replace(/<[^>]*>/g, " ").match(/\S+/g)?.length ?? 0;
    const estimatedMinutes = Math.min(120, Math.max(1, Math.ceil(wordCount / 225)));
    const title = String(fd.get("title"));
    const slug = String(fd.get("slug") || slugify(title));
    const status = fd.get("status") as Article["status"];
    const featuredImage = String(fd.get("featuredImage") || "");
    const nextErrors = [
      validateUniqueSlug(
        slug,
        articles.map((article) => article.slug),
        editing?.slug,
      ),
      status === "published" && !featuredImage
        ? "Published posts need a featured image."
        : undefined,
      status === "scheduled" && !String(fd.get("scheduledFor") || "")
        ? "Scheduled posts need a scheduled date and time."
        : undefined,
    ].filter(Boolean) as string[];
    if (nextErrors.length > 0) {
      setErrors(nextErrors);
      return;
    }
    const theGood = String(fd.get("theGood") || "").trim();
    const theCatch = String(fd.get("theCatch") || "").trim();
    const proTip = String(fd.get("proTip") || "").trim();
    const honestVerdict = theGood || theCatch || proTip ? { theGood, theCatch, proTip } : undefined;

    const submittedCategory =
      (isCustomCategory ? customCategory.trim() : String(fd.get("category") || "")).trim() ||
      "Guides";

    if (submittedCategory && !taxonomyCategories.includes(submittedCategory)) {
      const updatedCategories = Array.from(new Set([...taxonomyCategories, submittedCategory]));
      updateTaxonomyKey({ data: { key: "article_categories", items: updatedCategories } }).catch(
        console.error,
      );
    }

    const a: Article = {
      id: editing?.id ?? uid(),
      title,
      slug,
      excerpt: String(fd.get("excerpt")),
      content: String(fd.get("content")),
      category: submittedCategory,
      tags: String(fd.get("tags") || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      featuredImage: featuredImage || "photo-1554118811-1e0d58224f24",
      author: String(fd.get("author") || "HU NOW"),
      status,
      isFeatured: fd.get("isFeatured") === "on",
      hideFromHome: fd.get("showOnHome") !== "on",
      isSponsored: fd.get("isSponsored") === "on",
      sponsorName: String(fd.get("sponsorName") || "") || undefined,
      readingMinutes: Number(fd.get("readingMinutes") || estimatedMinutes),
      publishedAt: String(fd.get("publishedAt") || new Date().toISOString().slice(0, 10)),
      scheduledFor: String(fd.get("scheduledFor") || "") || undefined,
      section: String(fd.get("section") || "") || undefined,
      subcategory: String(fd.get("subcategory") || "") || undefined,
      series: String(fd.get("series") || "") || undefined,
      seriesOrder: Number(fd.get("seriesOrder") || 0) || undefined,
      pollId: String(fd.get("pollId") || "") || undefined,
      seo: readSeo(fd),
      editorialBadge: String(fd.get("editorialBadge") || "") || undefined,
      verifiedDate: String(fd.get("verifiedDate") || "") || undefined,
      featuredImageAlt: String(fd.get("featuredImageAlt") || "").trim() || undefined,
      imageCredit: String(fd.get("imageCredit") || "").trim() || undefined,
      imageCreditUrl: String(fd.get("imageCreditUrl") || "").trim() || undefined,
      verifiedNote: String(fd.get("verifiedNote") || "") || undefined,
      honestVerdict,
      priceCheck: String(fd.get("priceCheck") || "") || undefined,
    };
    setSaving(true);
    try {
      await upsertArticleFn({ data: a });
      setState(
        (s) => ({
          ...s,
          articles: editing ? s.articles.map((x) => (x.id === a.id ? a : x)) : [a, ...s.articles],
        }),
        { persist: false },
      );
      setErrors([]);
      if (keepEditing) {
        setEditing(a);
        toast.success("Post saved");
      } else {
        setEditing(null);
        setShowForm(false);
      }
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Save failed. Please try again."]);
    } finally {
      setSaving(false);
    }
  };

  const [copying, setCopying] = useState(false);

  const copyToDraft = async (source: Article) => {
    if (copying) return;
    setCopying(true);
    const slugs = new Set(articles.map((article) => article.slug));
    const base = source.slug.slice(0, 180).replace(/-+$/, "");
    let slug = `${base}-copy`;
    for (let number = 2; slugs.has(slug); number += 1) {
      slug = `${base}-copy-${number}`;
    }
    const draft: Article = {
      ...source,
      id: uid(),
      title: `${source.title.slice(0, 293).trimEnd()} (copy)`,
      slug,
      status: "draft",
      publishedAt: today,
      scheduledFor: undefined,
      seo: undefined,
      isFeatured: false,
      hideFromHome: true,
      isSponsored: false,
      sponsorName: undefined,
      seriesOrder: undefined,
      pollId: undefined,
      verifiedDate: undefined,
      verifiedNote: undefined,
      editorialBadge: undefined,
    };
    try {
      await upsertArticleFn({ data: draft });
      setState((state) => ({ ...state, articles: [draft, ...state.articles] }), { persist: false });
      openForm(draft);
      window.scrollTo({ top: 0 });
      toast.success("Draft copied");
    } catch {
      toast.error("Couldn’t create the draft copy. Please try again.");
    } finally {
      setCopying(false);
    }
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this post?")) return;
    await deleteArticleFn({ data: { id } });
    setState((s) => ({ ...s, articles: s.articles.filter((a) => a.id !== id) }), {
      persist: false,
    });
  };

  const toggle = async (id: string, key: "isFeatured" | "isSponsored" | "hideFromHome") => {
    const article = articles.find((a) => a.id === id);
    if (!article) return;
    const updated = { ...article, [key]: !article[key] };
    await upsertArticleFn({ data: updated });
    setState((s) => ({ ...s, articles: s.articles.map((a) => (a.id === id ? updated : a)) }), {
      persist: false,
    });
  };

  // Homepage hero: worked out exactly as the homepage does, so this box never disagrees with it
  const londonToday = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const homeStories = curateHomeStories(articles, homeSettings, londonToday);
  const homeLeadIds = chosenLeadIds(homeSettings);
  const saveHomeSetting = async (key: string, value: string) => {
    await saveSetting({ data: { key, value } });
    setHomeSettings((s) => ({ ...s, [key]: value }));
  };
  /** Lead puts a post in the homepage's top slider, or takes it out */
  const setHomeLeads = async (next: string[], message: string) => {
    if (next.length > MAX_LEADS) {
      toast.error(`The slider holds up to ${MAX_LEADS} stories. Take one out first.`);
      return;
    }
    setLeadSaving(true);
    try {
      await saveHomeSetting(HOME_SETTINGS.leads, next.join(","));
      // A story in the slider can't also be pinned under it
      const pins = idList(homeSettings[HOME_SETTINGS.pinnedStories]);
      if (pins.some((id) => next.includes(id))) {
        await saveHomeSetting(HOME_SETTINGS.pinnedStories, pins.filter((id) => !next.includes(id)).join(","));
      }
      toast.success(message, { description: "The live homepage updates within a couple of minutes." });
    } catch {
      toast.error("That didn't save. Please try again.");
    } finally {
      setLeadSaving(false);
    }
  };
  const toggleHomeLead = (id: string) =>
    homeLeadIds.includes(id)
      ? setHomeLeads(homeLeadIds.filter((x) => x !== id), homeLeadIds.length > 1 ? "Taken out of the slider" : "Back to automatic")
      : setHomeLeads([...homeLeadIds, id], homeLeadIds.length ? "Added to the slider" : "Main story set");

  const toggleStatus = async (id: string) => {
    const article = articles.find((a) => a.id === id);
    if (!article) return;
    const updated = {
      ...article,
      status: article.status === "published" ? ("draft" as const) : ("published" as const),
    };
    await upsertArticleFn({ data: updated });
    setState((s) => ({ ...s, articles: s.articles.map((a) => (a.id === id ? updated : a)) }), {
      persist: false,
    });
  };

  return (
    <div>
      <AdminHeader
        title="Posts"
        subtitle={`${articles.length} posts · ${published} published · ${drafts} drafts`}
        action={
          <div className="flex items-center gap-3">
            <Link to="/admin/taxonomy" className={adminBtnOutline}>
              Categories
            </Link>
            <button onClick={() => openForm(null)} className={adminBtn}>
              <Plus className="w-3 h-3" /> New Post
            </button>
          </div>
        }
      />
      <div className="p-6 md:p-10">
        {!showForm && (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm text-muted-foreground">Start from a template</span>
            {(Object.keys(POST_TEMPLATES) as PostTemplate[]).map((key) => (
              <button key={key} type="button" className={adminBtnOutline} onClick={() => openForm(null, key)}>
                {POST_TEMPLATES[key].label}
              </button>
            ))}
          </div>
        )}
        {showForm && (
          <AdminFormPanel title={editing ? "Edit Post" : template ? POST_TEMPLATES[template].label : "New Post"}>
            <ValidationErrors errors={errors} />
            <form key={editing?.id ?? "new"} onSubmit={onSubmit} className="space-y-6">
              <div className="grid lg:grid-cols-[1fr_320px] gap-6">
                <div className="space-y-4">
                  <AdminField label="Title">
                    <input
                      name="title"
                      defaultValue={editing?.title}
                      required
                      placeholder="Story headline"
                      className={adminInput}
                      onChange={(e) => {
                        if (!slugManual) setSlugDraft(slugify(e.target.value));
                      }}
                    />
                  </AdminField>
                  <AdminField label="Excerpt">
                    <textarea
                      name="excerpt"
                      defaultValue={editing?.excerpt}
                      required
                      rows={3}
                      placeholder="Short summary for cards and metadata"
                      className={adminInput}
                    />
                  </AdminField>
                  <AdminField label="Body">
                    <TiptapEditor
                      key={editing?.id ?? "new"}
                      name="content"
                      defaultValue={editing?.content ?? (template ? POST_TEMPLATES[template].headings.map((heading) => `<h2>${heading}</h2><p></p>`).join("") : undefined)}
                    />
                  </AdminField>

                  {/* Human Proof & Review Stamp */}
                  <div className="border-2 border-dashed border-amber-500/40 bg-amber-500/5 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-base">🛡️</span>
                        <span className="text-xs font-mono font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                          Human Proof & Editorial Verification
                        </span>
                      </div>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        Anti-AI signals: verified visits, honest caveats, price check
                      </span>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <AdminField label="Editorial Stamp / Pick">
                        <select
                          name="editorialBadge"
                          defaultValue={editing?.editorialBadge ?? ""}
                          className={adminInput}
                        >
                          <option value="">None</option>
                          <option value="Proper Hull Institution">
                            ⭐ Proper Hull Institution
                          </option>
                          <option value="HU NOW Certified Pint">🍺 HU NOW Certified Pint</option>
                          <option value="Hidden Gem">💎 Hidden Gem</option>
                          <option value="Worth the Queue">⏱️ Worth the Queue</option>
                          <option value="Best for Sundays">🍗 Best for Sundays</option>
                          <option value="Late Night Essential">🌙 Late Night Essential</option>
                        </select>
                      </AdminField>
                      <AdminField label="Verified In-Person Date">
                        <input
                          type="date"
                          name="verifiedDate"
                          defaultValue={editing?.verifiedDate}
                          className={adminInput}
                        />
                      </AdminField>
                    </div>

                    <AdminField
                      label="In-Person Visit Notes"
                      hint="e.g. Visited on a Tuesday lunchtime; outdoor seating open, cash & cards accepted"
                    >
                      <input
                        name="verifiedNote"
                        defaultValue={editing?.verifiedNote}
                        placeholder="Candid observation from actual visit"
                        className={adminInput}
                      />
                    </AdminField>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <AdminField
                        label="The Good (What Genuinely Shines)"
                        hint="e.g. Crisp golden batter, generous with the chip spice, pints under £4"
                      >
                        <input
                          name="theGood"
                          defaultValue={editing?.honestVerdict?.theGood}
                          placeholder="Authentic highlight"
                          className={adminInput}
                        />
                      </AdminField>
                      <AdminField
                        label="The Catch (Honest Caveats / What to Skip)"
                        hint="e.g. 25-minute wait after 12:30pm; street parking is permit-only"
                      >
                        <input
                          name="theCatch"
                          defaultValue={editing?.honestVerdict?.theCatch}
                          placeholder="Honest criticism or caveat"
                          className={adminInput}
                        />
                      </AdminField>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <AdminField
                        label="Local Pro-Tip"
                        hint="e.g. RingGo code 24510 for parking; cut down the alley by the church"
                      >
                        <input
                          name="proTip"
                          defaultValue={editing?.honestVerdict?.proTip}
                          placeholder="Practical insider tip"
                          className={adminInput}
                        />
                      </AdminField>
                      <AdminField
                        label="Price Check (Exact Pounds & Pence)"
                        hint="e.g. Pint of Bitter £3.90 · Patty Butty with Chips £4.50 · Flat White £3.10"
                      >
                        <input
                          name="priceCheck"
                          defaultValue={editing?.priceCheck}
                          placeholder="Exact pricing evidence"
                          className={adminInput}
                        />
                      </AdminField>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <AdminField label="Slug">
                    <input
                      name="slug"
                      value={slugDraft}
                      onChange={(e) => {
                        setSlugDraft(e.target.value);
                        setSlugManual(true);
                      }}
                      placeholder="auto-generated-from-title"
                      className={adminInput}
                    />
                  </AdminField>
                  <PublishWorkflow
                    status={editing?.status}
                    dateName="publishedAt"
                    dateLabel="Publish date"
                    dateValue={editing?.publishedAt ?? today}
                    scheduledFor={editing?.scheduledFor}
                    previewHref={articlePath({
                      subcategory: editing?.subcategory,
                      slug: editing?.slug ?? "preview",
                    })}
                  />
                  <AdminField
                    label="Author"
                    hint={
                      <Link
                        to="/admin/authors"
                        className="text-accent underline hover:text-accent/80"
                      >
                        Manage authors →
                      </Link>
                    }
                  >
                    <input
                      name="author"
                      list="admin-authors-list"
                      defaultValue={editing?.author ?? "Callum MacInnes"}
                      required
                      placeholder="Pick author or type name"
                      className={adminInput}
                    />
                    <datalist id="admin-authors-list">
                      {authors.map((a) => (
                        <option key={a.name} value={a.name}>
                          {a.role ? `${a.role} · ` : ""}
                          {a.locationNote ?? ""}
                        </option>
                      ))}
                    </datalist>
                  </AdminField>
                  <AdminField
                    label="Category"
                    hint={
                      <Link
                        to="/admin/taxonomy"
                        className="text-accent hover:underline font-mono text-[10px]"
                      >
                        Manage all categories in Taxonomy →
                      </Link>
                    }
                  >
                    {isCustomCategory ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          name="category"
                          value={customCategory}
                          onChange={(e) => setCustomCategory(e.target.value)}
                          placeholder="Type new category name..."
                          className={adminInput}
                          autoFocus
                          required
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomCategory(false);
                            setCustomCategory("");
                          }}
                          className={adminBtnOutline}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <select
                          name="category"
                          value={selectedCategory}
                          onChange={(e) => {
                            if (e.target.value === "__NEW__") {
                              setIsCustomCategory(true);
                              setCustomCategory("");
                            } else {
                              setSelectedCategory(e.target.value);
                            }
                          }}
                          className={adminInput}
                        >
                          {allCategories.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                          <option value="__NEW__">+ Add New Category…</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomCategory(true);
                            setCustomCategory("");
                          }}
                          className={adminBtnOutline}
                          title="Add new category"
                        >
                          + New
                        </button>
                      </div>
                    )}
                  </AdminField>
                  <AdminField label="Section" hint="Optional top-level navigation section">
                    <select
                      name="section"
                      value={section}
                      onChange={(e) => setSection(e.target.value)}
                      className={adminInput}
                    >
                      <option value="">General Stories & Magazine</option>
                      {NAV_SECTIONS.map((s) => (
                        <option key={s.slug} value={s.slug}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </AdminField>
                  <AdminField
                    label="URL category"
                    hint={
                      subcategory
                        ? `Canonical path: /${subcategory}/${slugDraft || "slug"}`
                        : `Canonical path: /stories/${slugDraft || "slug"}`
                    }
                  >
                    <select
                      name="subcategory"
                      value={subcategory}
                      onChange={(e) => {
                        const next = e.target.value;
                        setSubcategory(next);
                        // Keep the navigation section in step when the category belongs to one
                        const navSection = sectionForUrlCategory(next);
                        if (navSection && !section) setSection(navSection);
                      }}
                      className={adminInput}
                    >
                      <option value="">None (Standard /stories post)</option>
                      {subcategory && !TAXONOMIES.some((t) => t.slug === subcategory) && (
                        <option value={subcategory}>
                          {subcategory} (not a live section — pick another)
                        </option>
                      )}
                      {URL_CATEGORY_GROUPS.map(([group, items]) => (
                        <optgroup key={group} label={group}>
                          {items.map((item) => (
                            <option key={item.slug} value={item.slug}>
                              {item.label} (/{item.slug}/...)
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </AdminField>
                  <AppearsOn
                    section={section}
                    subcategory={subcategory}
                    category={isCustomCategory ? customCategory : selectedCategory}
                  />
                  <AdminField label="Tags">
                    <input
                      name="tags"
                      defaultValue={editing?.tags.join(", ")}
                      placeholder="coffee, old town, guide"
                      className={adminInput}
                    />
                  </AdminField>
                  <div className="grid grid-cols-2 gap-3">
                    <AdminField label="Read time">
                      <input
                        name="readingMinutes"
                        type="number"
                        min="1"
                        defaultValue={editing?.readingMinutes}
                        placeholder="Automatic"
                        max="120"
                        className={adminInput}
                      />
                    </AdminField>
                    <AdminField label="Series order">
                      <input
                        name="seriesOrder"
                        type="number"
                        min="1"
                        defaultValue={editing?.seriesOrder}
                        placeholder="e.g. 1"
                        className={adminInput}
                      />
                    </AdminField>
                  </div>
                  <AdminField
                    label="Series"
                    hint="Group related articles into an ordered collection"
                  >
                    <input
                      name="series"
                      list="admin-series-list"
                      defaultValue={editing?.series}
                      placeholder="Pick existing or enter new series name"
                      className={adminInput}
                    />
                    <datalist id="admin-series-list">
                      {Array.from(
                        new Set(articles.filter((a) => a.series).map((a) => a.series!)),
                      ).map((s) => (
                        <option key={s} value={s}>
                          {articles.filter((a) => a.series === s).length} parts
                        </option>
                      ))}
                    </datalist>
                  </AdminField>
                  <ImageUpload
                    key={`img-${editing?.id ?? "new"}`}
                    name="featuredImage"
                    defaultValue={editing?.featuredImage}
                    label="Featured image"
                  />
                  <AdminField label="Featured image description">
                    <input name="featuredImageAlt" defaultValue={editing?.featuredImageAlt} maxLength={250}
                      placeholder="Describe what the photo shows" className={adminInput} />
                  </AdminField>
                  <AdminField label="Photo credit">
                    <input name="imageCredit" defaultValue={editing?.imageCredit} maxLength={200} className={adminInput} />
                  </AdminField>
                  <AdminField label="Photo credit link">
                    <input name="imageCreditUrl" type="url" defaultValue={editing?.imageCreditUrl} maxLength={500} className={adminInput} />
                  </AdminField>
                  <AdminField label="Sponsor">
                    <input
                      name="sponsorName"
                      defaultValue={editing?.sponsorName}
                      placeholder="Sponsor name, if sponsored"
                      className={adminInput}
                    />
                  </AdminField>
                  <div className="flex flex-wrap gap-4 text-xs font-mono uppercase">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        name="isFeatured"
                        defaultChecked={editing?.isFeatured}
                      />
                      Featured
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" name="showOnHome" defaultChecked={!editing?.hideFromHome} />
                      Show on homepage
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        name="isSponsored"
                        defaultChecked={editing?.isSponsored}
                      />
                      Sponsored
                    </label>
                  </div>
                </div>
              </div>
              {polls.length > 0 && (
                <AdminFormPanel title="Poll">
                  <AdminField
                    label="Attach a reader poll"
                    hint="One poll per post. The poll appears after the article body."
                  >
                    <select
                      name="pollId"
                      defaultValue={editing?.pollId ?? ""}
                      className={adminInput}
                    >
                      <option value="">— No poll —</option>
                      {polls.map((p) => (
                        <option key={p.id} value={p.id} disabled={p.status === "closed"}>
                          {p.question}
                          {p.status === "closed" ? " (closed)" : ""}
                        </option>
                      ))}
                    </select>
                  </AdminField>
                </AdminFormPanel>
              )}
              <SeoFields
                key={editing?.id ?? "new"}
                initiallyOpen={openSeo}
                pagePath={editing ? articlePath(editing) : undefined}
                fallbackImage={editing?.featuredImage}
                defaultValue={editing?.seo}
                fallbackTitle={editing?.title}
                fallbackDescription={editing?.excerpt}
              />
              <div className="flex flex-wrap gap-3 pt-2">
                <button disabled={saving} className={`${adminBtn} disabled:opacity-50`}>
                  {saving ? "Saving…" : editing ? "Save Post" : "Create Post"}
                </button>
                <button type="submit" value="continue" disabled={saving} className={adminBtnOutline}>
                  Save and keep editing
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
            aria-label="Search posts"
            placeholder="Title, slug, author or tag…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={`${adminInput} max-w-xs`}
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${adminInput} w-auto`}
          >
            <option value="all">All statuses</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="scheduled">Scheduled</option>
            <option value="expired">Expired</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className={`${adminInput} w-auto`}
          >
            <option value="all">All categories</option>
            {allCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by SEO status"
            value={seoFilter}
            onChange={(event) => setSeoFilter(event.target.value)}
            className={`${adminInput} w-auto`}
          >
            <option value="all">All SEO statuses</option>
            <option value="missing-summary">Missing search description</option>
            <option value="noindex">Hidden from search</option>
          </select>
          {filtered.length !== articles.length && (
            <span className="text-xs font-mono text-muted-foreground self-center">
              {filtered.length} of {articles.length}
            </span>
          )}
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-2 border-foreground bg-card p-4">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              {homeStories.leads.length > 1 ? `Homepage top slider · ${homeStories.leads.length} stories` : "Homepage main story"}
            </div>
            <div className="font-bold truncate">
              {homeStories.leads.length
                ? homeStories.leads.map((a) => a.title).join("  ·  ")
                : "No published articles"}
            </div>
            <div className="text-xs text-muted-foreground">
              {homeStories.leadIsChosen
                ? `Chosen by you. Use “Lead” on up to ${MAX_LEADS} posts and they take turns at the top.`
                : homeLeadIds.length
                  ? "Your chosen stories aren't published or are hidden from the homepage, so it's picked automatically."
                  : "Automatic: seasonal stories first when their season is on, then the newest Featured one. Use “Lead” on any published post to choose."}
            </div>
            <Link to="/admin/homepage" className="mt-1 inline-block text-sm underline underline-offset-4">
              Manage everything on the homepage
            </Link>
          </div>
          {homeLeadIds.length > 0 && (
            <button
              type="button"
              onClick={() => setHomeLeads([], "Back to automatic")}
              disabled={leadSaving}
              className={adminBtnOutline}
            >
              Back to automatic
            </button>
          )}
        </div>
        <AdminTable
          headers={["Post", "Section", "Status", "Published", "Flags", "Actions"]}
          rows={filtered.map((a) => [
            <div>
              <div className="font-bold">{a.title}</div>
              <div className="font-mono text-[10px] uppercase text-muted-foreground">
                {a.category}
              </div>
            </div>,
            <span className="font-mono text-[10px] uppercase">
              {a.section ?? "uncategorised"}
              {a.subcategory ? ` / ${a.subcategory}` : ""}
            </span>,
            <button
              onClick={() => toggleStatus(a.id)}
              title="Click to publish/unpublish"
              className="cursor-pointer"
            >
              <AdminStatus status={a.status} />
            </button>,
            <span className="font-mono text-xs">{a.publishedAt}</span>,
            <div className="flex gap-1">
              <button
                onClick={() => toggle(a.id, "isFeatured")}
                className={`text-[9px] font-bold uppercase px-2 py-0.5 ${a.isFeatured ? "bg-accent text-background" : "border border-foreground/20"}`}
              >
                Feat
              </button>
              <button
                onClick={() => toggle(a.id, "hideFromHome")}
                aria-pressed={!a.hideFromHome}
                title={
                  a.hideFromHome
                    ? "Hidden from the homepage. Click to allow it again."
                    : "Can appear on the homepage. Click to hide it."
                }
                className={`text-[9px] font-bold uppercase px-2 py-0.5 ${a.hideFromHome ? "border border-foreground/20 line-through" : "bg-foreground text-background"}`}
              >
                Home
              </button>
              {a.status === "published" && (
                <button
                  onClick={() => void toggleHomeLead(a.id)}
                  disabled={leadSaving}
                  title={
                    homeLeadIds.includes(a.id)
                      ? "At the top of the homepage. Click to take it out."
                      : "Put this at the top of the homepage"
                  }
                  className={`text-[9px] font-bold uppercase px-2 py-0.5 ${homeLeadIds.includes(a.id) ? "bg-foreground text-background" : "border border-foreground/20"}`}
                >
                  Lead
                </button>
              )}
              <button
                onClick={() => toggle(a.id, "isSponsored")}
                className={`text-[9px] font-bold uppercase px-2 py-0.5 ${a.isSponsored ? "bg-accent text-background" : "border border-foreground/20"}`}
              >
                Spon
              </button>
            </div>,
            <div className="flex flex-wrap gap-3">
              <a
                href={articlePath(a)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] font-bold uppercase underline"
              >
                View
              </a>
              <button
                onClick={() => openForm(a)}
                className="text-[10px] font-bold uppercase underline"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  openForm(a);
                  setOpenSeo(true);
                }}
                className="text-[10px] font-bold uppercase underline"
              >
                SEO
              </button>
              <button
                type="button"
                onClick={() => void copyToDraft(a)}
                disabled={copying}
                className="text-[10px] font-bold uppercase underline disabled:opacity-50"
              >
                Copy to draft
              </button>
              <button
                onClick={() => remove(a.id)}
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

/** Which public category pages a post will be listed on, worked out live from its fields */
function AppearsOn({ section, subcategory, category }: { section: string; subcategory: string; category: string }) {
  const pages = TAXONOMIES.filter((t) =>
    articleMatchesTaxonomy({ section, subcategory, category } as Article, t),
  );
  return (
    <div className="md:col-span-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
      <span className="font-semibold">Appears on: </span>
      {pages.length ? (
        pages.map((t, i) => (
          <span key={t.slug}>
            {i > 0 && ", "}
            <a href={`/${t.slug}`} target="_blank" rel="noreferrer" className="underline underline-offset-2">
              {t.label}
            </a>
          </span>
        ))
      ) : (
        <span className="text-muted-foreground">only Stories and search. Pick a URL category or category to list it in a section.</span>
      )}
    </div>
  );
}
