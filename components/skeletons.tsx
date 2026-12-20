// Archivo: components/skeletons.tsx
// Esqueletos de carga con la misma silueta que las tarjetas reales (ticket de
// evento, banner con mapa de spot, banner de grupo, actividad) y que la
// cabecera de detalle de evento. El marco es estático (borde zinc, como la
// tarjeta) y solo los bloques internos llevan el barrido ámbar (.skeleton),
// así la página "aparece" en su sitio en vez de saltar al cargar.

/** Bloque con barrido. `className` fija tamaño y radio. */
function Bone({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} />;
}

const FRAME = "overflow-hidden rounded-card border border-zinc-800 bg-zinc-900/40";

export function PageHeaderSkeleton({ withAction = false }: { withAction?: boolean }) {
  return (
    <div className="mb-8">
      <div className="flex items-start justify-between gap-4">
        <Bone className="h-11 w-72 max-w-[70%] rounded-lg" />
        {withAction && <Bone className="h-9 w-32 shrink-0 rounded-lg" />}
      </div>
      <Bone className="mt-3 h-5 w-96 max-w-full rounded-lg" />
    </div>
  );
}

export function EventCardSkeleton() {
  return (
    <div className={`${FRAME} flex`}>
      <div className="flex w-[4.5rem] shrink-0 flex-col items-center justify-center gap-2 border-r border-dashed border-zinc-800 py-5 sm:w-24">
        <Bone className="h-3 w-8 rounded" />
        <Bone className="h-10 w-10 rounded-lg" />
        <Bone className="h-3 w-9 rounded" />
      </div>
      <div className="min-w-0 flex-1 p-4 pl-5 sm:p-5 sm:pl-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex gap-1.5">
            <Bone className="h-5 w-16 rounded-full" />
            <Bone className="h-5 w-20 rounded-full" />
          </div>
          <Bone className="h-5 w-24 rounded-full" />
        </div>
        <Bone className="mt-3 h-6 w-3/4 rounded-lg" />
        <div className="mt-4 flex items-center justify-between gap-4 border-t border-zinc-800/80 pt-3.5">
          <div className="flex items-center gap-2">
            <div className="flex -space-x-2">
              {[0, 1, 2].map((i) => (
                <Bone key={i} className="h-6 w-6 rounded-full ring-2 ring-zinc-900" />
              ))}
            </div>
            <Bone className="h-4 w-20 rounded" />
          </div>
          <div className="flex items-center gap-2">
            <Bone className="h-3 w-16 rounded" />
            <Bone className="h-8 w-8 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function SpotCardSkeleton() {
  return (
    <div className={`${FRAME} flex h-full flex-col`}>
      <div className="relative h-36">
        <Bone className="absolute inset-0" />
        <div className="absolute inset-x-3 top-3 flex justify-between">
          <div className="h-6 w-28 rounded-full bg-zinc-950/60" />
          <div className="h-6 w-12 rounded-full bg-zinc-950/60" />
        </div>
      </div>
      <div className="flex flex-1 flex-col px-5 pb-5 pt-4">
        <Bone className="h-6 w-2/3 rounded-lg" />
        <Bone className="mt-2 h-4 w-1/3 rounded" />
        <div className="mt-4 flex gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <Bone key={i} className="h-1.5 flex-1 rounded-full" />
          ))}
        </div>
        <Bone className="mt-4 h-4 w-full rounded" />
        <Bone className="mt-2 h-4 w-4/5 rounded" />
        <Bone className="mt-5 h-10 w-full rounded-xl" />
        <div className="mt-3 flex gap-2">
          <Bone className="h-9 flex-1 rounded-lg" />
          <Bone className="h-9 w-28 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function GroupCardSkeleton() {
  return (
    <div className={`${FRAME} flex h-full flex-col`}>
      <Bone className="h-24" />
      <div className="flex flex-1 flex-col px-5 pb-4">
        <div className="-mt-8 h-16 w-16 rounded-2xl border-2 border-zinc-800 bg-zinc-950" />
        <Bone className="mt-3 h-6 w-2/3 rounded-lg" />
        <Bone className="mt-2 h-4 w-1/3 rounded" />
        <Bone className="mt-3 h-4 w-full rounded" />
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Bone className="h-11 rounded-xl" />
          <Bone className="h-11 rounded-xl" />
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-zinc-800/80 pt-3">
          <Bone className="h-4 w-20 rounded" />
          <Bone className="h-7 w-7 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function ActivityCardSkeleton({ featured = false, withAuthor = false }: { featured?: boolean; withAuthor?: boolean }) {
  return (
    <div className={`${FRAME} ${featured ? "p-6" : "p-5"}`}>
      {withAuthor ? (
        <div className="flex items-center gap-3">
          <Bone className="h-11 w-11 rounded-full" />
          <div className="flex-1">
            <Bone className="h-4 w-32 rounded" />
            <Bone className="mt-1.5 h-3 w-20 rounded" />
          </div>
          <Bone className="h-5 w-24 rounded-full" />
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <Bone className="h-4 w-36 rounded" />
          <div className="flex gap-2">
            <Bone className="h-5 w-24 rounded-full" />
            <Bone className="h-6 w-6 rounded-full" />
          </div>
        </div>
      )}
      <div className="mt-5 flex items-end justify-between gap-3">
        <Bone className={`${featured ? "h-16 w-48" : "h-12 w-36"} rounded-lg`} />
        <Bone className="h-5 w-20 rounded-full" />
      </div>
      {!withAuthor && <Bone className="mt-3 h-1 w-full rounded-full" />}
      <Bone className="mt-4 h-14 w-full rounded-xl" />
      {withAuthor && (
        <div className="mt-4 flex items-center justify-between border-t border-zinc-800/80 pt-3">
          <Bone className="h-7 w-24 rounded-full" />
          <Bone className="h-4 w-24 rounded" />
        </div>
      )}
    </div>
  );
}

