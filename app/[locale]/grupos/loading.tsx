// Archivo: app/[locale]/grupos/loading.tsx
// Skeleton de la lista de grupos: buscador y tarjetas con banner y escudo.
import { GroupCardSkeleton, PageHeaderSkeleton } from "@/components/skeletons";

export default function GruposLoading() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16" aria-busy>
      <div className="mx-auto max-w-3xl">
        <PageHeaderSkeleton withAction />
        <div className="-mt-2 mb-8 flex gap-2">
          <div className="skeleton h-10 flex-1 rounded-lg" />
          <div className="skeleton h-10 w-24 rounded-lg" />
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <li key={i}>
              <GroupCardSkeleton />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
