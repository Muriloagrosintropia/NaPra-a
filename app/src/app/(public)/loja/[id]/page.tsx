import { Suspense } from "react";
import LojaContent from "./loja-content";

export const instant = false;

export default async function LojaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="animate-spin h-6 w-6 border-2 border-green-600 border-t-transparent rounded-full" />
        </div>
      }
    >
      <LojaContent id={id} />
    </Suspense>
  );
}