/** Cabecera tipo ticket + panel "¿Vienes?" + secciones del detalle de evento. */
export function EventDetailSkeleton() {
  return (
    <>
      <Bone className="h-8 w-40 rounded-full" />
      <div className="mt-5 flex flex-col overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/40 sm:flex-row">
        <div className="flex items-center justify-between gap-4 border-b border-dashed border-zinc-800 px-5 py-4 sm:w-36 sm:flex-col sm:justify-center sm:border-b-0 sm:border-r sm:py-6">
          <div className="flex items-center gap-3 sm:flex-col">
            <Bone className="h-3 w-10 rounded" />
            <Bone className="h-14 w-16 rounded-lg" />
            <Bone className="h-3 w-10 rounded" />
          </div>
          <Bone className="h-7 w-20 rounded-full" />
        </div>
        <div className="flex-1 p-5 sm:p-6">
          <div className="flex gap-1.5">
            <Bone className="h-5 w-20 rounded-full" />
            <Bone className="h-5 w-28 rounded-full" />
          </div>
          <Bone className="mt-4 h-10 w-5/6 rounded-lg" />
          <Bone className="mt-2 h-10 w-1/2 rounded-lg" />
          <div className="mt-4 flex gap-2">
            <Bone className="h-7 w-36 rounded-full" />
            <Bone className="h-7 w-20 rounded-full" />
          </div>
          <div className="mt-5 flex items-center gap-2.5 border-t border-zinc-800/80 pt-4">
            <Bone className="h-10 w-10 rounded-full" />
            <div>
              <Bone className="h-3 w-14 rounded" />
              <Bone className="mt-1.5 h-4 w-28 rounded" />
            </div>
          </div>
        </div>
      </div>
      <div className={`${FRAME} mt-6 p-5`}>
        <div className="flex items-center justify-between">
          <Bone className="h-7 w-32 rounded-lg" />
          <Bone className="h-6 w-28 rounded-full" />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <Bone key={i} className="h-[4.5rem] rounded-xl" />
          ))}
        </div>
      </div>
      <Bone className="mt-10 h-4 w-40 rounded" />
      <div className={`${FRAME} mt-3`}>
        <Bone className="h-44" />
        <div className="p-5">
          <Bone className="h-5 w-1/2 rounded" />
          <Bone className="mt-2 h-4 w-1/3 rounded" />
        </div>
      </div>
    </>
  );
}

/** Detalle genérico (grupo, actividad): cabecera + bloques. */
export function DetailSkeleton() {
  return (
    <>
      <Bone className="h-8 w-40 rounded-full" />
      <Bone className="mt-6 h-12 w-3/4 rounded-lg" />
      <Bone className="mt-3 h-5 w-1/2 rounded-lg" />
      <Bone className="mt-8 h-40 w-full rounded-card" />
      <div className="mt-6 grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <Bone key={i} className="h-20 rounded-card" />
        ))}
      </div>
      <Bone className="mt-8 h-4 w-40 rounded" />
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Bone key={i} className="h-12 rounded-xl" />
        ))}
      </div>
    </>
  );
}

/** Formularios (crear/editar evento, crear grupo, nueva actividad). */
export function FormSkeleton({ fields = 5 }: { fields?: number }) {
  return (
    <>
      <Bone className="h-11 w-64 max-w-[80%] rounded-lg" />
      <Bone className="mt-3 h-5 w-80 max-w-full rounded-lg" />
      <div className={`${FRAME} mt-8 space-y-5 p-5`}>
        {Array.from({ length: fields }).map((_, i) => (
          <div key={i}>
            <Bone className="h-4 w-28 rounded" />
            <Bone className="mt-2 h-10 w-full rounded-lg" />
          </div>
        ))}
        <Bone className="h-11 w-full rounded-lg" />
      </div>
    </>
  );
}
