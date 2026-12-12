import { socialImageMeta } from "@/lib/seo-meta";
import { createFileRoute } from "@tanstack/react-router";
import { FixtureLandingPage } from "@/components/fixtures/FixtureLandingPage";
import { FIXTURE_TEAMS, fixtureSchema } from "@/lib/fixture-pages";

export const Route = createFileRoute("/hull-city-fixtures")({
  loader: async () => {
    const { getStoreFromDatabase } = await import("@/lib/store.functions");
    const store = await getStoreFromDatabase().catch(() => null);
    return { events: store?.events ?? [], loadFailed: !store };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: "Hull City Fixtures: Upcoming Matches & Kick-Off Times — HU NOW" },
      { name: "description", content: FIXTURE_TEAMS["hull-city"].description },
      ...socialImageMeta("/images/editorial/mkm-stadium-hull.jpg", "The MKM Stadium in Hull"),
    ],
    links: [{ rel: "canonical", href: "https://www.hunow.co.uk/hull-city-fixtures" }],
    scripts: fixtureSchema("hull-city", loaderData?.events ?? [], new Date().toISOString().slice(0, 10)),
  }),
  component: HullCityFixturesPage,
});

function HullCityFixturesPage() {
  const data = Route.useLoaderData();
  return <FixtureLandingPage team="hull-city" events={data.events} loadFailed={data.loadFailed} />;
}
