import { Nav } from "@/components/nav";
import { CheckCadastro } from "@/components/check-cadastro";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <Nav />
      <main className="max-w-lg mx-auto px-4 py-6">
        <CheckCadastro>{children}</CheckCadastro>
      </main>
    </div>
  );
}
