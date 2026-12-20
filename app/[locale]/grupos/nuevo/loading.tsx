// Archivo: app/[locale]/grupos/nuevo/loading.tsx
// Skeleton del formulario de crear grupo (sin él heredaría el de la lista o el
// del detalle).
import { FormSkeleton } from "@/components/skeletons";

export default function NuevoGrupoLoading() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16" aria-busy>
      <div className="mx-auto max-w-lg">
        <FormSkeleton fields={4} />
      </div>
    </main>
  );
}
