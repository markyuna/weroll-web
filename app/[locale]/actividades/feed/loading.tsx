// Archivo: app/[locale]/actividades/feed/loading.tsx
// Skeleton del feed de actividades: pestañas y tarjetas con autor y kudos.
import { ActivityCardSkeleton, PageHeaderSkeleton } from "@/components/skeletons";

export default function FeedLoading() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16" aria-busy>
      <div className="mx-auto max-w-2xl">
        <PageHeaderSkeleton />
        <div className="-mt-4 mb-6 flex gap-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="skeleton h-8 w-24 rounded-full" />
          ))}
        </div>
        <ul className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <li key={i}>
              <ActivityCardSkeleton withAuthor />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
