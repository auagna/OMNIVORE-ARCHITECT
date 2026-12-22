import { redirect } from "next/navigation";

// Keep bookmarked dates and login return links working after the move to Explore.
export default async function CalendarPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const search = await searchParams;
  const params = new URLSearchParams({ view: "calendar" });
  for (const key of ["month", "date", "scope", "type", "category"]) {
    const value = search[key];
    if (typeof value === "string") params.set(key, value);
  }
  redirect(`/programs?${params}`);
}
