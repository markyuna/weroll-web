// Archivo: app/[locale]/actividades/[id]/loading.tsx
// Skeleton del detalle de actividad (antes heredaba el del historial).
import { DetailSkeleton } from "@/components/skeletons";

export default function ActividadDetalleLoading() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16" aria-busy>
      <div className="mx-auto max-w-2xl">
        <DetailSkeleton />
      </div>
    </main>
  );
}
