import { zodResolver } from "@hookform/resolvers/zod";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { type ChangeEvent, useEffect, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { create } from "zustand";
import { isApiError } from "@/api/client";
import { errorMessage, hasCode } from "@/api/errors";
import { MemberAvatar } from "@/components/common/MemberAvatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PHOTO_ACCEPT, PhotoError, preparePhoto } from "@/lib/photo";
import { useMe } from "./hooks";
import { useRemovePhoto, useUpdateName, useUploadPhoto } from "./profile";

const NAME_MAX = 80;

/** Abertura do diálogo (menu da conta, menu "Mais" do celular e command palette). */
export const useProfileDialog = create<{ open: boolean; setOpen: (open: boolean) => void }>(
  (set) => ({ open: false, setOpen: (open) => set({ open }) }),
);

export function ProfileDialog() {
  const { open, setOpen } = useProfileDialog();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Seu perfil</DialogTitle>
          <DialogDescription>O nome e a foto aparecem para os dois.</DialogDescription>
        </DialogHeader>
        {open && (
          <div className="space-y-6">
            <PhotoSection />
            <NameForm onSaved={() => setOpen(false)} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------ foto

function photoError(err: unknown): string {
  if (err instanceof PhotoError) return err.message;
  if (isApiError(err) && err.status === 413) return "A foto é grande demais. Tente outra imagem.";
  return errorMessage(err);
}

function PhotoSection() {
  const me = useMe();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadPhoto();
  const remove = useRemovePhoto();
  const [preview, setPreview] = useState<{ blob: Blob; url: string } | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite escolher o mesmo arquivo de novo
    if (!file) return;
    setError(null);
    setPreparing(true);
    try {
      const blob = await preparePhoto(file);
      setPreview({ blob, url: URL.createObjectURL(blob) });
    } catch (err) {
      setError(photoError(err));
    } finally {
      setPreparing(false);
    }
  };

  const confirm = () => {
    if (!preview) return;
    upload.mutate(preview.blob, {
      onSuccess: () => {
        setPreview(null);
        toast.success("Foto atualizada");
      },
      onError: (err) => setError(photoError(err)),
    });
  };

  const onRemove = () => {
    setError(null);
    remove.mutate(undefined, {
      onSuccess: () => toast("Foto removida"),
      onError: (err) => setError(photoError(err)),
    });
  };

  const busy = preparing || upload.isPending || remove.isPending;

  return (
    <section className="flex items-center gap-4" aria-labelledby={`${inputId}-title`}>
      <h3 id={`${inputId}-title`} className="sr-only">
        Foto
      </h3>
      <MemberAvatar member={me} size="xl" previewSrc={preview?.url} />
      <div className="min-w-0 flex-1 space-y-2">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={PHOTO_ACCEPT.join(",")}
          onChange={onFile}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
        />
        {preview ? (
          <>
            <p className="text-meta text-text-muted">Assim vai ficar. Usar esta foto?</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={confirm} disabled={upload.isPending}>
                {upload.isPending && <Loader2 className="animate-spin" aria-hidden />}
                Usar esta foto
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setPreview(null)}
                disabled={upload.isPending}
              >
                Cancelar
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => inputRef.current?.click()}
                disabled={busy}
              >
                {preparing ? (
                  <Loader2 className="animate-spin" aria-hidden />
                ) : (
                  <Camera aria-hidden />
                )}
                {me.photoUrl ? "Trocar foto" : "Escolher foto"}
              </Button>
              {me.photoUrl && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-text-muted hover:text-danger"
                  onClick={onRemove}
                  disabled={busy}
                >
                  {remove.isPending ? (
                    <Loader2 className="animate-spin" aria-hidden />
                  ) : (
                    <Trash2 aria-hidden />
                  )}
                  Remover
                </Button>
              )}
            </div>
            <p className="text-meta text-text-muted">JPEG, PNG ou WebP. Recorto em quadrado.</p>
          </>
        )}
        {error && (
          <p role="alert" className="text-danger text-meta">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------ nome

const nameSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Escreva seu nome")
    .max(NAME_MAX, `Até ${NAME_MAX} caracteres`),
});
type NameValues = z.infer<typeof nameSchema>;

function NameForm({ onSaved }: { onSaved: () => void }) {
  const me = useMe();
  const id = useId();
  const save = useUpdateName();
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors },
  } = useForm<NameValues>({
    resolver: zodResolver(nameSchema),
    defaultValues: { displayName: me.displayName },
  });
  const unchanged = watch("displayName").trim() === me.displayName;

  const onSubmit = handleSubmit(({ displayName }) => {
    save.mutate(displayName, {
      onSuccess: () => {
        toast.success("Nome atualizado");
        onSaved();
      },
      onError: (err) => {
        if (hasCode(err, "members.invalid_display_name"))
          setError("displayName", { message: errorMessage(err) });
        else toast.error(errorMessage(err));
      },
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-name`}>Nome de exibição</Label>
        <Input
          id={`${id}-name`}
          maxLength={NAME_MAX}
          autoComplete="name"
          aria-invalid={!!errors.displayName || undefined}
          aria-describedby={errors.displayName ? `${id}-error` : undefined}
          className="text-base md:text-body"
          {...register("displayName")}
        />
        {errors.displayName && (
          <p id={`${id}-error`} className="text-danger text-meta">
            {errors.displayName.message}
          </p>
        )}
        <p className="text-meta text-text-muted">Login: {me.email}</p>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={unchanged || save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
          Salvar nome
        </Button>
      </div>
    </form>
  );
}
