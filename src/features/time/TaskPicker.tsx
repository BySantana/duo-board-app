import { Check, ChevronsUpDown, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { Guid } from "@/api/types";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMe } from "@/features/auth/hooks";
import { useAllTasks } from "@/features/tasks/queries";
import { cn } from "@/lib/utils";

interface TaskPickerProps {
  value: Guid | null;
  onChange: (taskId: Guid | null) => void;
  id?: string;
}

/** Combobox de tarefa opcional. Sugere primeiro as tarefas `InProgress` do usuário. */
export function TaskPicker({ value, onChange, id }: TaskPickerProps) {
  const [open, setOpen] = useState(false);
  const me = useMe();
  const { data: tasks = [] } = useAllTasks();

  const { mine, others } = useMemo(() => {
    const active = tasks.filter((t) => t.status !== "Done" || t.id === value);
    const isMineInProgress = (t: (typeof tasks)[number]) =>
      t.ownerId === me.id && t.status === "InProgress";
    return {
      mine: active.filter(isMineInProgress),
      others: active.filter((t) => !isMineInProgress(t)),
    };
  }, [tasks, me.id, value]);

  const selected = tasks.find((t) => t.id === value);

  return (
    <div className="flex gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="h-11 min-w-0 flex-1 justify-between font-normal"
          >
            <span className={cn("truncate", !selected && "text-text-muted")}>
              {selected?.title ?? "Sem tarefa"}
            </span>
            <ChevronsUpDown className="opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0"
          align="start"
        >
          <Command>
            <CommandInput placeholder="Buscar tarefa…" className="text-base" />
            <CommandList>
              <CommandEmpty>Nenhuma tarefa encontrada.</CommandEmpty>
              {[
                { heading: "Minhas em andamento", items: mine },
                { heading: "Outras", items: others },
              ].map(
                (group) =>
                  group.items.length > 0 && (
                    <CommandGroup key={group.heading} heading={group.heading}>
                      {group.items.map((task) => (
                        <CommandItem
                          key={task.id}
                          value={`${task.title} ${task.id}`}
                          onSelect={() => {
                            onChange(task.id);
                            setOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "size-4",
                              value === task.id ? "opacity-100" : "opacity-0",
                            )}
                            aria-hidden
                          />
                          <span className="truncate">{task.title}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  ),
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {selected && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11"
          aria-label="Remover tarefa"
          onClick={() => onChange(null)}
        >
          <X aria-hidden />
        </Button>
      )}
    </div>
  );
}
