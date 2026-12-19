// Archivo: app/[locale]/chat/[id]/loading.tsx
// Skeleton de una conversación.
export default function ConversationLoading() {
  return (
    <main className="bg-zinc-950" aria-busy>
      <div className="mx-auto flex h-[calc(100dvh-5rem)] max-w-3xl flex-col px-4">
        <div className="flex items-center gap-3 border-b border-zinc-800 py-3">
          <div className="skeleton h-10 w-10 rounded-full" />
          <div className="skeleton h-5 w-40 rounded-lg" />
        </div>
        <div className="flex-1 space-y-3 py-6">
          <div className="skeleton h-10 w-2/3 rounded-2xl" />
          <div className="skeleton ml-auto h-10 w-1/2 rounded-2xl" />
          <div className="skeleton h-10 w-3/5 rounded-2xl" />
        </div>
      </div>
    </main>
  );
}
