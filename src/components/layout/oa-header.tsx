"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useRef } from "react";
import { OAMiniLogo } from "@/components/oa-mini-logo";
import { useAppState, useRepositoryQuery } from "@/features/app-state/app-state-provider";
import { ProfileAvatar } from "@/features/members/profile-avatar";
import type { OARepository } from "@/lib/repositories";

export interface OAHeaderProps {
  contextLabel?: string;
  isAdmin?: boolean;
}

export function OAHeader({ contextLabel, isAdmin = false }: OAHeaderProps) {
  const pathname = usePathname();
  const { currentUserId } = useAppState();
  const currentUserQuery = useCallback(
    (repository: OARepository) => currentUserId
      ? repository.getUserById(currentUserId)
      : Promise.resolve(null),
    [currentUserId],
  );
  const { data: currentUser } = useRepositoryQuery(currentUserQuery, [currentUserId]);
  const showAdmin = isAdmin || (currentUser?.id === currentUserId && currentUser.status === "ADMIN");

  return (
    <header className="oa-header sticky top-0 z-40 border-b border-[var(--oa-line)] bg-[var(--oa-paper)]">
      <div className="oa-mobile-header">
        <Link href="/my" className="oa-mobile-header__my" aria-label="MY 프로필">
          {currentUserId ? <HeaderProfileAvatar key={currentUserId} userId={currentUserId} /> : <ProfileAvatar />}
        </Link>
        <OAMiniLogo className="h-3 w-6" aria-hidden="true" />
        <div className="oa-mobile-header__actions">
          <Link href="/gatherings/propose" className="oa-mobile-header__propose oa-pressable" aria-label="모임 제안" aria-current={pathname === "/gatherings/propose" ? "page" : undefined}>
            <span aria-hidden="true">+</span>
          </Link>
          <NotificationsLink pathname={pathname} />
        </div>
      </div>
      <div className="mx-auto hidden h-full w-full max-w-[1336px] items-center justify-end gap-6 px-[var(--oa-page-gutter)] lg:flex">
        {contextLabel ? (
          <span className="ml-auto font-mono text-[length:var(--oa-type-meta)] tracking-[var(--oa-tracking-meta)] text-[var(--oa-secondary)]">
            OA / {contextLabel}
          </span>
        ) : null}
        <NotificationsLink pathname={pathname} />
        <OASiteMenu showAdmin={showAdmin} signedIn={Boolean(currentUserId)} />
      </div>
    </header>
  );
}

function NotificationsLink({ pathname }: { pathname: string }) {
  return pathname === "/my" ? (
    <Suspense fallback={<NotificationAnchor />}>
      <MyNotificationAnchor />
    </Suspense>
  ) : <NotificationAnchor />;
}

function MyNotificationAnchor() {
  const searchParams = useSearchParams();
  return <NotificationAnchor active={searchParams.get("view") === "updates"} />;
}

function NotificationAnchor({ active }: { active?: boolean }) {
  return (
    <Link href="/my?view=updates" aria-label="알림" aria-current={active ? "page" : undefined} className="oa-header-notifications">
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path d="M7.5 15.5a2.5 2.5 0 0 0 5 0M4 13.5h12l-1.5-2.25V8a4.5 4.5 0 0 0-9 0v3.25L4 13.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    </Link>
  );
}

function HeaderProfileAvatar({ userId }: { userId: string }) {
  const query = useCallback((repository: OARepository) => repository.getProfileImage(userId), [userId]);
  const { data } = useRepositoryQuery(query, [userId]);
  return <ProfileAvatar imageUrl={data} />;
}

export function OASiteMenu({ showAdmin = false, signedIn }: { showAdmin?: boolean; signedIn: boolean }) {
  const router = useRouter();
  const { signOut } = useAppState();
  const menuRef = useRef<HTMLDetailsElement>(null);

  function closeMenu() {
    if (menuRef.current) menuRef.current.open = false;
  }

  async function logout() {
    closeMenu();
    await signOut();
    router.push("/login");
  }

  return (
        <details className="relative" ref={menuRef}>
          <summary className="oa-pressable flex min-h-11 min-w-11 list-none items-center justify-end text-[length:var(--oa-type-label)] font-bold tracking-[var(--oa-tracking-label)] [&::-webkit-details-marker]:hidden" aria-label="Open site menu">
            MENU
          </summary>
          <nav
            className="absolute right-0 top-[calc(100%+9px)] flex w-[min(280px,calc(100vw-40px))] flex-col border border-[var(--oa-ink)] bg-[var(--oa-paper)]"
            aria-label="Secondary navigation"
          >
            <Link className="flex min-h-13 items-center justify-between border-b border-[var(--oa-line)] px-4 text-[length:var(--oa-type-label)] font-bold tracking-[var(--oa-tracking-label)] no-underline hover:bg-[var(--oa-surface)]" href="/members" onNavigate={closeMenu}>
              MEMBERS <span aria-hidden="true">→</span>
            </Link>
            <Link className="flex min-h-13 items-center justify-between border-b border-[var(--oa-line)] px-4 text-[length:var(--oa-type-label)] font-bold tracking-[var(--oa-tracking-label)] no-underline hover:bg-[var(--oa-surface)]" href="/about" onNavigate={closeMenu}>
              ABOUT <span aria-hidden="true">→</span>
            </Link>
            {showAdmin ? (
              <Link className="flex min-h-13 items-center justify-between border-b border-[var(--oa-line)] px-4 text-[length:var(--oa-type-label)] font-bold tracking-[var(--oa-tracking-label)] no-underline hover:bg-[var(--oa-surface)]" href="/admin" onNavigate={closeMenu}>
                ADMIN <span aria-hidden="true">→</span>
              </Link>
            ) : null}
            {signedIn ? (
              <button className="oa-pressable flex min-h-13 items-center justify-between border-0 bg-transparent px-4 text-left text-[length:var(--oa-type-label)] font-bold tracking-[var(--oa-tracking-label)] text-[var(--oa-ink)] hover:bg-[var(--oa-surface)]" type="button" onClick={() => void logout()}>
                LOGOUT <span aria-hidden="true">→</span>
              </button>
            ) : (
              <Link className="flex min-h-13 items-center justify-between px-4 text-[length:var(--oa-type-label)] font-bold tracking-[var(--oa-tracking-label)] no-underline hover:bg-[var(--oa-surface)]" href="/login">
                LOGIN <span aria-hidden="true">→</span>
              </Link>
            )}
          </nav>
        </details>
  );
}
