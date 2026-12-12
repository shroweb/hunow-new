import { createFileRoute } from "@tanstack/react-router";
import { FixtureLandingPage } from "@/components/fixtures/FixtureLandingPage";
import { FIXTURE_TEAMS, fixtureSchema } from "@/lib/fixture-pages";

export const Route = createFileRoute("/hull-seahawks-fixtures")({
  loader: async () => {
    const { getStoreFromDatabase } = await import("@/lib/store.functions");
    const store = await getStoreFromDatabase().catch(() => null);
    return { events: store?.events ?? [], loadFailed: !store };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: "Hull Seahawks Fixtures: Upcoming Games & Face-Off Times — HU NOW" },
      { name: "description", content: FIXTURE_TEAMS["hull-seahawks"].description },
    ],
    links: [{ rel: "canonical", href: "https://www.hunow.co.uk/hull-seahawks-fixtures" }],
    scripts: fixtureSchema("hull-seahawks", loaderData?.events ?? [], new Date().toISOString().slice(0, 10)),
  }),
  component: HullSeahawksFixturesPage,
});

function HullSeahawksFixturesPage() {
  const data = Route.useLoaderData();
  return <FixtureLandingPage team="hull-seahawks" events={data.events} loadFailed={data.loadFailed} />;
}
