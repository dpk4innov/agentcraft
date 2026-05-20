"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Bot,
  Database,
  Wrench,
  Plug,
  ShieldCheck,
  GitBranch,
} from "lucide-react";

const navItems = [
  { label: "Dashboard",        href: "/",                icon: LayoutDashboard },
  { label: "Workflows",        href: "/workflows",       icon: GitBranch       },
  { label: "Agents",           href: "/agents",          icon: Bot              },
  { label: "Resources",        href: "/resources",       icon: Database         },
  { label: "Tools",            href: "/tools",           icon: Wrench           },
  { label: "MCP Integrations", href: "/mcp-integrations",icon: Plug             },
  { label: "Approvals",        href: "/approvals",       icon: ShieldCheck      },
] as const;

export function NavLinks() {
  const pathname = usePathname();

  return (
    <>
      {navItems.map(({ label, href, icon: Icon }, i) => {
        const isActive = href === "/" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            aria-current={isActive ? "page" : undefined}
            className={isActive ? "active" : undefined}
            href={href}
            key={href}
            style={{ animationDelay: `${i * 40}ms` }}
          >
            <Icon size={15} strokeWidth={isActive ? 2.2 : 1.8} />
            {label}
          </Link>
        );
      })}
    </>
  );
}
