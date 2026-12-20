// Archivo: app/[locale]/grupos/[id]/loading.tsx
// Skeleton del detalle de grupo (antes heredaba el de la lista).
import { DetailSkeleton } from "@/components/skeletons";

export default function GrupoDetalleLoading() {
  return (
    <main className="relative min-h-screen bg-zinc-950 px-4 py-16 overflow-x-clip" aria-busy>
      <div className="mx-auto max-w-lg">
        <DetailSkeleton />
      </div>
    </main>
  );
}
