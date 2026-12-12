import { createFileRoute } from "@tanstack/react-router";
import { FixtureLandingPage } from "@/components/fixtures/FixtureLandingPage";
import { FIXTURE_TEAMS, fixtureSchema } from "@/lib/fixture-pages";

export const Route = createFileRoute("/hull-jets-fixtures")({
  loader: async () => {
    const { getStoreFromDatabase } = await import("@/lib/store.functions");
    const store = await getStoreFromDatabase().catch(() => null);
    return { events: store?.events ?? [], loadFailed: !store };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: "Hull Jets Fixtures: Upcoming Games & Face-Off Times — HU NOW" },
      { name: "description", content: FIXTURE_TEAMS["hull-jets"].description },
    ],
    links: [{ rel: "canonical", href: "https://www.hunow.co.uk/hull-jets-fixtures" }],
    scripts: fixtureSchema("hull-jets", loaderData?.events ?? [], new Date().toISOString().slice(0, 10)),
  }),
  component: HullJetsFixturesPage,
});

function HullJetsFixturesPage() {
  const data = Route.useLoaderData();
  return <FixtureLandingPage team="hull-jets" events={data.events} loadFailed={data.loadFailed} />;
}
