import { useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  CircleAlert,
  MoreHorizontal,
  Pencil,
  Plus,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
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
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { createCategory, renameCategory, setCategoryArchived } from '@/features/categories/api'
import { useCategories } from '@/features/categories/useCategories'
import { CATEGORY_NAME_MAX, validateCategoryName } from '@/features/categories/validation'
import type { Category, CategoryKind } from '@/features/transactions/types'

const kindInfo: Record<
  CategoryKind,
  { title: string; singular: string; icon: typeof ArrowDownLeft; chip: string }
> = {
  income: {
    title: 'Receitas',
    singular: 'receita',
    icon: ArrowDownLeft,
    chip: 'bg-income-soft text-income',
  },
  expense: {
    title: 'Despesas',
    singular: 'despesa',
    icon: ArrowUpRight,
    chip: 'bg-expense-soft text-expense',
  },
}

const rowTransition = { duration: 0.22, ease: [0.23, 1, 0.32, 1] as const }
const collator = new Intl.Collator('pt-BR', { sensitivity: 'base' })

/** Categorias do ambiente: criar, renomear, arquivar e reativar. Nada é excluído. */
export function CategoriesSection({ workspaceId }: { workspaceId: string }) {
  const { state, reload, retry } = useCategories(workspaceId)
  const [renaming, setRenaming] = useState<Category | null>(null)
  const [archiving, setArchiving] = useState<Category | null>(null)

  return (
    <section aria-labelledby="config-categorias">
      <h2 id="config-categorias" className="text-lg font-semibold tracking-tight">
        Categorias
      </h2>
      <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
        Organizam receitas e despesas nos resumos. Arquivar tira a categoria das opções de novos
        lançamentos, sem mexer nos que já existem.
      </p>

      <div className="mt-5">
        {state.status === 'loading' && (
          <div role="status" aria-live="polite" className="grid gap-6 md:grid-cols-2">
            <span className="sr-only">Carregando categorias…</span>
            <Skeleton className="h-72 rounded-xl" />
            <Skeleton className="h-72 rounded-xl" />
          </div>
        )}
        {state.status === 'error' && (
          <div
            role="alert"
            className="border-expense/30 bg-expense-soft flex flex-wrap items-center gap-4 rounded-xl border p-5"
          >
            <CircleAlert className="text-expense size-5" aria-hidden="true" />
            <p className="flex-1 text-sm">{state.message}</p>
            <Button variant="outline" onClick={retry}>
              Tentar novamente
            </Button>
          </div>
        )}
        {state.status === 'ready' && (
          <>
            <div className="grid gap-6 md:grid-cols-2 md:items-start">
              {(['expense', 'income'] as const).map((kind) => (
                <CategoryColumn
                  key={kind}
                  kind={kind}
                  workspaceId={workspaceId}
                  all={state.categories}
                  onRename={setRenaming}
                  onArchive={setArchiving}
                  reload={reload}
                />
              ))}
            </div>
            <ArchivedCategories
              categories={state.categories.filter((c) => c.archived)}
              all={state.categories}
              reload={reload}
            />
            <RenameCategoryDialog
              category={renaming}
              all={state.categories}
              onOpenChange={(open) => !open && setRenaming(null)}
              onSaved={reload}
            />
            <ArchiveCategoryDialog
              category={archiving}
              onOpenChange={(open) => !open && setArchiving(null)}
              onArchived={reload}
            />
          </>
        )}
      </div>
    </section>
  )
}

function CategoryColumn({
  kind,
  workspaceId,
  all,
  onRename,
  onArchive,
  reload,
}: {
  kind: CategoryKind
  workspaceId: string
  all: Category[]
  onRename: (c: Category) => void
  onArchive: (c: Category) => void
  reload: () => Promise<void>
}) {
  const info = kindInfo[kind]
  const Icon = info.icon
  const active = all
    .filter((c) => c.kind === kind && !c.archived)
    .sort((a, b) => collator.compare(a.name, b.name))
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const inputId = `nova-categoria-${kind}`

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validation = validateCategoryName(name, kind, all)
    if (!validation.ok) {
      setError(validation.error)
      return
    }
    setSubmitting(true)
    const result = await createCategory(workspaceId, kind, validation.name)
    setSubmitting(false)
    if (!result.ok) {
      setError(result.message)
      return
    }
    setName('')
    setError(null)
    await reload()
    toast.success(`Categoria “${validation.name}” criada`)
  }

  return (
    <section
      aria-labelledby={`categorias-${kind}`}
      className="border-border bg-card flex flex-col rounded-xl border shadow-xs"
    >
      <div className="flex items-center gap-3 px-5 pt-5">
        <span className={cn('grid size-8 place-items-center rounded-lg', info.chip)}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <h3 id={`categorias-${kind}`} className="font-semibold">
          {info.title}
        </h3>
        <span className="text-muted-foreground ml-auto text-sm">{active.length} ativas</span>
      </div>

      {active.length > 0 ? (
        <ul className="divide-border mt-3 divide-y">
          <AnimatePresence initial={false}>
            {active.map((category) => (
              <motion.li
                key={category.id}
                layout="position"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={rowTransition}
                aria-label={category.name}
              >
                <div className="hover:bg-muted/40 flex items-center gap-3 px-5 py-2.5 transition-colors duration-(--duration-fast)">
                  <span className="min-w-0 flex-1 text-sm break-words">{category.name}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Ações da categoria ${category.name}`}
                      >
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => onRename(category)}>
                        <Pencil aria-hidden="true" />
                        Renomear
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onArchive(category)}>
                        <Archive aria-hidden="true" />
                        Arquivar
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <p className="text-muted-foreground px-5 pt-3 text-sm">
          Nenhuma categoria de {info.singular} ativa. Crie uma abaixo para poder lançar{' '}
          {info.title.toLowerCase()}.
        </p>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="border-border mt-3 border-t px-5 pt-4 pb-5"
      >
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor={inputId}>Nova categoria de {info.singular}</FieldLabel>
          <div className="flex gap-2">
            <Input
              id={inputId}
              value={name}
              maxLength={CATEGORY_NAME_MAX}
              autoComplete="off"
              placeholder={kind === 'expense' ? 'Ex.: Assinaturas' : 'Ex.: Aluguel recebido'}
              onChange={(e) => {
                setName(e.target.value)
                if (error) setError(null)
              }}
              aria-invalid={!!error}
              aria-describedby={error ? `${inputId}-error` : undefined}
            />
            <Button type="submit" variant="outline" disabled={submitting} aria-busy={submitting}>
              {submitting ? (
                <Spinner data-icon="inline-start" aria-hidden="true" />
              ) : (
                <Plus data-icon="inline-start" aria-hidden="true" />
              )}
              Adicionar
            </Button>
          </div>
          {error && <FieldError id={`${inputId}-error`}>{error}</FieldError>}
        </Field>
      </form>
    </section>
  )
}

function ArchivedCategories({
  categories,
  all,
  reload,
}: {
  categories: Category[]
  all: Category[]
  reload: () => Promise<void>
}) {
  const [expanded, setExpanded] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  if (categories.length === 0) return null

  async function restore(category: Category) {
    // Reativar não pode criar duas ativas com o mesmo nome.
    const check = validateCategoryName(category.name, category.kind, all, category.id)
    if (!check.ok) {
      toast.error(
        `Já existe uma categoria ativa chamada “${category.name}”. Renomeie a ativa antes de reativar esta.`,
      )
      return
    }
    setBusyId(category.id)
    const result = await setCategoryArchived(category.id, false)
    if (result.ok) {
      await reload()
      toast.success(`Categoria “${category.name}” reativada`)
    } else {
      toast.error(result.message)
    }
    setBusyId(null)
  }

  return (
    <section aria-labelledby="categorias-arquivadas" className="mt-6">
      <h3 id="categorias-arquivadas">
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground -ml-2"
          aria-expanded={expanded}
          aria-controls="lista-categorias-arquivadas"
          onClick={() => setExpanded((v) => !v)}
        >
          <ChevronDown
            data-icon="inline-start"
            aria-hidden="true"
            className={cn(
              'transition-transform duration-(--duration-fast)',
              expanded ? 'rotate-0' : '-rotate-90',
            )}
          />
          Categorias arquivadas ({categories.length})
        </Button>
      </h3>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.ul
            id="lista-categorias-arquivadas"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={rowTransition}
            className="border-border bg-card divide-border mt-2 divide-y overflow-hidden rounded-xl border border-dashed"
          >
            {categories.map((category) => (
              <li key={category.id} className="flex items-center gap-3 px-5 py-2.5">
                <span className="text-muted-foreground min-w-0 flex-1 text-sm break-words">
                  {category.name}
                  <span className="text-xs"> · {kindInfo[category.kind].singular}</span>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyId !== null}
                  aria-busy={busyId === category.id}
                  aria-label={`Reativar ${category.name}`}
                  onClick={() => restore(category)}
                >
                  <ArchiveRestore data-icon="inline-start" aria-hidden="true" />
                  Reativar
                </Button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </section>
  )
}

function RenameCategoryDialog({
  category,
  all,
  onOpenChange,
  onSaved,
}: {
  category: Category | null
  all: Category[]
  onOpenChange: (open: boolean) => void
  onSaved: () => Promise<void>
}) {
  return (
    <Dialog open={!!category} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {category && (
          <RenameForm
            category={category}
            all={all}
            onSaved={onSaved}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function RenameForm({
  category,
  all,
  onSaved,
  onDone,
}: {
  category: Category
  all: Category[]
  onSaved: () => Promise<void>
  onDone: () => void
}) {
  const [name, setName] = useState(category.name)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)
    const validation = validateCategoryName(name, category.kind, all, category.id)
    if (!validation.ok) {
      setError(validation.error)
      return
    }
    setSubmitting(true)
    const result = await renameCategory(category.id, validation.name)
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success('Categoria renomeada')
    onDone()
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Renomear categoria</DialogTitle>
        <DialogDescription>
          O novo nome aparece também nos lançamentos que já usam esta categoria.
        </DialogDescription>
      </DialogHeader>
      <FormAlert message={formError} />
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor="categoria-nome">Nome</FieldLabel>
        <Input
          id="categoria-nome"
          value={name}
          maxLength={CATEGORY_NAME_MAX}
          autoComplete="off"
          onChange={(e) => {
            setName(e.target.value)
            if (error) setError(null)
          }}
          aria-invalid={!!error}
          aria-describedby={error ? 'categoria-nome-error' : undefined}
        />
        {error && <FieldError id="categoria-nome-error">{error}</FieldError>}
      </Field>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={submitting}>
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={submitting} aria-busy={submitting}>
          {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {submitting ? 'Salvando…' : 'Salvar'}
        </Button>
      </DialogFooter>
    </form>
  )
}

function ArchiveCategoryDialog({
  category,
  onOpenChange,
  onArchived,
}: {
  category: Category | null
  onOpenChange: (open: boolean) => void
  onArchived: () => Promise<void>
}) {
  const [submitting, setSubmitting] = useState(false)

  async function confirm(event: React.MouseEvent) {
    event.preventDefault()
    if (!category) return
    setSubmitting(true)
    const result = await setCategoryArchived(category.id, true)
    setSubmitting(false)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    await onArchived()
    toast.success(`Categoria “${category.name}” arquivada`)
    onOpenChange(false)
  }

  return (
    <AlertDialog open={!!category} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Arquivar “{category?.name}”?</AlertDialogTitle>
          <AlertDialogDescription>
            Ela deixa de aparecer ao lançar novas movimentações. Os lançamentos que já usam esta
            categoria continuam com ela, e você pode reativá-la quando quiser.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Manter</AlertDialogCancel>
          <AlertDialogAction disabled={submitting} aria-busy={submitting} onClick={confirm}>
            {submitting ? 'Arquivando…' : 'Arquivar'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
