"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function TopNav() {
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/auth");
    router.refresh();
  };

  // Hide nav on auth screen.
  if (pathname?.startsWith("/auth")) return null;

  return (
    <nav className="relative z-30 flex items-center justify-between border-b border-gray-200 bg-white px-4 py-2">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-gray-300 text-gray-700 hover:border-terrain-500 hover:text-terrain-700 md:hidden"
          aria-label={menuOpen ? "Menü schliessen" : "Menü öffnen"}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <CloseIcon /> : <BurgerIcon />}
        </button>
        <Link href="/" className="text-lg font-semibold text-terrain-900">
          Wandere
        </Link>
        <div className="hidden items-center gap-4 md:flex">
          <NavLink href="/" active={pathname === "/"}>
            Meine Routen
          </NavLink>
          <NavLink href="/explore" active={pathname?.startsWith("/explore")}>
            Entdecken
          </NavLink>
          <NavLink href="/events" active={pathname?.startsWith("/events")}>
            Events
          </NavLink>
          <NavLink href="/upload" active={pathname === "/upload"}>
            Hochladen
          </NavLink>
        </div>
      </div>
      <div className="flex items-center gap-3 text-xs text-gray-600">
        {email && <span className="hidden sm:inline">{email}</span>}
        <button
          onClick={handleSignOut}
          className="rounded-md border border-gray-300 px-2 py-1 hover:border-terrain-500 hover:text-terrain-700"
        >
          Abmelden
        </button>
      </div>

      {menuOpen && (
        <button
          type="button"
          aria-label="Menü schliessen"
          className="fixed inset-0 z-30 bg-black/30 md:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        className={[
          "fixed left-0 top-0 z-40 h-screen w-72 max-w-[85vw] border-r border-gray-200 bg-white p-4 shadow-xl transition-transform duration-200 md:hidden",
          menuOpen ? "translate-x-0" : "-translate-x-full",
        ].join(" ")}
        aria-hidden={!menuOpen}
      >
        <div className="mb-4 flex items-center justify-between">
          <span className="text-lg font-semibold text-terrain-900">Menü</span>
          <button
            type="button"
            onClick={() => setMenuOpen(false)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-gray-300 text-gray-700"
            aria-label="Menü schliessen"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="flex flex-col gap-1">
          <MobileNavLink href="/" active={pathname === "/"}>
            Meine Routen
          </MobileNavLink>
          <MobileNavLink href="/explore" active={pathname?.startsWith("/explore")}>
            Entdecken
          </MobileNavLink>
          <MobileNavLink href="/events" active={pathname?.startsWith("/events")}>
            Events
          </MobileNavLink>
          <MobileNavLink href="/upload" active={pathname === "/upload"}>
            Hochladen
          </MobileNavLink>
        </div>
        {email && (
          <p className="mt-4 truncate text-xs text-gray-500" title={email}>
            {email}
          </p>
        )}
      </aside>
    </nav>
  );
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean | undefined;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`text-sm ${active ? "font-medium text-terrain-900" : "text-gray-600 hover:text-terrain-700"}`}
    >
      {children}
    </Link>
  );
}

function MobileNavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean | undefined;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={[
        "rounded-md px-3 py-2 text-sm transition-colors",
        active
          ? "bg-terrain-100 font-medium text-terrain-900"
          : "text-gray-700 hover:bg-gray-50 hover:text-terrain-700",
      ].join(" ")}
    >
      {children}
    </Link>
  );
}

function BurgerIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
