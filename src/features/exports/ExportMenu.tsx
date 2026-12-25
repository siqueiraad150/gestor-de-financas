import { useState } from 'react'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Spinner } from '@/components/ui/spinner'
import { downloadCsv } from '@/lib/finance/csv'

export interface ExportOption {
  label: string
  /** Gera o conteúdo e o nome do arquivo; mensagem de erro amigável em caso de falha. */
  build: () => Promise<
    { ok: true; filename: string; content: string } | { ok: false; message: string }
  >
}

/** Botão "Exportar CSV" com uma ou mais opções (ex.: mês exibido, ano inteiro). */
export function ExportMenu({ options }: { options: ExportOption[] }) {
  const [busy, setBusy] = useState(false)

  async function run(option: ExportOption) {
    setBusy(true)
    const result = await option.build()
    setBusy(false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    downloadCsv(result.filename, result.content)
    toast.success(`Arquivo ${result.filename} gerado`)
  }

  const icon = busy ? (
    <Spinner data-icon="inline-start" aria-hidden="true" />
  ) : (
    <Download data-icon="inline-start" aria-hidden="true" />
  )

  if (options.length === 1) {
    return (
      <Button size="lg" variant="outline" disabled={busy} onClick={() => run(options[0])}>
        {icon}
        Exportar CSV
      </Button>
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="lg" variant="outline" disabled={busy}>
          {icon}
          Exportar CSV
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {options.map((o) => (
          <DropdownMenuItem key={o.label} onSelect={() => run(o)}>
            {o.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
