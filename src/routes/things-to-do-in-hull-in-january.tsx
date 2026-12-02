import { createFileRoute } from "@tanstack/react-router";
import { SeasonalPageView, loadSeasonalPage, seasonalHead } from "@/components/SeasonalPage";

export const Route = createFileRoute("/things-to-do-in-hull-in-january")({
  loader: () => loadSeasonalPage("things-to-do-in-hull-in-january"),
  head: ({ loaderData }) => seasonalHead(loaderData),
  component: () => <SeasonalPageView data={Route.useLoaderData()} />,
});
