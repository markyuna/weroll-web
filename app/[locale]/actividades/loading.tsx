// Archivo: app/[locale]/actividades/loading.tsx
// Skeleton del historial de actividades: filtros y tarjetas (la primera,
// destacada, como en la página real).
import { ActivityCardSkeleton, PageHeaderSkeleton } from "@/components/skeletons";

export default function ActividadesLoading() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16" aria-busy>
      <div className="mx-auto max-w-3xl">
        <PageHeaderSkeleton withAction />
        <div className="-mt-4 mb-6 flex gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton h-8 w-24 rounded-full" />
          ))}
        </div>
        <ul className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <li key={i}>
              <ActivityCardSkeleton featured={i === 0} />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
