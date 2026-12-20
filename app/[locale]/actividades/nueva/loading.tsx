// Archivo: app/[locale]/actividades/nueva/loading.tsx
// Skeleton del formulario de nueva actividad (sin él heredaría el de la lista o el
// del detalle).
import { FormSkeleton } from "@/components/skeletons";

export default function NuevaActividadLoading() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16" aria-busy>
      <div className="mx-auto max-w-2xl">
        <FormSkeleton fields={3} />
      </div>
    </main>
  );
}
