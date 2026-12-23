import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;

  // Páginas públicas: landing, perfil de loja, login, cadastro
  const isPublic = path === "/" || path.startsWith("/loja/") || path === "/login" || path === "/cadastro" || path.startsWith("/anunciar");

  // Não autenticado: só acessa páginas públicas
  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // Admin: só quem está na tabela administrador
  if (user && path.startsWith("/admin")) {
    const { data: admin } = await supabase
      .from("administrador")
      .select("id")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (!admin) {
      const url = request.nextUrl.clone();
      url.pathname = "/lojas";
      return NextResponse.redirect(url);
    }
  }

  // Autenticado: sai do /login — anunciante vai pro painel, cliente vai pras lojas
  if (user && path === "/login") {
    const { data: anunciante } = await supabase
      .from("anunciante")
      .select("id")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    const url = request.nextUrl.clone();
    url.pathname = anunciante ? "/painel" : "/lojas";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
