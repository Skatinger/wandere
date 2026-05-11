"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function TopNav() {
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/auth");
    router.refresh();
  };

  // Hide nav on auth screen.
  if (pathname?.startsWith("/auth")) return null;

  return (
    <nav className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-2">
      <div className="flex items-center gap-4">
        <Link href="/" className="text-lg font-semibold text-terrain-900">
          Wandere
        </Link>
        <Link
          href="/"
          className={`text-sm ${pathname === "/" ? "text-terrain-900 font-medium" : "text-gray-600 hover:text-terrain-700"}`}
        >
          Meine Routen
        </Link>
        <Link
          href="/explore"
          className={`text-sm ${pathname?.startsWith("/explore") ? "text-terrain-900 font-medium" : "text-gray-600 hover:text-terrain-700"}`}
        >
          Entdecken
        </Link>
        <Link
          href="/upload"
          className={`text-sm ${pathname === "/upload" ? "text-terrain-900 font-medium" : "text-gray-600 hover:text-terrain-700"}`}
        >
          Hochladen
        </Link>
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
    </nav>
  );
}
