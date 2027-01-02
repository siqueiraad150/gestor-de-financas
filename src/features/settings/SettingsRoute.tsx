import { PageHeader } from '@/components/shared/PageHeader'
import { CategoriesSection } from '@/features/categories/components/CategoriesSection'
import { BusinessProfileSection } from '@/features/mei/components/BusinessProfileSection'
import { AccountDataSection } from '@/features/settings/AccountDataSection'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'

export function SettingsRoute() {
  const workspace = useCurrentWorkspace()
  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title="Configurações"
        description="Ajustes deste ambiente e, no fim, os dados da sua conta."
      />
      <div className="mt-8 grid gap-12">
        {workspace.kind === 'mei' && <BusinessProfileSection workspaceId={workspace.id} />}
        <CategoriesSection workspaceId={workspace.id} />
        <AccountDataSection />
      </div>
    </>
  )
}
