import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  CircleAlert,
  Clock,
  ExternalLink,
  Info,
  MoreHorizontal,
  Plus,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { MoneyValue } from '@/components/shared/MoneyValue'
import { PageHeader } from '@/components/shared/PageHeader'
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { parseBRL, parseBRLErrorMessages } from '@/lib/finance/money'
import {
  formatDateBR,
  formatYearMonthBR,
  todayInTimeZone,
  toIsoDate,
  toYearMonth,
  type IsoDate,
} from '@/lib/finance/dates'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { FormAlert } from '@/features/auth/components/FormAlert'
import {
  cancelReminder,
  createReminder,
  getBusinessProfile,
  listFiscalParameters,
  listObligations,
  markObligationDone,
  setReminderDone,
  unmarkObligation,
} from '@/features/mei/api'
import { YearNav } from '@/features/mei/components/YearNav'
import {
  obligationState,
  obligationStateLabels,
  yearSchedule,
  type ObligationState,
  type ScheduledObligation,
} from '@/features/mei/obligations'
import { parameterOn } from '@/features/mei/revenue'
import type { BusinessProfile, FiscalParameter, Obligation } from '@/features/mei/types'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready'
      records: Obligation[]
      params: FiscalParameter[]
      profile: BusinessProfile | null
    }

async function load(workspaceId: string): Promise<State> {
  const [records, params, profile] = await Promise.all([
    listObligations(workspaceId),
    listFiscalParameters(),
    getBusinessProfile(workspaceId),
  ])
  if (!records.ok) return { status: 'error', message: records.message }
  if (!params.ok) return { status: 'error', message: params.message }
  if (!profile.ok) return { status: 'error', message: profile.message }
  return { status: 'ready', records: records.data, params: params.data, profile: profile.data }
}

const stateStyle: Record<ObligationState, { icon: typeof Clock; className: string }> = {
  done: { icon: CheckCircle2, className: 'text-income-strong bg-income-soft' },
  overdue: { icon: TriangleAlert, className: 'text-expense-strong bg-expense-soft' },
  due_today: { icon: CircleAlert, className: 'text-pending-strong bg-pending-soft' },
  due_soon: { icon: Clock, className: 'text-pending-strong bg-pending-soft' },
  upcoming: { icon: CalendarClock, className: 'text-muted-foreground bg-muted' },
}

function StateBadge({ state }: { state: ObligationState }) {
  const { icon: Icon, className } = stateStyle[state]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium',
        className,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {obligationStateLabels[state]}
    </span>
  )
}

function scheduleTitle(item: ScheduledObligation) {
  return item.kind === 'das'
    ? `DAS de ${formatYearMonthBR(toYearMonth(item.referenceOn.slice(0, 7)))}`
    : `DASN-SIMEI de ${item.referenceOn.slice(0, 4)}`
}

export function ObligationsRoute() {
  const workspace = useCurrentWorkspace()
  const [today] = useState(() => todayInTimeZone(workspace.time_zone))
  const currentYear = Number(today.slice(0, 4))
  const [year, setYear] = useState(currentYear)
  const [state, setState] = useState<State>({ status: 'loading' })
  const [marking, setMarking] = useState<ScheduledObligation | null>(null)
  const [reminderOpen, setReminderOpen] = useState(false)

  useEffect(() => {
    let active = true
    void load(workspace.id).then((s) => active && setState(s))
    return () => {
      active = false
    }
  }, [workspace.id])
  const reload = useCallback(async () => setState(await load(workspace.id)), [workspace.id])

  async function run(action: Promise<{ ok: boolean; message?: string }>, success: string) {
    const result = await action
    if (!result.ok) {
      toast.error(result.message ?? 'Não foi possível salvar.')
      return
    }
    await reload()
    toast.success(success)
  }

  return (
    <>
      <PageHeader
        eyebrow="Ambiente MEI"
        title="Obrigações do MEI"
        description="Lembretes do DAS mensal e da declaração anual (DASN-SIMEI). Marque aqui o que já pagou ou entregou — o pagamento e a entrega são feitos nos canais oficiais."
        actions={
          <Button size="lg" variant="outline" onClick={() => setReminderOpen(true)}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Novo lembrete
          </Button>
        }
      />
      <YearNav year={year} current={currentYear} onChange={setYear} />

      <div className="mt-6 grid gap-6">
        {state.status === 'loading' && (
          <div role="status">
            <span className="sr-only">Carregando obrigações…</span>
            <Skeleton className="h-64 rounded-xl" />
          </div>
        )}
        {state.status === 'error' && (
          <div
            role="alert"
            className="border-expense/30 bg-expense-soft flex flex-wrap items-center gap-4 rounded-xl border p-5"
          >
            <CircleAlert className="text-expense size-5" aria-hidden="true" />
            <p className="text-foreground flex-1 text-sm">{state.message}</p>
            <Button variant="outline" onClick={() => void reload()}>
              Tentar novamente
            </Button>
          </div>
        )}
        {state.status === 'ready' && (
          <ReadyContent
            year={year}
            today={today}
            data={state}
            onMark={setMarking}
            onUnmark={(id) => void run(unmarkObligation(id), 'Marcação desfeita')}
            onReminderDone={(id, done) =>
              void run(
                setReminderDone(id, done ? today : null),
                done ? 'Lembrete concluído' : 'Lembrete reaberto',
              )
            }
            onReminderCancel={(id) => void run(cancelReminder(id), 'Lembrete cancelado')}
          />
        )}
      </div>

      <MarkDoneDialog
        item={marking}
        today={today}
        workspaceId={workspace.id}
        onOpenChange={(open) => !open && setMarking(null)}
        onSaved={reload}
      />
      <ReminderDialog
        open={reminderOpen}
        onOpenChange={setReminderOpen}
        workspaceId={workspace.id}
        today={today}
        onSaved={reload}
      />
    </>
  )
}

