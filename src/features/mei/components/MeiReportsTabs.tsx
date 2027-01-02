import { ChartColumn, FileSpreadsheet } from 'lucide-react'
import { SectionTabs } from '@/components/shared/SectionTabs'

/** No MEI, Relatórios tem duas abas: o resultado do ano e o relatório fiscal. */
export function MeiReportsTabs({ workspaceId }: { workspaceId: string }) {
  const base = `/app/${workspaceId}/relatorios`
  return (
    <div className="print:hidden">
      <SectionTabs
        label="Seções de relatórios"
        tabs={[
          { to: base, label: 'Receitas brutas (fiscal)', icon: FileSpreadsheet },
          { to: `${base}/resultado`, label: 'Resultado do ano', icon: ChartColumn },
        ]}
      />
    </div>
  )
}
