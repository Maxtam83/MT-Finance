import { Badge } from "@/components/atoms/badge";
import type { Role } from "@/lib/auth/roles";

/** Pastille du rôle, mise en avant pour l'administrateur. */
export function RoleBadge({ role }: { role: Role }) {
  return (
    <Badge variant={role === "ADMIN" ? "default" : "secondary"} className="h-5 px-2 text-[0.65rem]">
      {role}
    </Badge>
  );
}
