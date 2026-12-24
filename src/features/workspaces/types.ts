import type { Enums, Tables } from '@/lib/supabase/database.types'

export type Workspace = Tables<'workspaces'>
export type WorkspaceKind = Enums<'workspace_kind'>
