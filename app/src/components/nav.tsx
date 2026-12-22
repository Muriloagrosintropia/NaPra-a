"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";

const links = [
  { href: "/lojas", label: "Lojas" },
  { href: "/cupons", label: "Meus cupons" },
  { href: "/resgatar", label: "Resgatar" },
];

export function Nav() {
  const path = usePathname();
  const router = useRouter();
  const supabase = createClient();

  async function sair() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <nav className="bg-white border-b sticky top-0 z-10">
      <div className="max-w-lg mx-auto flex items-center justify-between px-4 h-14">
        <Link href="/">
          <Image src="/logo.svg" alt="NaPraça" width={120} height={30} />
        </Link>
        <div className="flex items-center gap-4 text-sm">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`${
                path === l.href
                  ? "text-green-700 font-medium"
                  : "text-gray-500 hover:text-gray-900"
              } transition`}
            >
              {l.label}
            </Link>
          ))}
          <button onClick={sair} className="text-gray-400 hover:text-red-500 transition">
            Sair
          </button>
        </div>
      </div>
    </nav>
  );
}
