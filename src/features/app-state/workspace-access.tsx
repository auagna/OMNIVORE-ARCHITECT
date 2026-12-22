"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Fragment, type ReactNode } from "react";
import { EmptyState } from "@/components/feedback";
import { OAParticleWordmark } from "@/components/ui";
import { QueryLoading } from "@/features/programs/views/query-state";
import { browseTitle } from "@/lib/auth/browse-destination";
import { useAppState } from "./app-state-provider";

function BrowseLogin({ path, title }: { path: string; title: string }) {
  const search = useSearchParams().toString();
  const next = search ? `${path}?${search}` : path;
  return (
    <main className="oa-page oa-page--browsing">
      <header className="oa-page-head">
        <p className="oa-overline">OA / {title}</p>
        {path === "/" ? <OAParticleWordmark /> : <h1 className="oa-page-title oa-page-title--system">{title}</h1>}
      </header>
      <EmptyState
        title="LOGIN REQUIRED"
        description={path === "/members" ? "로그인하면 멤버를 확인할 수 있습니다." : "로그인하면 프로그램과 일정을 확인할 수 있습니다."}
        action={<Link className="oa-label" href={{ pathname: "/login", query: { next } }}>LOGIN →</Link>}
      />
    </main>
  );
}

// The hosted workspace requires a verified account before its Data API accepts
// requests. Don't mount query hooks while the session is unknown or absent.
export function WorkspaceAccess({ children }: { children: ReactNode }) {
  const { mode, sessionLoading, currentUserId } = useAppState();
  const path = usePathname();
  const title = browseTitle(path);
  if (mode !== "supabase" || !title) return children;
  if (sessionLoading) {
    return <main className="oa-page"><QueryLoading label="로그인 상태를 확인하고 있습니다." /></main>;
  }
  if (!currentUserId) return <BrowseLogin path={path} title={title} />;
  return <Fragment key={currentUserId}>{children}</Fragment>;
}
