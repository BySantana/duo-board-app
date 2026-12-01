import { useQueryClient } from "@tanstack/react-query";
import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNetwork } from "@/lib/network";

/** Banner persistente para erro de rede/CORS (status 0). */
export function NetworkBanner() {
  const offline = useNetwork((s) => s.offline);
  const queryClient = useQueryClient();
  if (!offline) return null;

  return (
    <div
      role="alert"
      className="flex items-center gap-3 border-danger/40 border-b bg-danger/10 px-4 py-2 text-sm"
    >
      <WifiOff className="size-4 shrink-0 text-danger" aria-hidden />
      <span className="flex-1">Sem conexão com o servidor</span>
      <Button
        size="sm"
        variant="outline"
        onClick={() => queryClient.refetchQueries({ type: "active" })}
      >
        Tentar de novo
      </Button>
    </div>
  );
}
