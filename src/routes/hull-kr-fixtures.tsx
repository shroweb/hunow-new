import { createFileRoute } from "@tanstack/react-router";
import { FixtureLandingPage } from "@/components/fixtures/FixtureLandingPage";
import { FIXTURE_TEAMS, fixtureSchema } from "@/lib/fixture-pages";

export const Route = createFileRoute("/hull-kr-fixtures")({
  loader: async () => {
    const { getStoreFromDatabase } = await import("@/lib/store.functions");
    const store = await getStoreFromDatabase().catch(() => null);
    return { events: store?.events ?? [], loadFailed: !store };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: "Hull KR Fixtures: Upcoming Matches & Kick-Off Times — HU NOW" },
      { name: "description", content: FIXTURE_TEAMS["hull-kr"].description },
    ],
    links: [{ rel: "canonical", href: "https://www.hunow.co.uk/hull-kr-fixtures" }],
    scripts: fixtureSchema("hull-kr", loaderData?.events ?? [], new Date().toISOString().slice(0, 10)),
  }),
  component: HullKrFixturesPage,
});

function HullKrFixturesPage() {
  const data = Route.useLoaderData();
  return <FixtureLandingPage team="hull-kr" events={data.events} loadFailed={data.loadFailed} />;
}
