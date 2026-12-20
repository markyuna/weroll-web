// Archivo: app/[locale]/spots/loading.tsx
// Skeleton de spots: cabecera, hueco del mapa y grid de tarjetas con banner.
import { PageHeaderSkeleton, SpotCardSkeleton } from "@/components/skeletons";

export default function SpotsLoading() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16" aria-busy>
      <div className="mx-auto max-w-3xl">
        <PageHeaderSkeleton />
        <div className="skeleton min-h-[60vh] rounded-card" />
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <li key={i}>
              <SpotCardSkeleton />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
