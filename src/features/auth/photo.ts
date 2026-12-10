import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getPhoto } from "@/api/endpoints/members";
import { keys } from "@/api/keys";

/**
 * Foto de um membro como URL de objeto. A rota exige token, então não dá para usar o
 * `photoUrl` direto num `<img src>` (API.md › GET /members/{id}/photo). O `photoUrl` muda a
 * cada foto nova, então o cache nunca precisa ser invalidado. Sem foto ou com erro → null
 * (quem chama mostra as iniciais, sem toast).
 */
export function useMemberPhoto(photoUrl: string | null | undefined): string | null {
  const { data } = useQuery({
    queryKey: keys.photo(photoUrl ?? ""),
    queryFn: ({ signal }) => getPhoto(photoUrl as string, signal),
    enabled: !!photoUrl,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    refetchOnWindowFocus: false,
  });

  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!data) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(data);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [data]);

  return photoUrl ? objectUrl : null;
}
