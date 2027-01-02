import { Navigate, Outlet } from 'react-router'
import {
  useCurrentWorkspace,
  type CurrentWorkspaceContext,
} from '@/features/workspaces/currentWorkspace'
import { DocumentsRoute } from '@/features/documents/DocumentsRoute'
import { FiscalNotesTabs } from '@/features/mei/FiscalNotesRoute'
import { FiscalReportRoute } from '@/features/mei/FiscalReportRoute'
import { ReportsRoute } from '@/features/reports/ReportsRoute'

/** Módulos só do MEI: no Pessoal, a URL volta para a visão geral do ambiente. */
export function MeiOnly() {
  const workspace = useCurrentWorkspace()
  if (workspace.kind !== 'mei') return <Navigate to={`/app/${workspace.id}`} replace />
  return <Outlet context={{ workspace } satisfies CurrentWorkspaceContext} />
}

/** Arquivos guardados do MEI: a tela de Documentos, como aba de Notas fiscais. */
export function FiscalNotesArchiveRoute() {
  const workspace = useCurrentWorkspace()
  return (
    <DocumentsRoute title="Notas fiscais" tabs={<FiscalNotesTabs workspaceId={workspace.id} />} />
  )
}

/** Relatórios: no MEI abre o relatório fiscal (o resultado do ano fica numa aba). */
export function ReportsIndexRoute() {
  const workspace = useCurrentWorkspace()
  return workspace.kind === 'mei' ? <FiscalReportRoute /> : <ReportsRoute />
}
