import { MonitorSmartphone } from "lucide-react";
import { Card, CardContent } from "@/components/atoms/card";
import { CardHeading } from "@/components/molecules/card-heading";
import { DisconnectSessionsButton } from "@/components/molecules/disconnect-sessions-button";

/** Autres connexions ouvertes sur le compte, et leur fermeture. */
export function SessionsCard({ otherSessionCount }: { otherSessionCount: number }) {
  return (
    <Card>
      <CardHeading
        icon={<MonitorSmartphone />}
        title="Sessions"
        description={
          otherSessionCount === 0
            ? "Aucune autre session ouverte : seule celle-ci est active."
            : `Autres sessions ouvertes\u00a0: ${otherSessionCount}. Chaque navigateur connecté en compte une.`
        }
      />
      {otherSessionCount > 0 ? (
        <CardContent className="flex">
          <DisconnectSessionsButton />
        </CardContent>
      ) : null}
    </Card>
  );
}
