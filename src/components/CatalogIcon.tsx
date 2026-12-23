import { useState } from "react";
import type { LucideIcon } from "lucide-react";

type CatalogIconName = "clientes" | "servicos" | "produtos";

interface CatalogIconProps {
  name: CatalogIconName;
  fallback: LucideIcon;
  className: string;
}

export default function CatalogIcon({
  name,
  fallback: Fallback,
  className,
}: CatalogIconProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <Fallback className={className} aria-hidden="true" />;
  }

  return (
    <img
      alt=""
      aria-hidden="true"
      className={className}
      onError={() => setFailed(true)}
      src={`/icons/${name}.png`}
    />
  );
}
