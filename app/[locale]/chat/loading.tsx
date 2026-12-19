// Archivo: app/[locale]/chat/loading.tsx
// Skeleton de la bandeja del chat.
export default function ChatLoading() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-16" aria-busy>
      <div className="mx-auto max-w-3xl">
        <div className="skeleton h-9 w-48 max-w-full rounded-lg" />
        <div className="skeleton mt-3 h-5 w-80 max-w-full rounded-lg" />
        <div className="mt-8 flex gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skeleton h-14 w-14 rounded-full" />
          ))}
        </div>
        <div className="mt-10 space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-16 rounded-card" />
          ))}
        </div>
      </div>
    </main>
  );
}
