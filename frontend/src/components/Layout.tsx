import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  FileText,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Settings,
  X,
} from "lucide-react";
import { Logo, cn } from "./UI";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/chat", label: "Chat", icon: MessageSquare },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-app">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-app bg-panel/90 backdrop-blur-2xl transition-transform duration-300 lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-app px-5">
          <Logo />
          <button
            className="icon-btn lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-secondary">
            Workspace
          </p>
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                  isActive
                    ? "bg-gradient-to-r from-violet-500/15 to-blue-500/10 text-primary ring-1 ring-inset ring-violet-500/25"
                    : "text-secondary hover:bg-black/5 hover:text-primary"
                )
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-app p-4">
          <div className="rounded-xl bg-gradient-to-br from-violet-500/10 to-blue-500/10 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <FileText className="h-4 w-4 text-violet-400" />
              RAG pipeline active
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-secondary">
              Upload a PDF to start asking grounded questions.
            </p>
            <a
              href="/dashboard"
              className="mt-2 inline-flex text-[11px] font-semibold text-violet-400 hover:underline"
            >
              Upload document
            </a>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-blue-500 text-sm font-bold text-white">
              SK
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-primary">Shukla Krishna</div>
              <div className="truncate text-[11px] text-secondary">B.Tech CSE (AI)</div>
            </div>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-app bg-app/85 px-4 backdrop-blur-xl lg:hidden">
          <Logo />
          <button
            className="icon-btn"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>

        <footer className="mx-auto max-w-7xl px-4 pb-8 text-[11px] text-secondary lg:px-8">
          DocuMind AI · local-first PDF intelligence · {new Date().getFullYear()}
        </footer>
      </div>
    </div>
  );
}
