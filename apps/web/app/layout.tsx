import Link from "next/link";
import { Zap } from "lucide-react";
import "katex/dist/katex.min.css";
import "./globals.css";
import { NavLinks } from "@/components/nav-links";
import { ThemeProvider } from "@/lib/theme-context";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata = {
  title: "ZenAgent",
  description: "Agents, resources, tools, approvals, and run timelines.",
};

const THEME_INIT = `
try {
  var t = localStorage.getItem("zen-theme");
  document.documentElement.dataset.theme = (t === "light") ? "light" : "dark";
} catch(e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning data-theme="dark">
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body suppressHydrationWarning>
        <ThemeProvider>
          <div className="shell">
            <nav className="nav">
              <Link className="brand" href="/">
                <span className="brand-icon">
                  <Zap size={14} strokeWidth={2.5} />
                </span>
                ZenAgent
              </Link>
              <p className="nav-copy">Workspace</p>
              <div className="nav-links">
                <NavLinks />
              </div>
              <div className="nav-footer">
                <div className="nav-status">
                  <span className="live-dot" />
                  All systems online
                </div>
                <ThemeToggle />
              </div>
            </nav>
            <main className="main">
              <div className="main-inner">{children}</div>
            </main>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
