"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Route } from "next";
import type { ReactNode } from "react";

interface NavigationItem {
  href: Route;
  label: string;
  icon: ReactNode;
}

const iconClass = "h-[17px] w-[17px]";
const items: NavigationItem[] = [
  {
    href: "/",
    label: "홈",
    icon: <svg className={iconClass} viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M2.5 9.25 10 2.5l7.5 6.75V17.5h-5v-5h-5v5h-5V9.25Z" stroke="currentColor" /></svg>,
  },
  {
    href: "/calendar",
    label: "캘린더",
    icon: <svg className={iconClass} viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 5h14v12H3V5Zm0 4h14M6 2.5V7M14 2.5V7" stroke="currentColor" /></svg>,
  },
  {
    href: "/programs",
    label: "탐색",
    icon: <svg className={iconClass} viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 3h14v14H3V3Zm0 5h14M8 8v9" stroke="currentColor" /></svg>,
  },
];

function activePath(pathname: string, href: string) {
  const routePath = href.split(/[?#]/, 1)[0];
  if (routePath === "/") return pathname === "/";
  if (routePath === "/programs") return pathname === "/programs" || pathname.startsWith("/program/");
  return pathname === routePath || pathname.startsWith(routePath + "/");
}

export function BottomNavigation() {
  const pathname = usePathname();
  return (
    <div className="oa-mobile-dock">
      <nav className="oa-mobile-navigation" aria-label="Primary navigation">
        {items.map((item) => (
          <Link
            className="oa-mobile-navigation__link"
            href={item.href}
            key={item.href}
            aria-current={activePath(pathname, item.href) ? "page" : undefined}
          >
            {item.icon}<span>{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
