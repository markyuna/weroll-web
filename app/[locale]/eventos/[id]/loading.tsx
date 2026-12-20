// Archivo: app/[locale]/eventos/[id]/loading.tsx
// Skeleton del detalle de evento (antes se veía el de la lista, heredado de
// eventos/loading.tsx).
import { EventDetailSkeleton } from "@/components/skeletons";

export default function EventoDetalleLoading() {
  return (
    <main className="relative min-h-screen bg-zinc-950 px-4 py-16 overflow-x-clip" aria-busy>
      <div className="relative mx-auto max-w-2xl">
        <EventDetailSkeleton />
      </div>
    </main>
  );
}
