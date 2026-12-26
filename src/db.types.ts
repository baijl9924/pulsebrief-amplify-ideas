// Strongly typed PostgreSQL 17 schema definition matching
// migrations/20261226000100_create_pulsebrief_schema.sql.
// Regenerate directly against a running stack via:
//   aws amplifygen3 local gen-types --output-file src/db.types.ts

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      workspaces: {
        Row: {
          id: number
          owner_id: string
          name: string
          slug: string
          created_at: string
        }
        Insert: {
          id?: never
          owner_id?: string
          name: string
          slug: string
          created_at?: string
        }
        Update: {
          id?: never
          owner_id?: string
          name?: string
          slug?: string
          created_at?: string
        }
        Relationships: []
      }
      workspace_members: {
        Row: {
          workspace_id: number
          user_id: string
          role: string
          joined_at: string
        }
        Insert: {
          workspace_id: number
          user_id?: string
          role: string
          joined_at?: string
        }
        Update: {
          workspace_id?: number
          user_id?: string
          role?: string
          joined_at?: string
        }
        Relationships: []
      }
      incidents: {
        Row: {
          id: number
          workspace_id: number
          owner_id: string
          incident_key: string
          title: string
          service: string
          severity: string
          status: string
          commander: string
          customer_impact: string
          root_cause: string
          contributing_factors: Json
          detected_at: string
          acknowledged_at: string | null
          mitigated_at: string | null
          resolved_at: string | null
          sla_target_minutes: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: never
          workspace_id: number
          owner_id?: string
          incident_key: string
          title: string
          service: string
          severity: string
          status?: string
          commander: string
          customer_impact?: string
          root_cause?: string
          contributing_factors?: Json
          detected_at?: string
          acknowledged_at?: string | null
          mitigated_at?: string | null
          resolved_at?: string | null
          sla_target_minutes?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: never
          workspace_id?: number
          owner_id?: string
          incident_key?: string
          title?: string
          service?: string
          severity?: string
          status?: string
          commander?: string
          customer_impact?: string
          root_cause?: string
          contributing_factors?: Json
          detected_at?: string
          acknowledged_at?: string | null
          mitigated_at?: string | null
          resolved_at?: string | null
          sla_target_minutes?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      timeline_events: {
        Row: {
          id: number
          incident_id: number
          workspace_id: number
          owner_id: string
          event_type: string
          occurred_at: string
          author: string
          summary: string
          evidence_ref: string
          created_at: string
        }
        Insert: {
          id?: never
          incident_id: number
          workspace_id: number
          owner_id?: string
          event_type: string
          occurred_at?: string
          author: string
          summary: string
          evidence_ref?: string
          created_at?: string
        }
        Update: {
          id?: never
          incident_id?: number
          workspace_id?: number
          owner_id?: string
          event_type?: string
          occurred_at?: string
          author?: string
          summary?: string
          evidence_ref?: string
          created_at?: string
        }
        Relationships: []
      }
      action_items: {
        Row: {
          id: number
          incident_id: number
          workspace_id: number
          owner_id: string
          title: string
          assignee: string
          priority: string
          status: string
          due_at: string
          escalated: boolean
          runbook_ref: string
          created_at: string
        }
        Insert: {
          id?: never
          incident_id: number
          workspace_id: number
          owner_id?: string
          title: string
          assignee: string
          priority: string
          status?: string
          due_at: string
          escalated?: boolean
          runbook_ref?: string
          created_at?: string
        }
        Update: {
          id?: never
          incident_id?: number
          workspace_id?: number
          owner_id?: string
          title?: string
          assignee?: string
          priority?: string
          status?: string
          due_at?: string
          escalated?: boolean
          runbook_ref?: string
          created_at?: string
        }
        Relationships: []
      }
      runbook_checks: {
        Row: {
          id: number
          incident_id: number
          workspace_id: number
          owner_id: string
          step_label: string
          category: string
          completed: boolean
          verified_by: string
          created_at: string
        }
        Insert: {
          id?: never
          incident_id: number
          workspace_id: number
          owner_id?: string
          step_label: string
          category: string
          completed?: boolean
          verified_by?: string
          created_at?: string
        }
        Update: {
          id?: never
          incident_id?: number
          workspace_id?: number
          owner_id?: string
          step_label?: string
          category?: string
          completed?: boolean
          verified_by?: string
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      incident_sla_summary: {
        Row: {
          id: number
          workspace_id: number
          incident_key: string
          title: string
          service: string
          severity: string
          status: string
          sla_target_minutes: number
          mttd_minutes: number
          mttm_minutes: number
          elapsed_minutes: number
          sla_drift_minutes: number
        }
        Relationships: []
      }
    }
    Functions: {
      compute_workspace_reliability: {
        Args: {
          p_workspace_id: number
        }
        Returns: {
          total_incidents: number
          active_incidents: number
          avg_mttd_minutes: number
          avg_mttr_minutes: number
          sla_breach_count: number
          overdue_actions: number
        }[]
      }
    }
  }
}
