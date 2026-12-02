import { createFileRoute } from "@tanstack/react-router";
import { SeasonalPageView, loadSeasonalPage, seasonalHead } from "@/components/SeasonalPage";

export const Route = createFileRoute("/valentines-day-in-hull")({
  loader: () => loadSeasonalPage("valentines-day-in-hull"),
  head: ({ loaderData }) => seasonalHead(loaderData),
  component: () => <SeasonalPageView data={Route.useLoaderData()} />,
});
