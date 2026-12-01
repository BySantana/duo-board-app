import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useId } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { errorMessage, hasCode } from "@/api/errors";
import type { Meeting } from "@/api/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDuration, fromLocalInput, parseDuration, toLocalInput } from "@/lib/time";
import { DurationField } from "./fields";
import { useUpdateMeeting } from "./mutations";
import { durationSchema, heldAtSchema, summarySchema, titleSchema } from "./schema";

const schema = z.object({
  title: titleSchema,
  heldAt: heldAtSchema,
  duration: durationSchema,
  summary: summarySchema,
});
type Values = z.infer<typeof schema>;

/** Editar título, data, duração e resumo (PUT com todos os campos). */
export function EditMeetingDialog({
  meeting,
  open,
  onOpenChange,
}: {
  meeting: Meeting;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const update = useUpdateMeeting(meeting.id);
  const id = useId();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      title: meeting.title,
      heldAt: toLocalInput(meeting.heldAt),
      duration: formatDuration(meeting.durationMinutes),
      summary: meeting.summary,
    },
  });
  const { errors } = form.formState;

  const submit = form.handleSubmit(async (v) => {
    try {
      await update.mutateAsync({
        title: v.title.trim(),
        heldAt: fromLocalInput(v.heldAt) as string,
        durationMinutes: parseDuration(v.duration) as number,
        summary: v.summary.trim() || null,
      });
      toast.success("Reunião atualizada");
      onOpenChange(false);
    } catch (err) {
      if (hasCode(err, "meetings.invalid_title"))
        form.setError("title", { message: errorMessage(err) });
      else if (hasCode(err, "meetings.invalid_duration"))
        form.setError("duration", { message: errorMessage(err) });
      else if (hasCode(err, "meetings.invalid_summary"))
        form.setError("summary", { message: errorMessage(err) });
      else toast.error(errorMessage(err));
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar reunião</DialogTitle>
          <DialogDescription>As horas já lançadas para esta reunião não mudam.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-title`}>Título</Label>
            <Input
              id={`${id}-title`}
              {...form.register("title")}
              aria-invalid={!!errors.title || undefined}
            />
            {errors.title && <p className="text-meta text-danger">{errors.title.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-when`}>Quando</Label>
            <Input
              id={`${id}-when`}
              type="datetime-local"
              {...form.register("heldAt")}
              aria-invalid={!!errors.heldAt || undefined}
              className="w-auto"
            />
            {errors.heldAt && <p className="text-meta text-danger">{errors.heldAt.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-duration`}>Duração</Label>
            <Controller
              control={form.control}
              name="duration"
              render={({ field }) => (
                <DurationField
                  id={`${id}-duration`}
                  value={field.value}
                  onChange={field.onChange}
                  invalid={!!errors.duration}
                />
              )}
            />
            {errors.duration && <p className="text-meta text-danger">{errors.duration.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-summary`}>Resumo</Label>
            <Textarea
              id={`${id}-summary`}
              rows={4}
              {...form.register("summary")}
              aria-invalid={!!errors.summary || undefined}
            />
            {errors.summary && <p className="text-meta text-danger">{errors.summary.message}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending && <Loader2 className="animate-spin" aria-hidden />}
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
