import { createFileRoute } from "@tanstack/react-router";
import { SeasonalPageView, loadSeasonalPage, seasonalHead } from "@/components/SeasonalPage";

export const Route = createFileRoute("/easter-in-hull")({
  loader: () => loadSeasonalPage("easter-in-hull"),
  head: ({ loaderData }) => seasonalHead(loaderData),
  component: () => <SeasonalPageView data={Route.useLoaderData()} />,
});
