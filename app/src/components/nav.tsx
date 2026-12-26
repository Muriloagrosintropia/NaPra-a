"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import { useEffect, useState } from "react";

const linksCliente = [
  { href: "/lojas", label: "Lojas" },
  { href: "/cupons", label: "Meus cupons" },
  { href: "/resgatar", label: "Resgatar" },
  { href: "/premium", label: "Premium" },
  { href: "/agrofloresta", label: "Mudas" },
];

const linksAnunciante = [
  { href: "/painel", label: "Painel" },
  { href: "/painel/produtos", label: "Produtos" },
];

export function Nav() {
  const path = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [ehAnunciante, setEhAnunciante] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        supabase
          .from("anunciante")
          .select("id")
          .eq("auth_user_id", data.user.id)
          .maybeSingle()
          .then(({ data: anunciante }) => {
            if (anunciante) setEhAnunciante(true);
          });
      }
    });
  }, []);

  async function sair() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const isPainel = path?.startsWith("/painel");
  const links = isPainel ? linksAnunciante : linksCliente;

  return (
    <nav className="bg-white border-b sticky top-0 z-10">
      <div className="max-w-lg mx-auto flex items-center justify-between px-4 h-14">
        <Link href="/">
          <Image src="/brand/napraca-logo-horizontal.svg" alt="NaPraça" width={130} height={36} />
        </Link>
        <div className="flex items-center gap-3 text-sm">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`${
                path === l.href || (l.href !== "/painel" && path?.startsWith(l.href))
                  ? "text-green-700 font-medium"
                  : "text-gray-500 hover:text-gray-900"
              } transition`}
            >
              {l.label}
            </Link>
          ))}
          {ehAnunciante && !isPainel && (
            <Link href="/painel" className="text-amber-600 hover:text-amber-700 font-medium transition">
              Painel
            </Link>
          )}
          {isPainel && (
            <Link href="/lojas" className="text-gray-500 hover:text-gray-900 transition">
              Lojas
            </Link>
          )}
          <Link
            href="/ajuda"
            className={`${path === "/ajuda" ? "text-green-700 font-medium" : "text-gray-500 hover:text-gray-900"} transition`}
          >
            Ajuda
          </Link>
          <button onClick={sair} className="text-gray-400 hover:text-red-500 transition">
            Sair
          </button>
        </div>
      </div>
    </nav>
  );
}
