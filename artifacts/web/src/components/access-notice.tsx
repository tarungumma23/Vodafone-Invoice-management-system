import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";

/** Shown when the current persona lacks access to a screen (API returned 403). */
export function AccessNotice({ required }: { required: string }) {
  const [, setLocation] = useLocation();
  return (
    <div className="p-8 max-w-lg mx-auto mt-12">
      <div className="border rounded-lg bg-white shadow-sm p-8 text-center space-y-3">
        <ShieldAlert className="h-10 w-10 text-primary mx-auto" />
        <h2 className="text-lg font-semibold">This screen needs a different persona</h2>
        <p className="text-sm text-muted-foreground">
          Your current persona doesn't have access to this area. Switch to{" "}
          <span className="font-semibold text-foreground">{required}</span> to view it.
        </p>
        <Button onClick={() => setLocation("/login")} className="mt-2" data-testid="button-switch-persona">
          Switch persona
        </Button>
      </div>
    </div>
  );
}
