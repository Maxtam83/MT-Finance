import { RoleBadge } from "@/components/atoms/role-badge";
import type { Role } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

interface AccountIdentityProps {
  email: string;
  role: Role;
  className?: string;
}

/** Compte connecté : adresse, tronquée si la place manque, et rôle. */
export function AccountIdentity({ email, role, className }: AccountIdentityProps) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      <p className="truncate" title={email}>
        {email}
      </p>
      <RoleBadge role={role} />
    </div>
  );
}
