import Link from "next/link";

export function MyViewNavigation({ view }: { view: "schedule" | "profile" }) {
  return (
    <nav className="oa-my-view-navigation" aria-label="MY 보기">
      <Link href="/my" aria-current={view === "schedule" ? "page" : undefined}>일정</Link>
      <Link href="/my?view=profile" aria-current={view === "profile" ? "page" : undefined}>프로필</Link>
    </nav>
  );
}
