import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Download, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/features/auth/useAuth'
import { useWorkspaces } from '@/features/workspaces/useWorkspaces'
import {
  DELETE_CONFIRMATION,
  deleteAccount,
  downloadJson,
  exportAccountData,
} from '@/features/settings/accountData'

/** Seus dados (LGPD): exportar tudo e excluir a conta. Vale para a conta inteira. */
export function AccountDataSection() {
  const auth = useAuth()
  const { workspaces } = useWorkspaces()
  const navigate = useNavigate()
  const [exporting, setExporting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [deleting, setDeleting] = useState(false)
  const userId = auth.status === 'signedIn' ? auth.user.id : null
  const owned = workspaces.filter((w) => w.owner_id === userId).length

  async function doExport() {
    if (!userId) return
    setExporting(true)
    const result = await exportAccountData(userId, workspaces)
    setExporting(false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    downloadJson(`gestor-financeiro-dados-${result.data.exportedAt.slice(0, 10)}.json`, result.data)
    toast.success('Exportação baixada')
  }

  async function doDelete(event: React.MouseEvent) {
    event.preventDefault()
    if (!userId) return
    setDeleting(true)
    const result = await deleteAccount(userId, workspaces, confirmation.trim())
    if (!result.ok) {
      setDeleting(false)
      toast.error(result.message)
      return
    }
    toast.success('Conta excluída')
    navigate('/entrar', { replace: true })
  }

  return (
    <section aria-labelledby="config-dados">
      <h2 id="config-dados" className="text-lg font-semibold tracking-tight">
        Sua conta e seus dados
      </h2>
      <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
        Vale para a conta inteira, nos dois ambientes.
      </p>
      <div className="border-border bg-card divide-border mt-4 grid divide-y rounded-xl border shadow-xs">
        <div className="flex flex-wrap items-center gap-4 p-5">
          <div className="min-w-0 flex-1">
            <p className="text-foreground font-medium">Exportar todos os dados</p>
            <p className="text-muted-foreground text-sm">
              Um arquivo JSON com contas, movimentações, categorias, metas, clientes, notas e o
              resto. Os arquivos anexados não vão junto — baixe-os em Documentos.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => void doExport()}
            disabled={exporting}
            aria-busy={exporting}
          >
            {exporting ? (
              <Spinner data-icon="inline-start" aria-hidden="true" />
            ) : (
              <Download data-icon="inline-start" aria-hidden="true" />
            )}
            {exporting ? 'Gerando…' : 'Exportar'}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-4 p-5">
          <div className="min-w-0 flex-1">
            <p className="text-foreground font-medium">Excluir minha conta</p>
            <p className="text-muted-foreground text-sm">
              Apaga de vez o seu login, os {owned === 1 ? 'ambiente' : `${owned} ambientes`} que
              você criou, todos os lançamentos e os arquivos guardados. Não dá para desfazer:
              exporte antes.
            </p>
          </div>
          <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
            <Trash2 data-icon="inline-start" aria-hidden="true" />
            Excluir conta
          </Button>
        </div>
      </div>

      <AlertDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (deleting) return
          setConfirmOpen(open)
          if (!open) setConfirmation('')
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a conta de vez?</AlertDialogTitle>
            <AlertDialogDescription>
              Tudo será apagado: login, ambientes, movimentações e arquivos. Para confirmar, digite{' '}
              <strong className="text-foreground">{DELETE_CONFIRMATION}</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field>
            <FieldLabel htmlFor="delete-confirmation">Confirmação</FieldLabel>
            <Input
              id="delete-confirmation"
              autoComplete="off"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Manter minha conta</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting || confirmation.trim() !== DELETE_CONFIRMATION}
              aria-busy={deleting}
              onClick={doDelete}
            >
              {deleting ? 'Excluindo…' : 'Excluir tudo'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
