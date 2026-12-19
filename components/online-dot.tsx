// Archivo: components/online-dot.tsx
// Indicador de presencia: punto verde (en línea) o gris (desconectado),
// pensado para superponerse a la esquina de un <Avatar>. Server-safe.

export function OnlineDot({
  online,
  label,
  size = 12,
  className = "",
}: {
  online: boolean;
  /** Texto accesible ya traducido ("En línea" / "Desconectado"). */
  label: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 rounded-full border-2 border-zinc-950 ${
        online ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]" : "bg-zinc-600"
      } ${className}`}
    />
  );
}

/** Avatar + punto de presencia en la esquina inferior derecha. */
export function WithOnlineDot({
  online,
  label,
  children,
  dotSize = 12,
}: {
  online: boolean;
  label: string;
  children: React.ReactNode;
  dotSize?: number;
}) {
  return (
    <span className="relative inline-flex shrink-0">
      {children}
      <OnlineDot online={online} label={label} size={dotSize} className="absolute -bottom-0.5 -right-0.5" />
    </span>
  );
}
