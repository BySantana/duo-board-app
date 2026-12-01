import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePalette } from "./CommandPalette";

const ROWS: { keys: string[][]; label: string; sep?: string }[] = [
  { keys: [["Ctrl", "K"]], label: "Buscar tarefas e ações" },
  { keys: [["L"]], label: "Lançar horas" },
  { keys: [["T"]], label: "Iniciar / parar timer" },
  { keys: [["N"]], label: "Nova tarefa" },
  { keys: [["G"], ["S"]], label: "Ir para Minha semana", sep: "depois" },
  { keys: [["G"], ["T"]], label: "Ir para Tarefas", sep: "depois" },
  { keys: [["G"], ["H"]], label: "Ir para Horas", sep: "depois" },
  { keys: [["G"], ["R"]], label: "Ir para Reuniões", sep: "depois" },
  { keys: [["G"], ["E"]], label: "Ir para Equipe", sep: "depois" },
  { keys: [["G"], ["P"]], label: "Ir para Pessoal", sep: "depois" },
  { keys: [["J"], ["K"]], label: "Próxima / anterior na lista de tarefas", sep: "/" },
  { keys: [["?"]], label: "Esta ajuda" },
];

const Kbd = ({ children }: { children: string }) => (
  <kbd className="tabular inline-flex h-6 min-w-6 items-center justify-center rounded border bg-surface-2 px-1.5 font-mono text-meta">
    {children}
  </kbd>
);

/** Lista de atalhos (tecla `?`). */
export function ShortcutsHelp() {
  const { help, setHelp } = usePalette();
  return (
    <Dialog open={help} onOpenChange={setHelp}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Atalhos de teclado</DialogTitle>
          <DialogDescription>
            Os de uma tecla não funcionam enquanto você digita num campo.
          </DialogDescription>
        </DialogHeader>
        <dl className="divide-y">
          {ROWS.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-4 py-2">
              <dt>{row.label}</dt>
              <dd className="flex shrink-0 items-center gap-1 text-text-muted text-meta">
                {row.keys.map((combo, i) => (
                  <span key={combo.join("+")} className="flex items-center gap-1">
                    {i > 0 && <span>{row.sep}</span>}
                    {combo.map((k, j) => (
                      <span key={k} className="flex items-center gap-1">
                        {j > 0 && "+"}
                        <Kbd>{k}</Kbd>
                      </span>
                    ))}
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
