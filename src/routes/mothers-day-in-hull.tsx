import { createFileRoute } from "@tanstack/react-router";
import { SeasonalPageView, loadSeasonalPage, seasonalHead } from "@/components/SeasonalPage";

export const Route = createFileRoute("/mothers-day-in-hull")({
  loader: () => loadSeasonalPage("mothers-day-in-hull"),
  head: ({ loaderData }) => seasonalHead(loaderData),
  component: () => <SeasonalPageView data={Route.useLoaderData()} />,
});
