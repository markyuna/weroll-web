// Archivo: app/[locale]/eventos/loading.tsx
// Skeleton de la lista de randonnées: misma silueta de ticket que EventCard.
import { EventCardSkeleton, PageHeaderSkeleton } from "@/components/skeletons";

export default function EventosLoading() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16" aria-busy>
      <div className="mx-auto max-w-3xl">
        <PageHeaderSkeleton withAction />
        <ul className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <li key={i}>
              <EventCardSkeleton />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
