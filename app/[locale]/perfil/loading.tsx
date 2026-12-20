// Esqueleto del perfil: misma silueta que la cabecera, estadísticas, XP e insignias.
import { ProfileSkeleton } from "@/components/skeletons";

export default function ProfileLoading() {
  return (
    <main className="relative min-h-screen bg-zinc-950 px-4 py-12 overflow-x-clip" aria-busy>
      <div className="mx-auto max-w-2xl">
        <ProfileSkeleton />
      </div>
    </main>
  );
}
