export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          archived_at: string | null
          card_closing_day: number | null
          card_due_day: number | null
          card_limit_cents: number | null
          created_at: string
          id: string
          initial_balance_cents: number
          kind: Database["public"]["Enums"]["account_kind"]
          name: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          card_closing_day?: number | null
          card_due_day?: number | null
          card_limit_cents?: number | null
          created_at?: string
          id?: string
          initial_balance_cents?: number
          kind?: Database["public"]["Enums"]["account_kind"]
          name: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          archived_at?: string | null
          card_closing_day?: number | null
          card_due_day?: number | null
          card_limit_cents?: number | null
          created_at?: string
          id?: string
          initial_balance_cents?: number
          kind?: Database["public"]["Enums"]["account_kind"]
          name?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity: string
          entity_id: string
          id: number
          new_data: Json | null
          old_data: Json | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity: string
          entity_id: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          workspace_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity?: string
          entity_id?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_profiles: {
        Row: {
          activity: string | null
          city: string | null
          cnpj: string | null
          created_at: string
          does_commerce: boolean
          does_industry: boolean
          does_services: boolean
          has_employee: boolean
          id: string
          legal_name: string | null
          opened_on: string | null
          state: string | null
          trade_name: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          activity?: string | null
          city?: string | null
          cnpj?: string | null
          created_at?: string
          does_commerce?: boolean
          does_industry?: boolean
          does_services?: boolean
          has_employee?: boolean
          id?: string
          legal_name?: string | null
          opened_on?: string | null
          state?: string | null
          trade_name?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          activity?: string | null
          city?: string | null
          cnpj?: string | null
          created_at?: string
          does_commerce?: boolean
          does_industry?: boolean
          does_services?: boolean
          has_employee?: boolean
          id?: string
          legal_name?: string | null
          opened_on?: string | null
          state?: string | null
          trade_name?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_profiles_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["category_kind"]
          name: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["category_kind"]
          name: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["category_kind"]
          name?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      category_budgets: {
        Row: {
          category_id: string
          created_at: string
          created_by: string | null
          effective_from: string
          id: string
          limit_cents: number | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          created_by?: string | null
          effective_from: string
          id?: string
          limit_cents?: number | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          created_by?: string | null
          effective_from?: string
          id?: string
          limit_cents?: number | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "category_budgets_category_fk"
            columns: ["workspace_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "category_budgets_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string | null
          document: string | null
          email: string | null
          id: string
          kind: Database["public"]["Enums"]["client_kind"]
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          document?: string | null
          email?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["client_kind"]
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string | null
          document?: string | null
          email?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["client_kind"]
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          created_at: string
          created_by: string | null
          document_on: string
          id: string
          kind: Database["public"]["Enums"]["document_kind"]
          mime_type: string
          name: string
          size_bytes: number
          storage_path: string
          transaction_id: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          document_on: string
          id?: string
          kind?: Database["public"]["Enums"]["document_kind"]
          mime_type?: string
          name: string
          size_bytes?: number
          storage_path: string
          transaction_id?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          document_on?: string
          id?: string
          kind?: Database["public"]["Enums"]["document_kind"]
          mime_type?: string
          name?: string
          size_bytes?: number
          storage_path?: string
          transaction_id?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_notes: {
        Row: {
          amount_cents: number
          cancel_reason: string | null
          canceled_at: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          document_id: string | null
          id: string
          issued_on: string
          kind: Database["public"]["Enums"]["fiscal_note_kind"]
          notes: string | null
          number: string
          revenue_kind: Database["public"]["Enums"]["revenue_kind"] | null
          series: string | null
          status: Database["public"]["Enums"]["fiscal_note_status"]
          transaction_id: string | null
          updated_at: string
          verification_code: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          cancel_reason?: string | null
          canceled_at?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_id?: string | null
          id?: string
          issued_on: string
          kind?: Database["public"]["Enums"]["fiscal_note_kind"]
          notes?: string | null
          number: string
          revenue_kind?: Database["public"]["Enums"]["revenue_kind"] | null
          series?: string | null
          status?: Database["public"]["Enums"]["fiscal_note_status"]
          transaction_id?: string | null
          updated_at?: string
          verification_code?: string | null
          workspace_id: string
        }
        Update: {
          amount_cents?: number
          cancel_reason?: string | null
          canceled_at?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_id?: string | null
          id?: string
          issued_on?: string
          kind?: Database["public"]["Enums"]["fiscal_note_kind"]
          notes?: string | null
          number?: string
          revenue_kind?: Database["public"]["Enums"]["revenue_kind"] | null
          series?: string | null
          status?: Database["public"]["Enums"]["fiscal_note_status"]
          transaction_id?: string | null
          updated_at?: string
          verification_code?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fiscal_notes_client_fk"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "fiscal_notes_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_notes_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fiscal_notes_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      fiscal_parameters: {
        Row: {
          id: string
          key: string
          legal_basis: string
          notes: string | null
          source_url: string
          unit: string
          valid_from: string
          value: number
          verified_on: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          legal_basis: string
          notes?: string | null
          source_url: string
          unit: string
          valid_from: string
          value: number
          verified_on: string
        }
        Update: {
          id?: string
          key?: string
          legal_basis?: string
          notes?: string | null
          source_url?: string
          unit?: string
          valid_from?: string
          value?: number
          verified_on?: string
        }
        Relationships: []
      }
      goal_contributions: {
        Row: {
          amount_cents: number
          canceled_at: string | null
          contributed_on: string
          created_at: string
          created_by: string | null
          goal_id: string
          id: string
          transfer_id: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          canceled_at?: string | null
          contributed_on: string
          created_at?: string
          created_by?: string | null
          goal_id: string
          id?: string
          transfer_id?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          amount_cents?: number
          canceled_at?: string | null
          contributed_on?: string
          created_at?: string
          created_by?: string | null
          goal_id?: string
          id?: string
          transfer_id?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_contributions_goal_fk"
            columns: ["workspace_id", "goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "goal_contributions_transfer_fk"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_contributions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          archived_at: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          id: string
          initial_cents: number
          name: string
          plan_start_month: string
          plan_total_cents: number
          target_cents: number
          target_month: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          initial_cents?: number
          name: string
          plan_start_month?: string
          plan_total_cents?: number
          target_cents: number
          target_month: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          archived_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          initial_cents?: number
          name?: string
          plan_start_month?: string
          plan_total_cents?: number
          target_cents?: number
          target_month?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      mei_obligations: {
        Row: {
          amount_cents: number | null
          canceled_at: string | null
          created_at: string
          created_by: string | null
          done_on: string | null
          due_on: string
          id: string
          kind: Database["public"]["Enums"]["obligation_kind"]
          notes: string | null
          reference_on: string
          title: string | null
          transaction_id: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          canceled_at?: string | null
          created_at?: string
          created_by?: string | null
          done_on?: string | null
          due_on?: string
          id?: string
          kind: Database["public"]["Enums"]["obligation_kind"]
          notes?: string | null
          reference_on: string
          title?: string | null
          transaction_id?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          amount_cents?: number | null
          canceled_at?: string | null
          created_at?: string
          created_by?: string | null
          done_on?: string | null
          due_on?: string
          id?: string
          kind?: Database["public"]["Enums"]["obligation_kind"]
          notes?: string | null
          reference_on?: string
          title?: string | null
          transaction_id?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mei_obligations_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mei_obligations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      recurrences: {
        Row: {
          account_id: string
          amount_cents: number
          category_id: string | null
          created_at: string
          created_by: string | null
          day_of_month: number
          description: string
          destination_account_id: string | null
          end_on: string | null
          ended_at: string | null
          frequency: Database["public"]["Enums"]["recurrence_frequency"]
          generate_from: string
          id: string
          month_of_year: number | null
          notes: string | null
          paused_at: string | null
          start_on: string
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount_cents: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          day_of_month: number
          description: string
          destination_account_id?: string | null
          end_on?: string | null
          ended_at?: string | null
          frequency?: Database["public"]["Enums"]["recurrence_frequency"]
          generate_from?: string
          id?: string
          month_of_year?: number | null
          notes?: string | null
          paused_at?: string | null
          start_on: string
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          workspace_id: string
        }
        Update: {
          account_id?: string
          amount_cents?: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          day_of_month?: number
          description?: string
          destination_account_id?: string | null
          end_on?: string | null
          ended_at?: string | null
          frequency?: Database["public"]["Enums"]["recurrence_frequency"]
          generate_from?: string
          id?: string
          month_of_year?: number | null
          notes?: string | null
          paused_at?: string | null
          start_on?: string
          type?: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurrences_account_fk"
            columns: ["workspace_id", "account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["workspace_id", "account_id"]
          },
          {
            foreignKeyName: "recurrences_account_fk"
            columns: ["workspace_id", "account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "recurrences_category_fk"
            columns: ["workspace_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "recurrences_destination_account_fk"
            columns: ["workspace_id", "destination_account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["workspace_id", "account_id"]
          },
          {
            foreignKeyName: "recurrences_destination_account_fk"
            columns: ["workspace_id", "destination_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "recurrences_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          account_id: string
          amount_cents: number
          canceled_at: string | null
          category_id: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          description: string
          destination_account_id: string | null
          due_on: string | null
          id: string
          import_ref: string | null
          installment_count: number | null
          installment_group: string | null
          installment_number: number | null
          invoice_on: string | null
          notes: string | null
          occurred_on: string
          paid_on: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          recurrence_id: string | null
          recurrence_on: string | null
          reference_on: string | null
          revenue_kind: Database["public"]["Enums"]["revenue_kind"] | null
          reversal_of_id: string | null
          status: Database["public"]["Enums"]["transaction_status"]
          transfer_direction:
            | Database["public"]["Enums"]["transfer_direction"]
            | null
          transfer_group: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount_cents: number
          canceled_at?: string | null
          category_id?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          destination_account_id?: string | null
          due_on?: string | null
          id?: string
          import_ref?: string | null
          installment_count?: number | null
          installment_group?: string | null
          installment_number?: number | null
          invoice_on?: string | null
          notes?: string | null
          occurred_on: string
          paid_on?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          recurrence_id?: string | null
          recurrence_on?: string | null
          reference_on?: never
          revenue_kind?: Database["public"]["Enums"]["revenue_kind"] | null
          reversal_of_id?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          transfer_direction?:
            | Database["public"]["Enums"]["transfer_direction"]
            | null
          transfer_group?: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          workspace_id: string
        }
        Update: {
          account_id?: string
          amount_cents?: number
          canceled_at?: string | null
          category_id?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          destination_account_id?: string | null
          due_on?: string | null
          id?: string
          import_ref?: string | null
          installment_count?: number | null
          installment_group?: string | null
          installment_number?: number | null
          invoice_on?: string | null
          notes?: string | null
          occurred_on?: string
          paid_on?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          recurrence_id?: string | null
          recurrence_on?: string | null
          reference_on?: never
          revenue_kind?: Database["public"]["Enums"]["revenue_kind"] | null
          reversal_of_id?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          transfer_direction?:
            | Database["public"]["Enums"]["transfer_direction"]
            | null
          transfer_group?: string | null
          type?: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_fk"
            columns: ["workspace_id", "account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["workspace_id", "account_id"]
          },
          {
            foreignKeyName: "transactions_account_fk"
            columns: ["workspace_id", "account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "transactions_category_fk"
            columns: ["workspace_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "transactions_client_fk"
            columns: ["workspace_id", "client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "transactions_destination_account_fk"
            columns: ["workspace_id", "destination_account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["workspace_id", "account_id"]
          },
          {
            foreignKeyName: "transactions_destination_account_fk"
            columns: ["workspace_id", "destination_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "transactions_recurrence_fk"
            columns: ["workspace_id", "recurrence_id"]
            isOneToOne: false
            referencedRelation: "recurrences"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "transactions_reversal_of_id_fkey"
            columns: ["reversal_of_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["workspace_kind"]
          name: string
          owner_id: string
          time_zone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["workspace_kind"]
          name: string
          owner_id: string
          time_zone?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["workspace_kind"]
          name?: string
          owner_id?: string
          time_zone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspaces_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      account_balances: {
        Row: {
          account_id: string | null
          current_balance_cents: number | null
          projected_balance_cents: number | null
          workspace_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_goal_contribution: {
        Args: {
          p_amount_cents: number
          p_contributed_on: string
          p_from_account_id?: string
          p_goal_id: string
          p_to_account_id?: string
        }
        Returns: string
      }
      cancel_goal_contribution: {
        Args: { p_contribution_id: string }
        Returns: undefined
      }
      create_installment_purchase: {
        Args: {
          p_account_id: string
          p_category_id: string
          p_description: string
          p_installments: number
          p_notes?: string
          p_purchase_on: string
          p_total_cents: number
          p_workspace_id: string
        }
        Returns: string
      }
      create_reversal: {
        Args: {
          p_amount_cents: number
          p_description?: string
          p_on: string
          p_transaction_id: string
        }
        Returns: {
          account_id: string
          amount_cents: number
          canceled_at: string | null
          category_id: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          description: string
          destination_account_id: string | null
          due_on: string | null
          id: string
          import_ref: string | null
          installment_count: number | null
          installment_group: string | null
          installment_number: number | null
          invoice_on: string | null
          notes: string | null
          occurred_on: string
          paid_on: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          recurrence_id: string | null
          recurrence_on: string | null
          reference_on: string | null
          revenue_kind: Database["public"]["Enums"]["revenue_kind"] | null
          reversal_of_id: string | null
          status: Database["public"]["Enums"]["transaction_status"]
          transfer_direction:
            | Database["public"]["Enums"]["transfer_direction"]
            | null
          transfer_group: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at: string
          workspace_id: string
        }
        SetofOptions: {
          from: "*"
          to: "transactions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_workspace: {
        Args: {
          p_kind: Database["public"]["Enums"]["workspace_kind"]
          p_name: string
          p_time_zone?: string
        }
        Returns: {
          archived_at: string | null
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["workspace_kind"]
          name: string
          owner_id: string
          time_zone: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "workspaces"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_workspace_transfer: {
        Args: {
          p_amount_cents: number
          p_description: string
          p_from_account_id: string
          p_on: string
          p_to_account_id: string
        }
        Returns: string
      }
      delete_my_account: {
        Args: { p_confirmation: string }
        Returns: undefined
      }
      generate_recurring_transactions: {
        Args: { p_workspace_id: string }
        Returns: number
      }
      mei_revenue_totals: {
        Args: { p_from: string; p_to: string; p_workspace_id: string }
        Returns: {
          month: string
          revenue_kind: Database["public"]["Enums"]["revenue_kind"]
          total_cents: number
          transaction_count: number
          with_document: boolean
        }[]
      }
      report_paid_totals: {
        Args: { p_from: string; p_to: string; p_workspace_id: string }
        Returns: {
          category_id: string
          month: string
          total_cents: number
          transaction_count: number
          type: Database["public"]["Enums"]["transaction_type"]
        }[]
      }
      set_category_budget: {
        Args: {
          p_category_id: string
          p_limit_cents: number
          p_month: string
          p_workspace_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      account_kind:
        | "checking"
        | "savings"
        | "cash"
        | "digital_wallet"
        | "other"
        | "credit_card"
      category_kind: "income" | "expense"
      client_kind: "person" | "company"
      document_kind: "receipt" | "invoice" | "contract" | "other"
      fiscal_note_kind: "nfse" | "nfe" | "nfce" | "other"
      fiscal_note_status: "issued" | "canceled"
      obligation_kind: "das" | "dasn_simei" | "custom"
      payment_method:
        | "pix"
        | "cash"
        | "bank_transfer"
        | "card"
        | "boleto"
        | "other"
      recurrence_frequency: "monthly" | "yearly"
      revenue_kind:
        | "commerce"
        | "industry"
        | "services"
        | "own_funds"
        | "loan"
        | "refund"
        | "other_non_revenue"
      transaction_status: "pending" | "paid" | "canceled"
      transaction_type: "income" | "expense" | "transfer"
      transfer_direction: "out" | "in"
      workspace_kind: "personal" | "mei"
      workspace_role: "owner" | "editor" | "viewer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_kind: [
        "checking",
        "savings",
        "cash",
        "digital_wallet",
        "other",
        "credit_card",
      ],
      category_kind: ["income", "expense"],
      client_kind: ["person", "company"],
      document_kind: ["receipt", "invoice", "contract", "other"],
      fiscal_note_kind: ["nfse", "nfe", "nfce", "other"],
      fiscal_note_status: ["issued", "canceled"],
      obligation_kind: ["das", "dasn_simei", "custom"],
      payment_method: [
        "pix",
        "cash",
        "bank_transfer",
        "card",
        "boleto",
        "other",
      ],
      recurrence_frequency: ["monthly", "yearly"],
      revenue_kind: [
        "commerce",
        "industry",
        "services",
        "own_funds",
        "loan",
        "refund",
        "other_non_revenue",
      ],
      transaction_status: ["pending", "paid", "canceled"],
      transaction_type: ["income", "expense", "transfer"],
      transfer_direction: ["out", "in"],
      workspace_kind: ["personal", "mei"],
      workspace_role: ["owner", "editor", "viewer"],
    },
  },
} as const
