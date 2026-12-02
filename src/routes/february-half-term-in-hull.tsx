import { createFileRoute } from "@tanstack/react-router";
import { SeasonalPageView, loadSeasonalPage, seasonalHead } from "@/components/SeasonalPage";

export const Route = createFileRoute("/february-half-term-in-hull")({
  loader: () => loadSeasonalPage("february-half-term-in-hull"),
  head: ({ loaderData }) => seasonalHead(loaderData),
  component: () => <SeasonalPageView data={Route.useLoaderData()} />,
});
