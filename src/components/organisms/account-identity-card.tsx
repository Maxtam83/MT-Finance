import { UserRound } from "lucide-react";
import { Card, CardContent } from "@/components/atoms/card";
import { AccountIdentity } from "@/components/molecules/account-identity";
import { CardHeading } from "@/components/molecules/card-heading";
import type { Role } from "@/lib/auth/roles";

interface AccountIdentityCardProps {
  email: string;
  role: Role;
  className?: string;
}

/** Compte connecté, pour les écrans sans menu latéral. */
export function AccountIdentityCard({ email, role, className }: AccountIdentityCardProps) {
  return (
    <Card className={className}>
      <CardHeading icon={<UserRound />} title="Compte" description="Compte actuellement connecté." />
      <CardContent>
        {/* La pastille passe à la ligne plutôt que de tronquer l'adresse sur petit écran. */}
        <AccountIdentity email={email} role={role} className="flex-wrap" />
      </CardContent>
    </Card>
  );
}
