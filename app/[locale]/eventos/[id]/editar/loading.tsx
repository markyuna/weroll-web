// Archivo: app/[locale]/eventos/[id]/editar/loading.tsx
// Skeleton del formulario de editar randonnée (sin él heredaría el de la lista o el
// del detalle).
import { FormSkeleton } from "@/components/skeletons";

export default function EditarEventoLoading() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16" aria-busy>
      <div className="mx-auto max-w-lg">
        <FormSkeleton fields={6} />
      </div>
    </main>
  );
}