function ReadyContent({
  year,
  today,
  data,
  onMark,
  onUnmark,
  onReminderDone,
  onReminderCancel,
}: {
  year: number
  today: IsoDate
  data: Extract<State, { status: 'ready' }>
  onMark: (item: ScheduledObligation) => void
  onUnmark: (id: string) => void
  onReminderDone: (id: string, done: boolean) => void
  onReminderCancel: (id: string) => void
}) {
  const refDate = year === Number(today.slice(0, 4)) ? today : toIsoDate(`${year}-12-31`)
  const dasDay = parameterOn(data.params, 'das_due_day', refDate)
  const dasnDay = parameterOn(data.params, 'dasn_simei_due_month_day', refDate)
  if (!dasDay || !dasnDay) {
    return (
      <p role="alert" className="text-muted-foreground text-sm">
        Os parâmetros de vencimento não estão cadastrados. Fale com o suporte.
      </p>
    )
  }
  const schedule = yearSchedule(
    year,
    data.records,
    today,
    { dasDueDay: dasDay.value, dasnMonthDay: dasnDay.value },
    data.profile?.openedOn ?? null,
  )
  const pendingFirst = [...schedule].sort((a, b) => {
    const rank = (s: ObligationState) => (s === 'done' ? 1 : 0)
    return rank(a.state) - rank(b.state) || b.dueOn.localeCompare(a.dueOn)
  })
  const reminders = data.records
    .filter((r) => r.kind === 'custom' && !r.canceled && r.dueOn.startsWith(String(year)))
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn))
  const open = schedule.filter((s) => s.state !== 'done')
  const overdue = open.filter((s) => s.state === 'overdue').length

  return (
    <>
      <p className="text-muted-foreground text-sm" aria-live="polite">
        {open.length === 0 ? (
          'Tudo em dia neste ano até agora.'
        ) : (
          <>
            <span className="numeric text-foreground font-medium">{open.length}</span> em aberto
            {overdue > 0 && (
              <>
                {' · '}
                <span className="text-expense-strong font-medium">{overdue} vencida(s)</span>
              </>
            )}
          </>
        )}
      </p>

      {schedule.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Nenhuma obrigação para este ano: o MEI ainda não estava aberto ou o ano não começou.
        </p>
      ) : (
        <ul
          aria-label={`Obrigações de ${year}`}
          className="border-border bg-card divide-border divide-y rounded-xl border"
        >
          {pendingFirst.map((item) => {
            const title = scheduleTitle(item)
            return (
              <li
                key={`${item.kind}-${item.referenceOn}`}
                aria-label={title}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:px-5"
              >
                <div className="min-w-0">
                  <p className="text-foreground font-medium">{title}</p>
                  <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="numeric">Vence {formatDateBR(item.dueOn)}</span>
                    <StateBadge state={item.state} />
                    {item.record?.doneOn && (
                      <span className="numeric">
                        {item.kind === 'das' ? 'Pago' : 'Entregue'} em{' '}
                        {formatDateBR(item.record.doneOn)}
                      </span>
                    )}
                    {item.record?.amount != null && <MoneyValue cents={item.record.amount} />}
                  </p>
                </div>
                {item.record?.doneOn ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="col-start-2 sm:col-start-3"
                    onClick={() => item.record && onUnmark(item.record.id)}
                  >
                    <RotateCcw data-icon="inline-start" aria-hidden="true" />
                    Desfazer
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="col-start-2 sm:col-start-3"
                    onClick={() => onMark(item)}
                  >
                    <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
                    {item.kind === 'das' ? 'Paguei' : 'Entreguei'}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <section aria-labelledby="reminders-title" className="grid gap-3">
        <h2 id="reminders-title" className="font-display text-xl tracking-tight">
          Seus lembretes
        </h2>
        {reminders.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Crie lembretes para outras obrigações do seu caso (alvará, taxa municipal, licença…).
          </p>
        ) : (
          <ul className="border-border bg-card divide-border divide-y rounded-xl border">
            {reminders.map((r) => {
              const st = obligationState(r.dueOn, r.doneOn, today)
              return (
                <li
                  key={r.id}
                  aria-label={r.title ?? 'Lembrete'}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-5"
                >
                  <div className="min-w-0">
                    <p
                      className={cn(
                        'text-foreground font-medium',
                        r.doneOn && 'text-muted-foreground line-through',
                      )}
                    >
                      {r.title}
                    </p>
                    <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="numeric">{formatDateBR(r.dueOn)}</span>
                      <StateBadge state={st} />
                      {r.notes && <span>{r.notes}</span>}
                    </p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${r.title}`}>
                        <MoreHorizontal aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => onReminderDone(r.id, !r.doneOn)}>
                        {r.doneOn ? (
                          <RotateCcw aria-hidden="true" />
                        ) : (
                          <CheckCircle2 aria-hidden="true" />
                        )}
                        {r.doneOn ? 'Reabrir' : 'Concluir'}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => onReminderCancel(r.id)}
                      >
                        <Ban aria-hidden="true" />
                        Cancelar lembrete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <aside className="text-muted-foreground grid gap-2 text-xs">
        <p className="flex items-start gap-2">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            Vencimentos calculados pelos parâmetros cadastrados: DAS no dia {dasDay.value} do mês
            seguinte ({dasDay.legalBasis}); DASN-SIMEI até {String(dasnDay.value % 100)}/
            {String(Math.floor(dasnDay.value / 100)).padStart(2, '0')} do ano seguinte. Se a data
            cair em fim de semana ou feriado, confira a data exata no PGMEI. Verificado em{' '}
            {formatDateBR(dasDay.verifiedOn)}.
          </span>
        </p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-5">
          <a
            href={dasDay.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="text-foreground inline-flex items-center gap-1 underline underline-offset-2"
          >
            Fonte do DAS
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
          <a
            href={dasnDay.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="text-foreground inline-flex items-center gap-1 underline underline-offset-2"
          >
            Fonte da DASN-SIMEI
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </p>
        <p className="pl-5">
          Outras obrigações (municipais, estaduais, de empregado) dependem do seu caso — confirme
          com seu contador.
        </p>
      </aside>
    </>
  )
}

function MarkDoneDialog({
  item,
  today,
  workspaceId,
  onOpenChange,
  onSaved,
}: {
  item: ScheduledObligation | null
  today: IsoDate
  workspaceId: string
  onOpenChange: (open: boolean) => void
  onSaved: () => void | Promise<void>
}) {
  return (
    <Dialog open={item !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {item && (
          <MarkDoneForm
            item={item}
            today={today}
            workspaceId={workspaceId}
            onSaved={onSaved}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function MarkDoneForm({
  item,
  today,
  workspaceId,
  onSaved,
  onDone,
}: {
  item: ScheduledObligation
  today: IsoDate
  workspaceId: string
  onSaved: () => void | Promise<void>
  onDone: () => void
}) {
  const isDas = item.kind === 'das'
  const [doneOn, setDoneOn] = useState<string>(today)
  const [amount, setAmount] = useState('')
  const [errors, setErrors] = useState<{ doneOn?: string; amount?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next: typeof errors = {}
    if (!/^\d{4}-\d{2}-\d{2}$/.test(doneOn)) next.doneOn = 'Informe a data.'
    else if (doneOn > today) next.doneOn = 'A data não pode ser no futuro.'
    let cents: number | null = null
    if (isDas && amount.trim() !== '') {
      const parsed = parseBRL(amount)
      if (!parsed.ok) next.amount = parseBRLErrorMessages[parsed.error]
      else cents = parsed.value
    }
    setErrors(next)
    if (next.doneOn || next.amount) return
    setSubmitting(true)
    const result = await markObligationDone(
      workspaceId,
      item.kind,
      item.referenceOn,
      item.record?.id ?? null,
      { doneOn: toIsoDate(doneOn), amount: cents, transactionId: null, notes: null },
    )
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success(isDas ? 'DAS marcado como pago' : 'Declaração marcada como entregue')
    onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{scheduleTitle(item)}</DialogTitle>
        <DialogDescription>
          {isDas
            ? 'Registre quando pagou. Se quiser que o valor entre nas despesas, lance também em Despesas.'
            : 'Registre quando entregou a declaração anual.'}
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <FormAlert message={formError} />
        <Field data-invalid={!!errors.doneOn}>
          <FieldLabel htmlFor="done-on">
            {isDas ? 'Data do pagamento' : 'Data da entrega'}
          </FieldLabel>
          <Input
            id="done-on"
            type="date"
            className="numeric"
            max={today}
            value={doneOn}
            onChange={(e) => setDoneOn(e.target.value)}
            aria-invalid={!!errors.doneOn}
            aria-describedby={errors.doneOn ? 'done-on-error' : undefined}
          />
          {errors.doneOn && <FieldError id="done-on-error">{errors.doneOn}</FieldError>}
        </Field>
        {isDas && (
          <Field data-invalid={!!errors.amount}>
            <FieldLabel htmlFor="done-amount">Valor pago (opcional)</FieldLabel>
            <Input
              id="done-amount"
              inputMode="decimal"
              className="numeric"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={!!errors.amount}
              aria-describedby={errors.amount ? 'done-amount-error' : 'done-amount-hint'}
            />
            {errors.amount ? (
              <FieldError id="done-amount-error">{errors.amount}</FieldError>
            ) : (
              <FieldDescription id="done-amount-hint">
                O valor do DAS aparece no boleto/guia gerado no PGMEI.
              </FieldDescription>
            )}
          </Field>
        )}
      </FieldGroup>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={submitting}>
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={submitting} aria-busy={submitting}>
          {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {submitting ? 'Salvando…' : 'Confirmar'}
        </Button>
      </DialogFooter>
    </form>
  )
}

function ReminderDialog({
  open,
  onOpenChange,
  workspaceId,
  today,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  today: IsoDate
  onSaved: () => void | Promise<void>
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && (
          <ReminderForm
            workspaceId={workspaceId}
            today={today}
            onSaved={onSaved}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ReminderForm({
  workspaceId,
  today,
  onSaved,
  onDone,
}: {
  workspaceId: string
  today: IsoDate
  onSaved: () => void | Promise<void>
  onDone: () => void
}) {
  const [title, setTitle] = useState('')
  const [dueOn, setDueOn] = useState<string>(today)
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<{ title?: string; dueOn?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next: typeof errors = {}
    if (title.trim() === '') next.title = 'Dê um nome ao lembrete.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueOn)) next.dueOn = 'Informe a data.'
    setErrors(next)
    if (next.title || next.dueOn) return
    setSubmitting(true)
    const result = await createReminder(workspaceId, {
      title: title.trim(),
      dueOn: toIsoDate(dueOn),
      notes: notes.trim() || null,
    })
    if (!result.ok) {
      setFormError(result.message)
      setSubmitting(false)
      return
    }
    await onSaved()
    toast.success('Lembrete criado')
    onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>Novo lembrete</DialogTitle>
        <DialogDescription>Para obrigações do seu caso que não estão na lista.</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <FormAlert message={formError} />
        <Field data-invalid={!!errors.title}>
          <FieldLabel htmlFor="reminder-title">O que fazer</FieldLabel>
          <Input
            id="reminder-title"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={!!errors.title}
            aria-describedby={errors.title ? 'reminder-title-error' : undefined}
          />
          {errors.title && <FieldError id="reminder-title-error">{errors.title}</FieldError>}
        </Field>
        <Field data-invalid={!!errors.dueOn}>
          <FieldLabel htmlFor="reminder-due">Data</FieldLabel>
          <Input
            id="reminder-due"
            type="date"
            className="numeric"
            value={dueOn}
            onChange={(e) => setDueOn(e.target.value)}
            aria-invalid={!!errors.dueOn}
            aria-describedby={errors.dueOn ? 'reminder-due-error' : undefined}
          />
          {errors.dueOn && <FieldError id="reminder-due-error">{errors.dueOn}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="reminder-notes">Observação (opcional)</FieldLabel>
          <Input
            id="reminder-notes"
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </FieldGroup>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={submitting}>
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={submitting} aria-busy={submitting}>
          {submitting && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {submitting ? 'Salvando…' : 'Criar lembrete'}
        </Button>
      </DialogFooter>
    </form>
  )
}
