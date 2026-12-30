export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      admin_rescore_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          result: Json
          season: number
          week: number
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          result: Json
          season: number
          week: number
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          result?: Json
          season?: number
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "admin_rescore_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_rescore_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_call_log: {
        Row: {
          created_at: string
          error: string | null
          feature: string
          id: string
          input_tokens: number | null
          latency_ms: number | null
          model: string
          output_tokens: number | null
          success: boolean
          user_id: string | null
        }
        Insert: {
          created_at?: string
          error?: string | null
          feature: string
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          model: string
          output_tokens?: number | null
          success?: boolean
          user_id?: string | null
        }
        Update: {
          created_at?: string
          error?: string | null
          feature?: string
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          model?: string
          output_tokens?: number | null
          success?: boolean
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_call_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_generation_usage: {
        Row: {
          created_at: string
          feature: string
          updated_at: string
          usage_date: string
          used: number
          user_id: string
        }
        Insert: {
          created_at?: string
          feature: string
          updated_at?: string
          usage_date: string
          used?: number
          user_id: string
        }
        Update: {
          created_at?: string
          feature?: string
          updated_at?: string
          usage_date?: string
          used?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_generation_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_personas: {
        Row: {
          avatar_url: string | null
          bio: string
          created_at: string | null
          deleted_at: string | null
          display_name: string
          id: string
          is_active: boolean | null
          style_profile: Json
          username: string
        }
        Insert: {
          avatar_url?: string | null
          bio: string
          created_at?: string | null
          deleted_at?: string | null
          display_name: string
          id?: string
          is_active?: boolean | null
          style_profile: Json
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string
          created_at?: string | null
          deleted_at?: string | null
          display_name?: string
          id?: string
          is_active?: boolean | null
          style_profile?: Json
          username?: string
        }
        Relationships: []
      }
      big_board_snapshots: {
        Row: {
          id: string
          saved_at: string
          snapshot_data: Json
          user_id: string
        }
        Insert: {
          id?: string
          saved_at?: string
          snapshot_data: Json
          user_id: string
        }
        Update: {
          id?: string
          saved_at?: string
          snapshot_data?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "big_board_snapshots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      big_board_weekly: {
        Row: {
          created_at: string
          id: string
          list_id: string
          season: number
          user_id: string
          week_number: number
        }
        Insert: {
          created_at?: string
          id?: string
          list_id: string
          season: number
          user_id: string
          week_number: number
        }
        Update: {
          created_at?: string
          id?: string
          list_id?: string
          season?: number
          user_id?: string
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "big_board_weekly_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "big_board_weekly_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      commish_autopilot_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          result: Json
          team_id: string
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          result: Json
          team_id: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          result?: Json
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commish_autopilot_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_autopilot_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_autopilot_actions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      commish_bracket_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          matchup_id: string
          result: Json
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          matchup_id: string
          result: Json
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          matchup_id?: string
          result?: Json
        }
        Relationships: [
          {
            foreignKeyName: "commish_bracket_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_bracket_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      commish_faab_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          result: Json
          team_id: string
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          result: Json
          team_id: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          result?: Json
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commish_faab_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_faab_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_faab_actions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      commish_lineup_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          result: Json
          team_id: string
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          result: Json
          team_id: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          result?: Json
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commish_lineup_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_lineup_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_lineup_actions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      commish_matchup_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          matchup_id: string
          result: Json
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          matchup_id: string
          result: Json
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          matchup_id?: string
          result?: Json
        }
        Relationships: [
          {
            foreignKeyName: "commish_matchup_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_matchup_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_matchup_actions_matchup_id_fkey"
            columns: ["matchup_id"]
            isOneToOne: false
            referencedRelation: "matchups"
            referencedColumns: ["id"]
          },
        ]
      }
      commish_roster_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          result: Json
          team_id: string
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          result: Json
          team_id: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          result?: Json
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commish_roster_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_roster_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_roster_actions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      commish_schedule_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          matchup_id: string
          result: Json
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          matchup_id: string
          result: Json
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          matchup_id?: string
          result?: Json
        }
        Relationships: [
          {
            foreignKeyName: "commish_schedule_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_schedule_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      commish_setting_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          result: Json
          setting_key: string
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          result: Json
          setting_key: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          result?: Json
          setting_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "commish_setting_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_setting_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      commish_team_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          result: Json
          team_id: string
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          result: Json
          team_id: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          result?: Json
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commish_team_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_team_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_team_actions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      commish_trade_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          op: string
          result: Json
          trade_id: string
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          op: string
          result: Json
          trade_id: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          op?: string
          result?: Json
          trade_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "commish_trade_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_trade_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commish_trade_actions_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id"]
          },
        ]
      }
      commissioner_actions: {
        Row: {
          acting_as_team_id: string | null
          action_type: string
          actor_id: string
          after: Json | null
          before: Json | null
          created_at: string
          id: string
          league_id: string
          metadata: Json | null
          prev_hash: string | null
          reason: string | null
          reverts_action_id: string | null
          row_hash: string | null
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          acting_as_team_id?: string | null
          action_type: string
          actor_id: string
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          league_id: string
          metadata?: Json | null
          prev_hash?: string | null
          reason?: string | null
          reverts_action_id?: string | null
          row_hash?: string | null
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          acting_as_team_id?: string | null
          action_type?: string
          actor_id?: string
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          league_id?: string
          metadata?: Json | null
          prev_hash?: string | null
          reason?: string | null
          reverts_action_id?: string | null
          row_hash?: string | null
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commissioner_actions_acting_as_team_id_fkey"
            columns: ["acting_as_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissioner_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissioner_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissioner_actions_reverts_action_id_fkey"
            columns: ["reverts_action_id"]
            isOneToOne: false
            referencedRelation: "commissioner_actions"
            referencedColumns: ["id"]
          },
        ]
      }
      content_reports: {
        Row: {
          created_at: string
          id: string
          list_id: string | null
          note: string | null
          reason: string | null
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          target_id: string
          target_type: string
        }
        Insert: {
          created_at?: string
          id?: string
          list_id?: string | null
          note?: string | null
          reason?: string | null
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          target_id: string
          target_type: string
        }
        Update: {
          created_at?: string
          id?: string
          list_id?: string | null
          note?: string | null
          reason?: string | null
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          target_id?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_reports_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cred_scores: {
        Row: {
          average_accuracy: number | null
          best_week: number | null
          best_week_score: number | null
          id: string
          season: number
          total_cred: number | null
          updated_at: string | null
          user_id: string
          weeks_submitted: number | null
        }
        Insert: {
          average_accuracy?: number | null
          best_week?: number | null
          best_week_score?: number | null
          id?: string
          season: number
          total_cred?: number | null
          updated_at?: string | null
          user_id: string
          weeks_submitted?: number | null
        }
        Update: {
          average_accuracy?: number | null
          best_week?: number | null
          best_week_score?: number | null
          id?: string
          season?: number
          total_cred?: number | null
          updated_at?: string | null
          user_id?: string
          weeks_submitted?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cred_scores_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      defense_position_splits: {
        Row: {
          defense: string
          factor: number
          position: string
          rank: number
          sample_weeks: number
          season: number
          updated_at: string
        }
        Insert: {
          defense: string
          factor: number
          position: string
          rank: number
          sample_weeks?: number
          season: number
          updated_at?: string
        }
        Update: {
          defense?: string
          factor?: number
          position?: string
          rank?: number
          sample_weeks?: number
          season?: number
          updated_at?: string
        }
        Relationships: []
      }
      draft_bids: {
        Row: {
          action_id: string | null
          amount: number
          created_at: string | null
          draft_id: string
          id: string
          league_id: string | null
          nomination_seq: number
          player_id: string
          team_id: string
          voided_at: string | null
        }
        Insert: {
          action_id?: string | null
          amount: number
          created_at?: string | null
          draft_id: string
          id?: string
          league_id?: string | null
          nomination_seq: number
          player_id: string
          team_id: string
          voided_at?: string | null
        }
        Update: {
          action_id?: string | null
          amount?: number
          created_at?: string | null
          draft_id?: string
          id?: string
          league_id?: string | null
          nomination_seq?: number
          player_id?: string
          team_id?: string
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "draft_bids_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_bids_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_bids_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_bids_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_budget_adjustments: {
        Row: {
          action_id: string | null
          adjustment_after: number
          created_at: string | null
          delta: number
          draft_id: string
          id: string
          league_id: string
          result: Json
          team_id: string
        }
        Insert: {
          action_id?: string | null
          adjustment_after: number
          created_at?: string | null
          delta: number
          draft_id: string
          id?: string
          league_id: string
          result: Json
          team_id: string
        }
        Update: {
          action_id?: string | null
          adjustment_after?: number
          created_at?: string | null
          delta?: number
          draft_id?: string
          id?: string
          league_id?: string
          result?: Json
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_budget_adjustments_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_budget_adjustments_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_budget_adjustments_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_dnd_marks: {
        Row: {
          created_at: string | null
          draft_id: string
          id: string
          player_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          draft_id: string
          id?: string
          player_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          draft_id?: string
          id?: string
          player_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_dnd_marks_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_dnd_marks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_dnd_marks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_liveness: {
        Row: {
          draft_id: string
          last_seen_at: string
          user_id: string
        }
        Insert: {
          draft_id: string
          last_seen_at?: string
          user_id: string
        }
        Update: {
          draft_id?: string
          last_seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_liveness_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_liveness_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_picks: {
        Row: {
          action_id: string | null
          created_at: string | null
          draft_id: string
          id: string
          is_auto: boolean | null
          is_undone: boolean | null
          league_id: string | null
          made_via: string | null
          pick_number: number
          picked_by: string | null
          player_id: string
          price: number | null
          round: number | null
          team_id: string
        }
        Insert: {
          action_id?: string | null
          created_at?: string | null
          draft_id: string
          id?: string
          is_auto?: boolean | null
          is_undone?: boolean | null
          league_id?: string | null
          made_via?: string | null
          pick_number: number
          picked_by?: string | null
          player_id: string
          price?: number | null
          round?: number | null
          team_id: string
        }
        Update: {
          action_id?: string | null
          created_at?: string | null
          draft_id?: string
          id?: string
          is_auto?: boolean | null
          is_undone?: boolean | null
          league_id?: string | null
          made_via?: string | null
          pick_number?: number
          picked_by?: string | null
          player_id?: string
          price?: number | null
          round?: number | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_picks_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_picked_by_fkey"
            columns: ["picked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_queues: {
        Row: {
          created_at: string | null
          draft_id: string
          id: string
          player_id: string
          rank: number
          team_id: string
        }
        Insert: {
          created_at?: string | null
          draft_id: string
          id?: string
          player_id: string
          rank: number
          team_id: string
        }
        Update: {
          created_at?: string | null
          draft_id?: string
          id?: string
          player_id?: string
          rank?: number
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_queues_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_queues_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_queues_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      drafts: {
        Row: {
          budget_adjustments: Json
          completed_at: string | null
          config: Json
          created_at: string | null
          current_deadline: string | null
          current_nomination: Json | null
          current_pick_number: number | null
          current_round: number | null
          deadline_remaining_ms: number | null
          draft_order: Json | null
          draft_type: string
          id: string
          is_mock: boolean
          league_id: string | null
          nomination_order: Json | null
          on_clock_team_id: string | null
          paused_at: string | null
          started_at: string | null
          status: string
          total_rounds: number | null
          updated_at: string | null
        }
        Insert: {
          budget_adjustments?: Json
          completed_at?: string | null
          config?: Json
          created_at?: string | null
          current_deadline?: string | null
          current_nomination?: Json | null
          current_pick_number?: number | null
          current_round?: number | null
          deadline_remaining_ms?: number | null
          draft_order?: Json | null
          draft_type?: string
          id?: string
          is_mock?: boolean
          league_id?: string | null
          nomination_order?: Json | null
          on_clock_team_id?: string | null
          paused_at?: string | null
          started_at?: string | null
          status?: string
          total_rounds?: number | null
          updated_at?: string | null
        }
        Update: {
          budget_adjustments?: Json
          completed_at?: string | null
          config?: Json
          created_at?: string | null
          current_deadline?: string | null
          current_nomination?: Json | null
          current_pick_number?: number | null
          current_round?: number | null
          deadline_remaining_ms?: number | null
          draft_order?: Json | null
          draft_type?: string
          id?: string
          is_mock?: boolean
          league_id?: string | null
          nomination_order?: Json | null
          on_clock_team_id?: string | null
          paused_at?: string | null
          started_at?: string | null
          status?: string
          total_rounds?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "drafts_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "drafts_on_clock_team_id_fkey"
            columns: ["on_clock_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_claim_requests: {
        Row: {
          email_sent_to: string | null
          email_token: string | null
          email_token_expires_at: string | null
          expert_id: string
          id: string
          requested_at: string | null
          requester_id: string
          resolved_at: string | null
          review_note: string | null
          reviewed_by: string | null
          status: string | null
          twitter_verified_handle: string | null
          verification_method: string
        }
        Insert: {
          email_sent_to?: string | null
          email_token?: string | null
          email_token_expires_at?: string | null
          expert_id: string
          id?: string
          requested_at?: string | null
          requester_id: string
          resolved_at?: string | null
          review_note?: string | null
          reviewed_by?: string | null
          status?: string | null
          twitter_verified_handle?: string | null
          verification_method: string
        }
        Update: {
          email_sent_to?: string | null
          email_token?: string | null
          email_token_expires_at?: string | null
          expert_id?: string
          id?: string
          requested_at?: string | null
          requester_id?: string
          resolved_at?: string | null
          review_note?: string | null
          reviewed_by?: string | null
          status?: string | null
          twitter_verified_handle?: string | null
          verification_method?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_claim_requests_expert_id_fkey"
            columns: ["expert_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_claim_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_claim_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_follows: {
        Row: {
          created_at: string | null
          expert_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          expert_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          expert_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expert_follows_expert_id_fkey"
            columns: ["expert_id"]
            isOneToOne: false
            referencedRelation: "expert_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expert_follows_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expert_profiles: {
        Row: {
          ai_generated_disclaimer: string | null
          avatar_url: string | null
          bio: string | null
          claimed_at: string | null
          claimed_by: string | null
          created_at: string | null
          display_name: string
          employer: string | null
          follower_count: number | null
          id: string
          is_ai_generated: boolean | null
          is_claimed: boolean | null
          last_rankings_updated_at: string | null
          podcast_name: string | null
          podcast_url: string | null
          slug: string
          twitter_handle: string | null
          updated_at: string | null
          website_url: string | null
          youtube_url: string | null
        }
        Insert: {
          ai_generated_disclaimer?: string | null
          avatar_url?: string | null
          bio?: string | null
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string | null
          display_name: string
          employer?: string | null
          follower_count?: number | null
          id?: string
          is_ai_generated?: boolean | null
          is_claimed?: boolean | null
          last_rankings_updated_at?: string | null
          podcast_name?: string | null
          podcast_url?: string | null
          slug: string
          twitter_handle?: string | null
          updated_at?: string | null
          website_url?: string | null
          youtube_url?: string | null
        }
        Update: {
          ai_generated_disclaimer?: string | null
          avatar_url?: string | null
          bio?: string | null
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string | null
          display_name?: string
          employer?: string | null
          follower_count?: number | null
          id?: string
          is_ai_generated?: boolean | null
          is_claimed?: boolean | null
          last_rankings_updated_at?: string | null
          podcast_name?: string | null
          podcast_url?: string | null
          slug?: string
          twitter_handle?: string | null
          updated_at?: string | null
          website_url?: string | null
          youtube_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expert_profiles_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string | null
          follower_id: string
          following_id: string
        }
        Insert: {
          created_at?: string | null
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string | null
          follower_id?: string
          following_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      highlight_waiver_adds: {
        Row: {
          adds: number
          fetched_at: string
          player_id: string
          rank: number
          season: number
          week: number
        }
        Insert: {
          adds: number
          fetched_at: string
          player_id: string
          rank: number
          season: number
          week: number
        }
        Update: {
          adds?: number
          fetched_at?: string
          player_id?: string
          rank?: number
          season?: number
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "highlight_waiver_adds_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      job_pauses: {
        Row: {
          id: string
          job: string
          last_skipped_at: string | null
          league_id: string | null
          pause_action_id: string
          paused_at: string
          paused_by: string
          resume_action_id: string | null
          resumed_at: string | null
          resumed_by: string | null
          skipped_runs: number
        }
        Insert: {
          id?: string
          job: string
          last_skipped_at?: string | null
          league_id?: string | null
          pause_action_id: string
          paused_at: string
          paused_by: string
          resume_action_id?: string | null
          resumed_at?: string | null
          resumed_by?: string | null
          skipped_runs?: number
        }
        Update: {
          id?: string
          job?: string
          last_skipped_at?: string | null
          league_id?: string | null
          pause_action_id?: string
          paused_at?: string
          paused_by?: string
          resume_action_id?: string | null
          resumed_at?: string | null
          resumed_by?: string | null
          skipped_runs?: number
        }
        Relationships: [
          {
            foreignKeyName: "job_pauses_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_pauses_paused_by_fkey"
            columns: ["paused_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "job_pauses_resumed_by_fkey"
            columns: ["resumed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      league_chat: {
        Row: {
          context: string | null
          created_at: string | null
          id: string
          is_system: boolean | null
          league_id: string | null
          message: string
          user_id: string | null
        }
        Insert: {
          context?: string | null
          created_at?: string | null
          id?: string
          is_system?: boolean | null
          league_id?: string | null
          message: string
          user_id?: string | null
        }
        Update: {
          context?: string | null
          created_at?: string | null
          id?: string
          is_system?: boolean | null
          league_id?: string | null
          message?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "league_chat_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_chat_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      league_invites: {
        Row: {
          claimed_at: string | null
          claimed_by: string | null
          created_at: string
          created_by: string
          expires_at: string
          id: string
          invited_email: string | null
          invited_username: string | null
          last_sent_at: string | null
          league_id: string
          max_uses: number
          revoked_at: string | null
          target_team_id: string | null
          token: string
          use_count: number
        }
        Insert: {
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          created_by: string
          expires_at?: string
          id?: string
          invited_email?: string | null
          invited_username?: string | null
          last_sent_at?: string | null
          league_id: string
          max_uses?: number
          revoked_at?: string | null
          target_team_id?: string | null
          token?: string
          use_count?: number
        }
        Update: {
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          invited_email?: string | null
          invited_username?: string | null
          last_sent_at?: string | null
          league_id?: string
          max_uses?: number
          revoked_at?: string | null
          target_team_id?: string | null
          token?: string
          use_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "league_invites_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_invites_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_invites_target_team_id_fkey"
            columns: ["target_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_lists: {
        Row: {
          created_at: string | null
          id: string
          is_primary_board: boolean | null
          league_id: string
          list_id: string
          owner_id: string
          shared_with_league: boolean | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_primary_board?: boolean | null
          league_id: string
          list_id: string
          owner_id: string
          shared_with_league?: boolean | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_primary_board?: boolean | null
          league_id?: string
          list_id?: string
          owner_id?: string
          shared_with_league?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "league_lists_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_lists_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_lists_list_owner_fkey"
            columns: ["list_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id", "owner_id"]
          },
          {
            foreignKeyName: "league_lists_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      league_members: {
        Row: {
          faab_balance: number | null
          id: string
          is_autodraft: boolean | null
          is_placeholder: boolean | null
          joined_at: string | null
          league_id: string
          role: string
          team_id: string | null
          user_id: string | null
          waiver_priority: number | null
        }
        Insert: {
          faab_balance?: number | null
          id?: string
          is_autodraft?: boolean | null
          is_placeholder?: boolean | null
          joined_at?: string | null
          league_id: string
          role?: string
          team_id?: string | null
          user_id?: string | null
          waiver_priority?: number | null
        }
        Update: {
          faab_balance?: number | null
          id?: string
          is_autodraft?: boolean | null
          is_placeholder?: boolean | null
          joined_at?: string | null
          league_id?: string
          role?: string
          team_id?: string | null
          user_id?: string | null
          waiver_priority?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "league_members_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      league_player_pool: {
        Row: {
          league_id: string
          locked_until: string | null
          player_id: string
          state: string
          updated_at: string | null
          waivers_until: string | null
        }
        Insert: {
          league_id: string
          locked_until?: string | null
          player_id: string
          state?: string
          updated_at?: string | null
          waivers_until?: string | null
        }
        Update: {
          league_id?: string
          locked_until?: string | null
          player_id?: string
          state?: string
          updated_at?: string | null
          waivers_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "league_player_pool_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_player_pool_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      league_player_values: {
        Row: {
          computed_at: string
          league_id: string
          player_id: string
          preseason_missing: string | null
          preseason_points: number | null
          preseason_unscored: string[] | null
          projected_missing: string | null
          projected_points: number | null
          projected_unscored: string[] | null
          projection_fetched_at: string | null
          season: number
          season_games: number
          season_points: number | null
          week: number
        }
        Insert: {
          computed_at: string
          league_id: string
          player_id: string
          preseason_missing?: string | null
          preseason_points?: number | null
          preseason_unscored?: string[] | null
          projected_missing?: string | null
          projected_points?: number | null
          projected_unscored?: string[] | null
          projection_fetched_at?: string | null
          season: number
          season_games: number
          season_points?: number | null
          week: number
        }
        Update: {
          computed_at?: string
          league_id?: string
          player_id?: string
          preseason_missing?: string | null
          preseason_points?: number | null
          preseason_unscored?: string[] | null
          projected_missing?: string | null
          projected_points?: number | null
          projected_unscored?: string[] | null
          projection_fetched_at?: string | null
          season?: number
          season_games?: number
          season_points?: number | null
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "league_player_values_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_player_values_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_player_values_week_fk"
            columns: ["season", "week"]
            isOneToOne: false
            referencedRelation: "nfl_weeks"
            referencedColumns: ["season", "week"]
          },
        ]
      }
      league_rosters: {
        Row: {
          acquired_at: string | null
          acquisition_cost: number | null
          acquisition_type: string | null
          id: string
          ir_lock_until_week: number | null
          ir_placed_week: number | null
          league_id: string
          player_id: string
          slot_key: string | null
          team_id: string
        }
        Insert: {
          acquired_at?: string | null
          acquisition_cost?: number | null
          acquisition_type?: string | null
          id?: string
          ir_lock_until_week?: number | null
          ir_placed_week?: number | null
          league_id: string
          player_id: string
          slot_key?: string | null
          team_id: string
        }
        Update: {
          acquired_at?: string | null
          acquisition_cost?: number | null
          acquisition_type?: string | null
          id?: string
          ir_lock_until_week?: number | null
          ir_placed_week?: number | null
          league_id?: string
          player_id?: string
          slot_key?: string | null
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_rosters_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_rosters_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_rosters_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_stat_corrections: {
        Row: {
          event_ids: string[]
          id: string
          league_id: string
          matchup_id: string | null
          player_id: string
          player_points_after: number
          player_points_before: number | null
          recorded_at: string
          result_after: Json | null
          result_before: Json | null
          result_changed: boolean
          season: number
          slot: string
          stat_changes: Json
          team_id: string
          team_score_after: number | null
          team_score_before: number | null
          week: number
        }
        Insert: {
          event_ids: string[]
          id?: string
          league_id: string
          matchup_id?: string | null
          player_id: string
          player_points_after: number
          player_points_before?: number | null
          recorded_at?: string
          result_after?: Json | null
          result_before?: Json | null
          result_changed: boolean
          season: number
          slot: string
          stat_changes: Json
          team_id: string
          team_score_after?: number | null
          team_score_before?: number | null
          week: number
        }
        Update: {
          event_ids?: string[]
          id?: string
          league_id?: string
          matchup_id?: string | null
          player_id?: string
          player_points_after?: number
          player_points_before?: number | null
          recorded_at?: string
          result_after?: Json | null
          result_before?: Json | null
          result_changed?: boolean
          season?: number
          slot?: string
          stat_changes?: Json
          team_id?: string
          team_score_after?: number | null
          team_score_before?: number | null
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "league_stat_corrections_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_stat_corrections_league_id_season_week_fkey"
            columns: ["league_id", "season", "week"]
            isOneToOne: false
            referencedRelation: "league_weeks"
            referencedColumns: ["league_id", "season", "week"]
          },
          {
            foreignKeyName: "league_stat_corrections_matchup_id_fkey"
            columns: ["matchup_id"]
            isOneToOne: false
            referencedRelation: "matchups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_stat_corrections_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_stat_corrections_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_week_player_points: {
        Row: {
          league_id: string
          pending: string[]
          player_id: string
          points: number
          reason: string
          season: number
          slot: string
          source: string
          team_id: string
          updated_at: string
          week: number
        }
        Insert: {
          league_id: string
          pending?: string[]
          player_id: string
          points: number
          reason: string
          season: number
          slot: string
          source: string
          team_id: string
          updated_at?: string
          week: number
        }
        Update: {
          league_id?: string
          pending?: string[]
          player_id?: string
          points?: number
          reason?: string
          season?: number
          slot?: string
          source?: string
          team_id?: string
          updated_at?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "league_week_player_points_league_id_season_week_fkey"
            columns: ["league_id", "season", "week"]
            isOneToOne: false
            referencedRelation: "league_weeks"
            referencedColumns: ["league_id", "season", "week"]
          },
          {
            foreignKeyName: "league_week_player_points_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_week_player_points_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_weeks: {
        Row: {
          finalized_at: string | null
          id: string
          league_id: string
          median_score: number | null
          reopened_by_action_id: string | null
          scored_at: string | null
          scored_digest: string | null
          scoring_rules_action_id: string | null
          scoring_rules_snapshot: Json | null
          scoring_rules_source: string | null
          scoring_system_id: string | null
          season: number
          status: string
          waivers_processed_at: string | null
          week: number
        }
        Insert: {
          finalized_at?: string | null
          id?: string
          league_id: string
          median_score?: number | null
          reopened_by_action_id?: string | null
          scored_at?: string | null
          scored_digest?: string | null
          scoring_rules_action_id?: string | null
          scoring_rules_snapshot?: Json | null
          scoring_rules_source?: string | null
          scoring_system_id?: string | null
          season: number
          status?: string
          waivers_processed_at?: string | null
          week: number
        }
        Update: {
          finalized_at?: string | null
          id?: string
          league_id?: string
          median_score?: number | null
          reopened_by_action_id?: string | null
          scored_at?: string | null
          scored_digest?: string | null
          scoring_rules_action_id?: string | null
          scoring_rules_snapshot?: Json | null
          scoring_rules_source?: string | null
          scoring_system_id?: string | null
          season?: number
          status?: string
          waivers_processed_at?: string | null
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "league_weeks_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_weeks_reopened_by_action_id_fkey"
            columns: ["reopened_by_action_id"]
            isOneToOne: false
            referencedRelation: "commissioner_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_weeks_scoring_rules_action_id_fkey"
            columns: ["scoring_rules_action_id"]
            isOneToOne: false
            referencedRelation: "commissioner_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_weeks_scoring_system_id_fkey"
            columns: ["scoring_system_id"]
            isOneToOne: false
            referencedRelation: "scoring_systems"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_weeks_season_week_fkey"
            columns: ["season", "week"]
            isOneToOne: false
            referencedRelation: "nfl_weeks"
            referencedColumns: ["season", "week"]
          },
        ]
      }
      leagues: {
        Row: {
          archived_by: string | null
          avatar_url: string | null
          champion_team_id: string | null
          commissioner_note: string | null
          commissioner_note_updated_at: string | null
          commissioner_note_updated_by: string | null
          created_at: string | null
          creation_action_id: string | null
          deleted_at: string | null
          description: string | null
          faab_budget: number
          format: string
          id: string
          invite_code: string | null
          invite_slug: string | null
          is_active: boolean | null
          lineup_lock: string
          max_teams: number
          name: string
          owner_id: string
          playoff_start_week: number
          playoff_teams: number
          regular_season_weeks: number
          restored_at: string | null
          roster_settings: Json
          scoring_rules_snapshot: Json | null
          scoring_system_id: string | null
          season: number
          settings: Json
          status: string
          team_count: number
          trade_deadline_week: number | null
          trade_review: string
          updated_at: string | null
          waiver_next_run_at: string | null
          waiver_type: string
        }
        Insert: {
          archived_by?: string | null
          avatar_url?: string | null
          champion_team_id?: string | null
          commissioner_note?: string | null
          commissioner_note_updated_at?: string | null
          commissioner_note_updated_by?: string | null
          created_at?: string | null
          creation_action_id?: string | null
          deleted_at?: string | null
          description?: string | null
          faab_budget?: number
          format?: string
          id?: string
          invite_code?: string | null
          invite_slug?: string | null
          is_active?: boolean | null
          lineup_lock?: string
          max_teams?: number
          name: string
          owner_id: string
          playoff_start_week?: number
          playoff_teams?: number
          regular_season_weeks?: number
          restored_at?: string | null
          roster_settings?: Json
          scoring_rules_snapshot?: Json | null
          scoring_system_id?: string | null
          season: number
          settings?: Json
          status?: string
          team_count?: number
          trade_deadline_week?: number | null
          trade_review?: string
          updated_at?: string | null
          waiver_next_run_at?: string | null
          waiver_type?: string
        }
        Update: {
          archived_by?: string | null
          avatar_url?: string | null
          champion_team_id?: string | null
          commissioner_note?: string | null
          commissioner_note_updated_at?: string | null
          commissioner_note_updated_by?: string | null
          created_at?: string | null
          creation_action_id?: string | null
          deleted_at?: string | null
          description?: string | null
          faab_budget?: number
          format?: string
          id?: string
          invite_code?: string | null
          invite_slug?: string | null
          is_active?: boolean | null
          lineup_lock?: string
          max_teams?: number
          name?: string
          owner_id?: string
          playoff_start_week?: number
          playoff_teams?: number
          regular_season_weeks?: number
          restored_at?: string | null
          roster_settings?: Json
          scoring_rules_snapshot?: Json | null
          scoring_system_id?: string | null
          season?: number
          settings?: Json
          status?: string
          team_count?: number
          trade_deadline_week?: number | null
          trade_review?: string
          updated_at?: string | null
          waiver_next_run_at?: string | null
          waiver_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "leagues_archived_by_fkey"
            columns: ["archived_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leagues_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leagues_commissioner_note_updated_by_fkey"
            columns: ["commissioner_note_updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leagues_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leagues_scoring_system_id_fkey"
            columns: ["scoring_system_id"]
            isOneToOne: false
            referencedRelation: "scoring_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      lineup_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          result: Json
          team_id: string
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          result: Json
          team_id: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          result?: Json
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lineup_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lineup_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lineup_actions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      list_comments: {
        Row: {
          author_id: string
          body: string
          created_at: string | null
          deleted_at: string | null
          id: string
          list_id: string
          parent_id: string | null
          updated_at: string | null
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string | null
          deleted_at?: string | null
          id?: string
          list_id: string
          parent_id?: string | null
          updated_at?: string | null
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string | null
          deleted_at?: string | null
          id?: string
          list_id?: string
          parent_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "list_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "list_comments_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "list_comments_parent_comment_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "list_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      list_favorites: {
        Row: {
          created_at: string
          list_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          list_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          list_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_favorites_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "list_favorites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      list_folders: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          thumbnail_url: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
          thumbnail_url?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          thumbnail_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_folders_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      list_likes: {
        Row: {
          created_at: string | null
          list_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          list_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          list_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_likes_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "list_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      list_links: {
        Row: {
          created_at: string
          duration_label: string | null
          id: string
          kind: string
          list_id: string
          position: number
          source_label: string | null
          title: string | null
          updated_at: string
          url: string
        }
        Insert: {
          created_at?: string
          duration_label?: string | null
          id?: string
          kind: string
          list_id: string
          position?: number
          source_label?: string | null
          title?: string | null
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          duration_label?: string | null
          id?: string
          kind?: string
          list_id?: string
          position?: number
          source_label?: string | null
          title?: string | null
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_links_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      list_player_drafted: {
        Row: {
          drafted_at: string
          list_id: string
          player_id: string
          user_id: string
        }
        Insert: {
          drafted_at?: string
          list_id: string
          player_id: string
          user_id: string
        }
        Update: {
          drafted_at?: string
          list_id?: string
          player_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_player_drafted_list_player_fkey"
            columns: ["list_id", "player_id"]
            isOneToOne: false
            referencedRelation: "list_players"
            referencedColumns: ["list_id", "player_id"]
          },
          {
            foreignKeyName: "list_player_drafted_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      list_players: {
        Row: {
          added_at: string | null
          id: string
          list_id: string
          notes: string | null
          overall_rank: number | null
          player_id: string
          position: number
          previous_position?: number | null
          rank_in_tier: number | null
          slot: string | null
          tier: string | null
          updated_at: string | null
        }
        Insert: {
          added_at?: string | null
          id?: string
          list_id: string
          notes?: string | null
          overall_rank?: number | null
          player_id: string
          position: number
          previous_position?: number | null
          rank_in_tier?: number | null
          slot?: string | null
          tier?: string | null
          updated_at?: string | null
        }
        Update: {
          added_at?: string | null
          id?: string
          list_id?: string
          notes?: string | null
          overall_rank?: number | null
          player_id?: string
          position?: number
          previous_position?: number | null
          rank_in_tier?: number | null
          slot?: string | null
          tier?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "list_players_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "list_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      list_tags: {
        Row: {
          created_at: string | null
          list_id: string
          tag_id: string
        }
        Insert: {
          created_at?: string | null
          list_id: string
          tag_id: string
        }
        Update: {
          created_at?: string | null
          list_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_tags_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "list_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      lists: {
        Row: {
          ai_persona_id: string | null
          comments_enabled: boolean | null
          cover_color: string | null
          created_at: string | null
          deleted_at: string | null
          description: string | null
          folder_id: string | null
          hide_order: boolean | null
          id: string
          is_big_board: boolean | null
          is_favorited: boolean | null
          is_favorites: boolean
          is_private: boolean | null
          is_team: boolean | null
          like_count: number | null
          owner_id: string
          player_count: number | null
          position_filter: string | null
          ranking_mode: string
          roster_settings: Json | null
          scoring_format: string | null
          scoring_system_id: string | null
          slug: string
          thumbnail_url: string | null
          tiers_enabled: boolean | null
          title: string
          updated_at: string | null
          view_count: number | null
        }
        Insert: {
          ai_persona_id?: string | null
          comments_enabled?: boolean | null
          cover_color?: string | null
          created_at?: string | null
          deleted_at?: string | null
          description?: string | null
          folder_id?: string | null
          hide_order?: boolean | null
          id?: string
          is_big_board?: boolean | null
          is_favorited?: boolean | null
          is_favorites?: boolean
          is_private?: boolean | null
          is_team?: boolean | null
          like_count?: number | null
          owner_id: string
          player_count?: number | null
          position_filter?: string | null
          ranking_mode?: string
          roster_settings?: Json | null
          scoring_format?: string | null
          scoring_system_id?: string | null
          slug: string
          thumbnail_url?: string | null
          tiers_enabled?: boolean | null
          title: string
          updated_at?: string | null
          view_count?: number | null
        }
        Update: {
          ai_persona_id?: string | null
          comments_enabled?: boolean | null
          cover_color?: string | null
          created_at?: string | null
          deleted_at?: string | null
          description?: string | null
          folder_id?: string | null
          hide_order?: boolean | null
          id?: string
          is_big_board?: boolean | null
          is_favorited?: boolean | null
          is_favorites?: boolean
          is_private?: boolean | null
          is_team?: boolean | null
          like_count?: number | null
          owner_id?: string
          player_count?: number | null
          position_filter?: string | null
          ranking_mode?: string
          roster_settings?: Json | null
          scoring_format?: string | null
          scoring_system_id?: string | null
          slug?: string
          thumbnail_url?: string | null
          tiers_enabled?: boolean | null
          title?: string
          updated_at?: string | null
          view_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lists_ai_persona_id_fkey"
            columns: ["ai_persona_id"]
            isOneToOne: false
            referencedRelation: "ai_personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lists_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "list_folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lists_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lists_scoring_system_id_fkey"
            columns: ["scoring_system_id"]
            isOneToOne: false
            referencedRelation: "scoring_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      matchups: {
        Row: {
          away_score: number | null
          away_seed: number | null
          away_team_id: string | null
          created_at: string | null
          home_score: number | null
          home_seed: number | null
          home_team_id: string
          id: string
          is_overridden: boolean
          league_id: string
          override_action_id: string | null
          pairing_set_by_action_id: string | null
          result: string | null
          round_type: string
          season: number
          status: string
          updated_at: string | null
          week: number
        }
        Insert: {
          away_score?: number | null
          away_seed?: number | null
          away_team_id?: string | null
          created_at?: string | null
          home_score?: number | null
          home_seed?: number | null
          home_team_id: string
          id?: string
          is_overridden?: boolean
          league_id: string
          override_action_id?: string | null
          pairing_set_by_action_id?: string | null
          result?: string | null
          round_type?: string
          season: number
          status?: string
          updated_at?: string | null
          week: number
        }
        Update: {
          away_score?: number | null
          away_seed?: number | null
          away_team_id?: string | null
          created_at?: string | null
          home_score?: number | null
          home_seed?: number | null
          home_team_id?: string
          id?: string
          is_overridden?: boolean
          league_id?: string
          override_action_id?: string | null
          pairing_set_by_action_id?: string | null
          result?: string | null
          round_type?: string
          season?: number
          status?: string
          updated_at?: string | null
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "matchups_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matchups_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matchups_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matchups_league_week_fkey"
            columns: ["league_id", "season", "week"]
            isOneToOne: false
            referencedRelation: "league_weeks"
            referencedColumns: ["league_id", "season", "week"]
          },
          {
            foreignKeyName: "matchups_override_action_id_fkey"
            columns: ["override_action_id"]
            isOneToOne: false
            referencedRelation: "commissioner_actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matchups_pairing_set_by_action_id_fkey"
            columns: ["pairing_set_by_action_id"]
            isOneToOne: false
            referencedRelation: "commissioner_actions"
            referencedColumns: ["id"]
          },
        ]
      }
      nfl_games: {
        Row: {
          away_score: number | null
          away_team: string
          game_clock: string | null
          game_type: string | null
          home_score: number | null
          home_team: string
          id: string
          kickoff_at: string
          operator_hold: string | null
          operator_hold_at: string | null
          operator_hold_prior_status: string | null
          operator_release_at: string | null
          quarter: number | null
          season: number
          status: string | null
          updated_at: string | null
          week: number
        }
        Insert: {
          away_score?: number | null
          away_team: string
          game_clock?: string | null
          game_type?: string | null
          home_score?: number | null
          home_team: string
          id: string
          kickoff_at: string
          operator_hold?: string | null
          operator_hold_at?: string | null
          operator_hold_prior_status?: string | null
          operator_release_at?: string | null
          quarter?: number | null
          season: number
          status?: string | null
          updated_at?: string | null
          week: number
        }
        Update: {
          away_score?: number | null
          away_team?: string
          game_clock?: string | null
          game_type?: string | null
          home_score?: number | null
          home_team?: string
          id?: string
          kickoff_at?: string
          operator_hold?: string | null
          operator_hold_at?: string | null
          operator_hold_prior_status?: string | null
          operator_release_at?: string | null
          quarter?: number | null
          season?: number
          status?: string | null
          updated_at?: string | null
          week?: number
        }
        Relationships: []
      }
      nfl_weeks: {
        Row: {
          correction_window_default_ends_at: string | null
          correction_window_ends_at: string | null
          first_kickoff_at: string | null
          last_game_ends_at: string | null
          season: number
          starts_at: string
          week: number
        }
        Insert: {
          correction_window_default_ends_at?: string | null
          correction_window_ends_at?: string | null
          first_kickoff_at?: string | null
          last_game_ends_at?: string | null
          season: number
          starts_at: string
          week: number
        }
        Update: {
          correction_window_default_ends_at?: string | null
          correction_window_ends_at?: string | null
          first_kickoff_at?: string | null
          last_game_ends_at?: string | null
          season?: number
          starts_at?: string
          week?: number
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string | null
          data: Json | null
          id: string
          read: boolean | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string | null
          data?: Json | null
          id?: string
          read?: boolean | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string | null
          data?: Json | null
          id?: string
          read?: boolean | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      persona_content_items: {
        Row: {
          ai_persona_id: string
          content_hash: string
          extracted: Json
          id: string
          ingested_at: string | null
          published_at: string | null
          raw_excerpt: string | null
          source_id: string | null
          source_type: string | null
          source_url: string
          title: string | null
        }
        Insert: {
          ai_persona_id: string
          content_hash: string
          extracted: Json
          id?: string
          ingested_at?: string | null
          published_at?: string | null
          raw_excerpt?: string | null
          source_id?: string | null
          source_type?: string | null
          source_url: string
          title?: string | null
        }
        Update: {
          ai_persona_id?: string
          content_hash?: string
          extracted?: Json
          id?: string
          ingested_at?: string | null
          published_at?: string | null
          raw_excerpt?: string | null
          source_id?: string | null
          source_type?: string | null
          source_url?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "persona_content_items_ai_persona_id_fkey"
            columns: ["ai_persona_id"]
            isOneToOne: false
            referencedRelation: "ai_personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "persona_content_items_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "persona_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      persona_context: {
        Row: {
          ai_persona_id: string
          context: Json
          last_material_change_at: string | null
          rendered_md: string | null
          source_item_count: number | null
          updated_at: string | null
          version: number | null
        }
        Insert: {
          ai_persona_id: string
          context: Json
          last_material_change_at?: string | null
          rendered_md?: string | null
          source_item_count?: number | null
          updated_at?: string | null
          version?: number | null
        }
        Update: {
          ai_persona_id?: string
          context?: Json
          last_material_change_at?: string | null
          rendered_md?: string | null
          source_item_count?: number | null
          updated_at?: string | null
          version?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "persona_context_ai_persona_id_fkey"
            columns: ["ai_persona_id"]
            isOneToOne: true
            referencedRelation: "ai_personas"
            referencedColumns: ["id"]
          },
        ]
      }
      persona_context_versions: {
        Row: {
          ai_persona_id: string
          context: Json
          created_at: string | null
          id: string
          version: number
        }
        Insert: {
          ai_persona_id: string
          context: Json
          created_at?: string | null
          id?: string
          version: number
        }
        Update: {
          ai_persona_id?: string
          context?: Json
          created_at?: string | null
          id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "persona_context_versions_ai_persona_id_fkey"
            columns: ["ai_persona_id"]
            isOneToOne: false
            referencedRelation: "ai_personas"
            referencedColumns: ["id"]
          },
        ]
      }
      persona_posts: {
        Row: {
          ai_persona_id: string
          body_md: string
          citations: Json
          created_at: string | null
          dek: string | null
          deleted_at: string | null
          id: string
          kind: string
          list_id: string | null
          published_at: string | null
          slug: string
          status: string | null
          title: string
          view_count: number | null
        }
        Insert: {
          ai_persona_id: string
          body_md: string
          citations: Json
          created_at?: string | null
          dek?: string | null
          deleted_at?: string | null
          id?: string
          kind: string
          list_id?: string | null
          published_at?: string | null
          slug: string
          status?: string | null
          title: string
          view_count?: number | null
        }
        Update: {
          ai_persona_id?: string
          body_md?: string
          citations?: Json
          created_at?: string | null
          dek?: string | null
          deleted_at?: string | null
          id?: string
          kind?: string
          list_id?: string | null
          published_at?: string | null
          slug?: string
          status?: string | null
          title?: string
          view_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "persona_posts_ai_persona_id_fkey"
            columns: ["ai_persona_id"]
            isOneToOne: false
            referencedRelation: "ai_personas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "persona_posts_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      persona_source_rankings: {
        Row: {
          ai_persona_id: string
          id: string
          position: string | null
          raw_rankings: Json
          scoring: string | null
          scraped_at: string | null
          source_published_at: string | null
          source_url: string
        }
        Insert: {
          ai_persona_id: string
          id?: string
          position?: string | null
          raw_rankings: Json
          scoring?: string | null
          scraped_at?: string | null
          source_published_at?: string | null
          source_url: string
        }
        Update: {
          ai_persona_id?: string
          id?: string
          position?: string | null
          raw_rankings?: Json
          scoring?: string | null
          scraped_at?: string | null
          source_published_at?: string | null
          source_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "persona_source_rankings_ai_persona_id_fkey"
            columns: ["ai_persona_id"]
            isOneToOne: false
            referencedRelation: "ai_personas"
            referencedColumns: ["id"]
          },
        ]
      }
      persona_sources: {
        Row: {
          ai_persona_id: string
          created_at: string | null
          deleted_at: string | null
          etag: string | null
          id: string
          is_active: boolean | null
          is_paywalled: boolean | null
          label: string | null
          last_checked_at: string | null
          last_item_published_at: string | null
          last_listing_hash: string | null
          type: string
          url: string
        }
        Insert: {
          ai_persona_id: string
          created_at?: string | null
          deleted_at?: string | null
          etag?: string | null
          id?: string
          is_active?: boolean | null
          is_paywalled?: boolean | null
          label?: string | null
          last_checked_at?: string | null
          last_item_published_at?: string | null
          last_listing_hash?: string | null
          type: string
          url: string
        }
        Update: {
          ai_persona_id?: string
          created_at?: string | null
          deleted_at?: string | null
          etag?: string | null
          id?: string
          is_active?: boolean | null
          is_paywalled?: boolean | null
          label?: string | null
          last_checked_at?: string | null
          last_item_published_at?: string | null
          last_listing_hash?: string | null
          type?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "persona_sources_ai_persona_id_fkey"
            columns: ["ai_persona_id"]
            isOneToOne: false
            referencedRelation: "ai_personas"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_operator_actions: {
        Row: {
          action_id: string
          actor_id: string
          after: Json | null
          before: Json | null
          created_at: string
          id: string
          league_id: string | null
          metadata: Json | null
          reason: string | null
          scope: string
          verb: string
        }
        Insert: {
          action_id: string
          actor_id: string
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          league_id?: string | null
          metadata?: Json | null
          reason?: string | null
          scope: string
          verb: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          league_id?: string | null
          metadata?: Json | null
          reason?: string | null
          scope?: string
          verb?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_operator_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_news: {
        Row: {
          external_id: string
          fetched_at: string
          headline: string
          id: string
          published_at: string
          source_key: string
          source_label: string
          url: string
        }
        Insert: {
          external_id: string
          fetched_at?: string
          headline: string
          id?: string
          published_at: string
          source_key: string
          source_label: string
          url: string
        }
        Update: {
          external_id?: string
          fetched_at?: string
          headline?: string
          id?: string
          published_at?: string
          source_key?: string
          source_label?: string
          url?: string
        }
        Relationships: []
      }
      player_news_players: {
        Row: {
          news_id: string
          player_id: string
          rule: string
        }
        Insert: {
          news_id: string
          player_id: string
          rule: string
        }
        Update: {
          news_id?: string
          player_id?: string
          rule?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_news_players_news_id_fkey"
            columns: ["news_id"]
            isOneToOne: false
            referencedRelation: "player_news"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_news_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_stat_lines: {
        Row: {
          first_seen_at: string
          game_date: string | null
          game_id: string | null
          line_hash: string
          meta: Json
          opponent: string | null
          player_id: string
          position: string | null
          season: number
          season_type: string
          source: string
          source_updated_at: string | null
          stats: Json
          team: string | null
          updated_at: string
          week: number
        }
        Insert: {
          first_seen_at: string
          game_date?: string | null
          game_id?: string | null
          line_hash: string
          meta: Json
          opponent?: string | null
          player_id: string
          position?: string | null
          season: number
          season_type: string
          source: string
          source_updated_at?: string | null
          stats: Json
          team?: string | null
          updated_at: string
          week: number
        }
        Update: {
          first_seen_at?: string
          game_date?: string | null
          game_id?: string | null
          line_hash?: string
          meta?: Json
          opponent?: string | null
          player_id?: string
          position?: string | null
          season?: number
          season_type?: string
          source?: string
          source_updated_at?: string | null
          stats?: Json
          team?: string | null
          updated_at?: string
          week?: number
        }
        Relationships: []
      }
      player_stats: {
        Row: {
          advanced: Json
          def_2pt_return: number | null
          def_block: number | null
          def_fumble_recoveries: number | null
          def_interceptions: number | null
          def_points_allowed: number | null
          def_return_td: number | null
          def_sacks: number | null
          def_safeties: number | null
          def_tds: number | null
          def_yards_allowed: number | null
          fg_0_39: number | null
          fg_60_plus: number | null
          fg_attempted: number | null
          fg_made: number | null
          fg_made_40_plus: number | null
          fg_made_50_plus: number | null
          fg_missed: number | null
          fumble_recovery_td: number | null
          fumbles_lost: number | null
          game_clock: string | null
          game_id: string | null
          game_quarter: number | null
          id: string
          interceptions: number | null
          is_live: boolean | null
          pass_2pt: number | null
          pass_attempts: number | null
          pass_completions: number | null
          pass_tds: number | null
          pass_yards: number | null
          pat_missed: number | null
          player_game_status: string | null
          player_id: string | null
          rec_2pt: number | null
          receiving_tds: number | null
          receiving_yards: number | null
          receptions: number | null
          return_td: number | null
          rush_2pt: number | null
          rush_attempts: number | null
          rush_tds: number | null
          rush_yards: number | null
          sacks_taken: number | null
          season: number
          source: string | null
          stat_type: string
          targets: number | null
          team: string | null
          two_point_conversions: number | null
          updated_at: string | null
          week: number | null
          xp_attempted: number | null
          xp_made: number | null
        }
        Insert: {
          advanced?: Json
          def_2pt_return?: number | null
          def_block?: number | null
          def_fumble_recoveries?: number | null
          def_interceptions?: number | null
          def_points_allowed?: number | null
          def_return_td?: number | null
          def_sacks?: number | null
          def_safeties?: number | null
          def_tds?: number | null
          def_yards_allowed?: number | null
          fg_0_39?: number | null
          fg_60_plus?: number | null
          fg_attempted?: number | null
          fg_made?: number | null
          fg_made_40_plus?: number | null
          fg_made_50_plus?: number | null
          fg_missed?: number | null
          fumble_recovery_td?: number | null
          fumbles_lost?: number | null
          game_clock?: string | null
          game_id?: string | null
          game_quarter?: number | null
          id?: string
          interceptions?: number | null
          is_live?: boolean | null
          pass_2pt?: number | null
          pass_attempts?: number | null
          pass_completions?: number | null
          pass_tds?: number | null
          pass_yards?: number | null
          pat_missed?: number | null
          player_game_status?: string | null
          player_id?: string | null
          rec_2pt?: number | null
          receiving_tds?: number | null
          receiving_yards?: number | null
          receptions?: number | null
          return_td?: number | null
          rush_2pt?: number | null
          rush_attempts?: number | null
          rush_tds?: number | null
          rush_yards?: number | null
          sacks_taken?: number | null
          season: number
          source?: string | null
          stat_type?: string
          targets?: number | null
          team?: string | null
          two_point_conversions?: number | null
          updated_at?: string | null
          week?: number | null
          xp_attempted?: number | null
          xp_made?: number | null
        }
        Update: {
          advanced?: Json
          def_2pt_return?: number | null
          def_block?: number | null
          def_fumble_recoveries?: number | null
          def_interceptions?: number | null
          def_points_allowed?: number | null
          def_return_td?: number | null
          def_sacks?: number | null
          def_safeties?: number | null
          def_tds?: number | null
          def_yards_allowed?: number | null
          fg_0_39?: number | null
          fg_60_plus?: number | null
          fg_attempted?: number | null
          fg_made?: number | null
          fg_made_40_plus?: number | null
          fg_made_50_plus?: number | null
          fg_missed?: number | null
          fumble_recovery_td?: number | null
          fumbles_lost?: number | null
          game_clock?: string | null
          game_id?: string | null
          game_quarter?: number | null
          id?: string
          interceptions?: number | null
          is_live?: boolean | null
          pass_2pt?: number | null
          pass_attempts?: number | null
          pass_completions?: number | null
          pass_tds?: number | null
          pass_yards?: number | null
          pat_missed?: number | null
          player_game_status?: string | null
          player_id?: string | null
          rec_2pt?: number | null
          receiving_tds?: number | null
          receiving_yards?: number | null
          receptions?: number | null
          return_td?: number | null
          rush_2pt?: number | null
          rush_attempts?: number | null
          rush_tds?: number | null
          rush_yards?: number | null
          sacks_taken?: number | null
          season?: number
          source?: string | null
          stat_type?: string
          targets?: number | null
          team?: string | null
          two_point_conversions?: number | null
          updated_at?: string | null
          week?: number | null
          xp_attempted?: number | null
          xp_made?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "player_stats_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "nfl_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_stats_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_usage: {
        Row: {
          player_id: string
          season: number
          snap_pct: number | null
          target_share: number | null
          updated_at: string
        }
        Insert: {
          player_id: string
          season: number
          snap_pct?: number | null
          target_share?: number | null
          updated_at?: string
        }
        Update: {
          player_id?: string
          season?: number
          snap_pct?: number | null
          target_share?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_usage_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      player_weekly_projections: {
        Row: {
          fetched_at: string
          player_id: string
          raw_stats: Json
          season: number
          source: string
          source_updated_at: string | null
          stats: Json
          week: number
        }
        Insert: {
          fetched_at: string
          player_id: string
          raw_stats: Json
          season: number
          source: string
          source_updated_at?: string | null
          stats: Json
          week: number
        }
        Update: {
          fetched_at?: string
          player_id?: string
          raw_stats?: Json
          season?: number
          source?: string
          source_updated_at?: string | null
          stats?: Json
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "player_weekly_projections_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_weekly_projections_week_fk"
            columns: ["season", "week"]
            isOneToOne: false
            referencedRelation: "nfl_weeks"
            referencedColumns: ["season", "week"]
          },
        ]
      }
      players: {
        Row: {
          adp: number | null
          auction_updated_at: string | null
          auction_value: number | null
          birth_date: string | null
          bye_week: number | null
          college: string | null
          depth_chart_order: number | null
          depth_chart_position: string | null
          draft_pick: number | null
          draft_round: number | null
          draft_year: number | null
          espn_id: string | null
          experience_years: number | null
          first_name: string | null
          forty_time: number | null
          full_name: string
          headshot_url: string | null
          height: string | null
          id: string
          injury_body_part: string | null
          injury_notes: string | null
          injury_start_date: string | null
          jersey_number: number | null
          last_name: string | null
          position: string
          practice_participation: string | null
          projected_games: number | null
          projected_pts_half_ppr: number | null
          projected_pts_ppr: number | null
          projected_pts_standard: number | null
          projected_stats: Json | null
          projections_season: number | null
          projections_updated_at: string | null
          search_name: string | null
          sleeper_id: string | null
          sos: number | null
          status: string | null
          team: string | null
          updated_at: string | null
          weight: number | null
        }
        Insert: {
          adp?: number | null
          auction_updated_at?: string | null
          auction_value?: number | null
          birth_date?: string | null
          bye_week?: number | null
          college?: string | null
          depth_chart_order?: number | null
          depth_chart_position?: string | null
          draft_pick?: number | null
          draft_round?: number | null
          draft_year?: number | null
          espn_id?: string | null
          experience_years?: number | null
          first_name?: string | null
          forty_time?: number | null
          full_name: string
          headshot_url?: string | null
          height?: string | null
          id: string
          injury_body_part?: string | null
          injury_notes?: string | null
          injury_start_date?: string | null
          jersey_number?: number | null
          last_name?: string | null
          position: string
          practice_participation?: string | null
          projected_games?: number | null
          projected_pts_half_ppr?: number | null
          projected_pts_ppr?: number | null
          projected_pts_standard?: number | null
          projected_stats?: Json | null
          projections_season?: number | null
          projections_updated_at?: string | null
          search_name?: string | null
          sleeper_id?: string | null
          sos?: number | null
          status?: string | null
          team?: string | null
          updated_at?: string | null
          weight?: number | null
        }
        Update: {
          adp?: number | null
          auction_updated_at?: string | null
          auction_value?: number | null
          birth_date?: string | null
          bye_week?: number | null
          college?: string | null
          depth_chart_order?: number | null
          depth_chart_position?: string | null
          draft_pick?: number | null
          draft_round?: number | null
          draft_year?: number | null
          espn_id?: string | null
          experience_years?: number | null
          first_name?: string | null
          forty_time?: number | null
          full_name?: string
          headshot_url?: string | null
          height?: string | null
          id?: string
          injury_body_part?: string | null
          injury_notes?: string | null
          injury_start_date?: string | null
          jersey_number?: number | null
          last_name?: string | null
          position?: string
          practice_participation?: string | null
          projected_games?: number | null
          projected_pts_half_ppr?: number | null
          projected_pts_ppr?: number | null
          projected_pts_standard?: number | null
          projected_stats?: Json | null
          projections_season?: number | null
          projections_updated_at?: string | null
          search_name?: string | null
          sleeper_id?: string | null
          sos?: number | null
          status?: string | null
          team?: string | null
          updated_at?: string | null
          weight?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string | null
          cred_rank: number | null
          cred_score: number | null
          follower_count: number | null
          following_count: number | null
          id: string
          is_admin: boolean
          is_pro: boolean | null
          stripe_customer_id: string | null
          subscription_status: string | null
          updated_at: string | null
          username: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          cred_rank?: number | null
          cred_score?: number | null
          follower_count?: number | null
          following_count?: number | null
          id: string
          is_admin?: boolean
          is_pro?: boolean | null
          stripe_customer_id?: string | null
          subscription_status?: string | null
          updated_at?: string | null
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          cred_rank?: number | null
          cred_score?: number | null
          follower_count?: number | null
          following_count?: number | null
          id?: string
          is_admin?: boolean
          is_pro?: boolean | null
          stripe_customer_id?: string | null
          subscription_status?: string | null
          updated_at?: string | null
          username?: string
        }
        Relationships: []
      }
      ranking_history: {
        Row: {
          changed_at: string | null
          id: string
          list_id: string | null
          new_rank: number | null
          old_rank: number | null
          player_id: string | null
        }
        Insert: {
          changed_at?: string | null
          id?: string
          list_id?: string | null
          new_rank?: number | null
          old_rank?: number | null
          player_id?: string | null
        }
        Update: {
          changed_at?: string | null
          id?: string
          list_id?: string | null
          new_rank?: number | null
          old_rank?: number | null
          player_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ranking_history_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ranking_history_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_hits: {
        Row: {
          bucket: string
          hits: string[]
          scope: string
          updated_at: string
          user_id: string
        }
        Insert: {
          bucket: string
          hits?: string[]
          scope: string
          updated_at?: string
          user_id: string
        }
        Update: {
          bucket?: string
          hits?: string[]
          scope?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rate_limit_hits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      research_configs: {
        Row: {
          columns: Json
          created_at: string | null
          filters: Json
          id: string
          name: string
          owner_id: string
          position_filter: string | null
          scoring_system_id: string | null
          sort_by: string | null
          sort_direction: string | null
          updated_at: string | null
        }
        Insert: {
          columns?: Json
          created_at?: string | null
          filters?: Json
          id?: string
          name: string
          owner_id: string
          position_filter?: string | null
          scoring_system_id?: string | null
          sort_by?: string | null
          sort_direction?: string | null
          updated_at?: string | null
        }
        Update: {
          columns?: Json
          created_at?: string | null
          filters?: Json
          id?: string
          name?: string
          owner_id?: string
          position_filter?: string | null
          scoring_system_id?: string | null
          sort_by?: string | null
          sort_direction?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "research_configs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "research_configs_scoring_system_id_fkey"
            columns: ["scoring_system_id"]
            isOneToOne: false
            referencedRelation: "scoring_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          kind: string
          league_id: string
          result: Json
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          kind: string
          league_id: string
          result: Json
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          kind?: string
          league_id?: string
          result?: Json
        }
        Relationships: [
          {
            foreignKeyName: "schedule_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schedule_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      score_fanout: {
        Row: {
          claim_token: string | null
          claimed_at: string | null
          deferred_until: string | null
          enqueued_at: string
          player_id: string
          season: number
          week: number
        }
        Insert: {
          claim_token?: string | null
          claimed_at?: string | null
          deferred_until?: string | null
          enqueued_at?: string
          player_id: string
          season: number
          week: number
        }
        Update: {
          claim_token?: string | null
          claimed_at?: string | null
          deferred_until?: string | null
          enqueued_at?: string
          player_id?: string
          season?: number
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "score_fanout_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      scoring_systems: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_system_default: boolean | null
          is_template: boolean
          name: string
          owner_id: string | null
          rules: Json
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_system_default?: boolean | null
          is_template?: boolean
          name: string
          owner_id?: string | null
          rules: Json
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_system_default?: boolean | null
          is_template?: boolean
          name?: string
          owner_id?: string | null
          rules?: Json
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scoring_systems_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      start_sit_questions: {
        Row: {
          context_note: string | null
          correct_player: string | null
          created_at: string | null
          id: string
          is_voided: boolean | null
          player_a_id: string
          player_b_id: string
          poster_id: string
          resolved_at: string | null
          scoring_system_id: string | null
          season: number
          vote_count_a: number | null
          vote_count_b: number | null
          voting_closes_at: string
          week: number
        }
        Insert: {
          context_note?: string | null
          correct_player?: string | null
          created_at?: string | null
          id?: string
          is_voided?: boolean | null
          player_a_id: string
          player_b_id: string
          poster_id: string
          resolved_at?: string | null
          scoring_system_id?: string | null
          season: number
          vote_count_a?: number | null
          vote_count_b?: number | null
          voting_closes_at: string
          week: number
        }
        Update: {
          context_note?: string | null
          correct_player?: string | null
          created_at?: string | null
          id?: string
          is_voided?: boolean | null
          player_a_id?: string
          player_b_id?: string
          poster_id?: string
          resolved_at?: string | null
          scoring_system_id?: string | null
          season?: number
          vote_count_a?: number | null
          vote_count_b?: number | null
          voting_closes_at?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "start_sit_questions_player_a_id_fkey"
            columns: ["player_a_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "start_sit_questions_player_b_id_fkey"
            columns: ["player_b_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "start_sit_questions_poster_id_fkey"
            columns: ["poster_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "start_sit_questions_scoring_system_id_fkey"
            columns: ["scoring_system_id"]
            isOneToOne: false
            referencedRelation: "scoring_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      start_sit_votes: {
        Row: {
          cred_points_earned: number | null
          id: string
          is_correct: boolean | null
          question_id: string
          voted_at: string | null
          voted_for: string
          voter_id: string
        }
        Insert: {
          cred_points_earned?: number | null
          id?: string
          is_correct?: boolean | null
          question_id: string
          voted_at?: string | null
          voted_for: string
          voter_id: string
        }
        Update: {
          cred_points_earned?: number | null
          id?: string
          is_correct?: boolean | null
          question_id?: string
          voted_at?: string | null
          voted_for?: string
          voter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "start_sit_votes_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "start_sit_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "start_sit_votes_voter_id_fkey"
            columns: ["voter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stat_correction_events: {
        Row: {
          applied_at: string | null
          detected_at: string
          game_id: string | null
          id: string
          new_value: number | null
          old_value: number | null
          player_id: string
          season: number
          source: string
          stat_key: string
          week: number
          week_state: string
        }
        Insert: {
          applied_at?: string | null
          detected_at: string
          game_id?: string | null
          id?: string
          new_value?: number | null
          old_value?: number | null
          player_id: string
          season: number
          source: string
          stat_key: string
          week: number
          week_state: string
        }
        Update: {
          applied_at?: string | null
          detected_at?: string
          game_id?: string | null
          id?: string
          new_value?: number | null
          old_value?: number | null
          player_id?: string
          season?: number
          source?: string
          stat_key?: string
          week?: number
          week_state?: string
        }
        Relationships: [
          {
            foreignKeyName: "stat_correction_events_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      stat_fix_lines: {
        Row: {
          after_value: number
          before_value: number
          fix_id: string
          player_id: string
          season: number
          stat_key: string
          week: number
        }
        Insert: {
          after_value: number
          before_value: number
          fix_id: string
          player_id: string
          season: number
          stat_key: string
          week: number
        }
        Update: {
          after_value?: number
          before_value?: number
          fix_id?: string
          player_id?: string
          season?: number
          stat_key?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "stat_fix_lines_fix_id_fkey"
            columns: ["fix_id"]
            isOneToOne: false
            referencedRelation: "stat_fixes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stat_fix_lines_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      stat_fix_rescores: {
        Row: {
          applied_at: string
          fix_id: string
          id: string
          league_id: string
          players_changed: number
          result: Json
          scores_changed: number
          season: number
          week: number
        }
        Insert: {
          applied_at?: string
          fix_id: string
          id?: string
          league_id: string
          players_changed: number
          result: Json
          scores_changed: number
          season: number
          week: number
        }
        Update: {
          applied_at?: string
          fix_id?: string
          id?: string
          league_id?: string
          players_changed?: number
          result?: Json
          scores_changed?: number
          season?: number
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "stat_fix_rescores_fix_id_fkey"
            columns: ["fix_id"]
            isOneToOne: false
            referencedRelation: "stat_fixes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stat_fix_rescores_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      stat_fixes: {
        Row: {
          created_at: string
          id: string
          landed_at: string
          reason: string
          season: number
          written_at: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          landed_at: string
          reason: string
          season: number
          written_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          landed_at?: string
          reason?: string
          season?: number
          written_at?: string | null
        }
        Relationships: []
      }
      system_flags: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      tags: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          is_system_tag: boolean | null
          name: string
          slug: string
          use_count: number | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_system_tag?: boolean | null
          name: string
          slug: string
          use_count?: number | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          is_system_tag?: boolean | null
          name?: string
          slug?: string
          use_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tags_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_autopilot: {
        Row: {
          is_on: boolean
          set_at: string
          team_id: string
        }
        Insert: {
          is_on: boolean
          set_at: string
          team_id: string
        }
        Update: {
          is_on?: boolean
          set_at?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_autopilot_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_lineups: {
        Row: {
          bench: Json
          edited_by_commish: boolean
          id: string
          locked_at: string | null
          season: number
          set_at: string | null
          slot_map: Json | null
          starters: Json
          team_id: string
          total_points: number | null
          week: number
        }
        Insert: {
          bench: Json
          edited_by_commish?: boolean
          id?: string
          locked_at?: string | null
          season: number
          set_at?: string | null
          slot_map?: Json | null
          starters: Json
          team_id: string
          total_points?: number | null
          week: number
        }
        Update: {
          bench?: Json
          edited_by_commish?: boolean
          id?: string
          locked_at?: string | null
          season?: number
          set_at?: string | null
          slot_map?: Json | null
          starters?: Json
          team_id?: string
          total_points?: number | null
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "team_lineups_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_managers: {
        Row: {
          end_reason: string | null
          ended_at: string | null
          ended_by: string | null
          ended_week: number | null
          id: string
          league_id: string
          role: string
          started_at: string
          started_week: number | null
          team_id: string
          user_id: string
        }
        Insert: {
          end_reason?: string | null
          ended_at?: string | null
          ended_by?: string | null
          ended_week?: number | null
          id?: string
          league_id: string
          role?: string
          started_at?: string
          started_week?: number | null
          team_id: string
          user_id: string
        }
        Update: {
          end_reason?: string | null
          ended_at?: string | null
          ended_by?: string | null
          ended_week?: number | null
          id?: string
          league_id?: string
          role?: string
          started_at?: string
          started_week?: number | null
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_managers_ended_by_fkey"
            columns: ["ended_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_managers_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_managers_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_managers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_week_results: {
        Row: {
          h2h_result: string | null
          id: string
          is_final: boolean
          league_id: string
          median_result: string | null
          opponent_team_id: string | null
          points: number
          season: number
          second_opponent_team_id: string | null
          second_result: string | null
          team_id: string
          week: number
        }
        Insert: {
          h2h_result?: string | null
          id?: string
          is_final?: boolean
          league_id: string
          median_result?: string | null
          opponent_team_id?: string | null
          points?: number
          season: number
          second_opponent_team_id?: string | null
          second_result?: string | null
          team_id: string
          week: number
        }
        Update: {
          h2h_result?: string | null
          id?: string
          is_final?: boolean
          league_id?: string
          median_result?: string | null
          opponent_team_id?: string | null
          points?: number
          season?: number
          second_opponent_team_id?: string | null
          second_result?: string | null
          team_id?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "team_week_results_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_week_results_league_week_fkey"
            columns: ["league_id", "season", "week"]
            isOneToOne: false
            referencedRelation: "league_weeks"
            referencedColumns: ["league_id", "season", "week"]
          },
          {
            foreignKeyName: "team_week_results_opponent_team_id_fkey"
            columns: ["opponent_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_week_results_second_opponent_team_id_fkey"
            columns: ["second_opponent_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_week_results_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string | null
          id: string
          league_id: string | null
          list_id: string | null
          losses: number | null
          name: string
          owner_id: string
          scoring_system_id: string | null
          status: string
          total_points: number | null
          updated_at: string | null
          wins: number | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          league_id?: string | null
          list_id?: string | null
          losses?: number | null
          name: string
          owner_id: string
          scoring_system_id?: string | null
          status?: string
          total_points?: number | null
          updated_at?: string | null
          wins?: number | null
        }
        Update: {
          created_at?: string | null
          id?: string
          league_id?: string | null
          list_id?: string | null
          losses?: number | null
          name?: string
          owner_id?: string
          scoring_system_id?: string | null
          status?: string
          total_points?: number | null
          updated_at?: string | null
          wins?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "teams_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teams_scoring_system_id_fkey"
            columns: ["scoring_system_id"]
            isOneToOne: false
            referencedRelation: "scoring_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          result: Json
          team_id: string
          verb: string
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          result: Json
          team_id: string
          verb: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          result?: Json
          team_id?: string
          verb?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_actions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_drops: {
        Row: {
          created_at: string
          id: string
          player_id: string
          team_id: string
          trade_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          player_id: string
          team_id: string
          trade_id: string
        }
        Update: {
          created_at?: string
          id?: string
          player_id?: string
          team_id?: string
          trade_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_drops_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_drops_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_drops_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_items: {
        Row: {
          faab_amount: number | null
          from_team_id: string
          id: string
          player_id: string | null
          to_team_id: string
          trade_id: string
        }
        Insert: {
          faab_amount?: number | null
          from_team_id: string
          id?: string
          player_id?: string | null
          to_team_id: string
          trade_id: string
        }
        Update: {
          faab_amount?: number | null
          from_team_id?: string
          id?: string
          player_id?: string | null
          to_team_id?: string
          trade_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_items_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_items_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_items_to_team_id_fkey"
            columns: ["to_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_items_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id"]
          },
        ]
      }
      trade_votes: {
        Row: {
          created_at: string
          id: string
          team_id: string
          trade_id: string
          updated_at: string
          vote: string
          voter_id: string
        }
        Insert: {
          created_at: string
          id?: string
          team_id: string
          trade_id: string
          updated_at: string
          vote: string
          voter_id: string
        }
        Update: {
          created_at?: string
          id?: string
          team_id?: string
          trade_id?: string
          updated_at?: string
          vote?: string
          voter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trade_votes_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_votes_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trade_votes_voter_id_fkey"
            columns: ["voter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trades: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          action_id: string
          countered_from: string | null
          created_at: string
          execute_after: string | null
          id: string
          league_id: string
          note: string | null
          proposed_by: string
          proposer_team_id: string
          recipient_team_id: string
          resolved_at: string | null
          resolved_by: string | null
          review_deadline: string | null
          status: string
          status_reason: string | null
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          action_id: string
          countered_from?: string | null
          created_at?: string
          execute_after?: string | null
          id?: string
          league_id: string
          note?: string | null
          proposed_by: string
          proposer_team_id: string
          recipient_team_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          review_deadline?: string | null
          status?: string
          status_reason?: string | null
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          action_id?: string
          countered_from?: string | null
          created_at?: string
          execute_after?: string | null
          id?: string
          league_id?: string
          note?: string | null
          proposed_by?: string
          proposer_team_id?: string
          recipient_team_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          review_deadline?: string | null
          status?: string
          status_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trades_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trades_countered_from_fkey"
            columns: ["countered_from"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trades_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trades_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trades_proposer_team_id_fkey"
            columns: ["proposer_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trades_recipient_team_id_fkey"
            columns: ["recipient_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trades_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          action_id: string | null
          created_at: string | null
          id: string
          initiated_by: string | null
          initiator_team_id: string | null
          league_id: string
          payload: Json
          related_action_id: string | null
          status: string
          type: string
          week: number | null
        }
        Insert: {
          action_id?: string | null
          created_at?: string | null
          id?: string
          initiated_by?: string | null
          initiator_team_id?: string | null
          league_id: string
          payload: Json
          related_action_id?: string | null
          status?: string
          type: string
          week?: number | null
        }
        Update: {
          action_id?: string | null
          created_at?: string | null
          id?: string
          initiated_by?: string | null
          initiator_team_id?: string | null
          league_id?: string
          payload?: Json
          related_action_id?: string | null
          status?: string
          type?: string
          week?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_initiator_team_id_fkey"
            columns: ["initiator_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_related_action_id_fkey"
            columns: ["related_action_id"]
            isOneToOne: false
            referencedRelation: "commissioner_actions"
            referencedColumns: ["id"]
          },
        ]
      }
      video_players: {
        Row: {
          confidence: number
          focus: string
          player_id: string
          rule: string
          video_id: string
        }
        Insert: {
          confidence: number
          focus: string
          player_id: string
          rule: string
          video_id: string
        }
        Update: {
          confidence?: number
          focus?: string
          player_id?: string
          rule?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_players_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["youtube_id"]
          },
        ]
      }
      video_sources: {
        Row: {
          is_active: boolean
          key: string
          kind: string
          label: string
          last_published_at: string | null
          nfl_team: string | null
          updated_at: string
          uploads_playlist_id: string
          youtube_channel_id: string
        }
        Insert: {
          is_active?: boolean
          key: string
          kind: string
          label: string
          last_published_at?: string | null
          nfl_team?: string | null
          updated_at?: string
          uploads_playlist_id: string
          youtube_channel_id: string
        }
        Update: {
          is_active?: boolean
          key?: string
          kind?: string
          label?: string
          last_published_at?: string | null
          nfl_team?: string | null
          updated_at?: string
          uploads_playlist_id?: string
          youtube_channel_id?: string
        }
        Relationships: []
      }
      video_teams: {
        Row: {
          nfl_team: string
          video_id: string
        }
        Insert: {
          nfl_team: string
          video_id: string
        }
        Update: {
          nfl_team?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_teams_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["youtube_id"]
          },
        ]
      }
      videos: {
        Row: {
          college: boolean
          duration_s: number | null
          game_id: string | null
          hidden_at: string | null
          is_short: boolean
          last_checked_at: string
          published_at: string
          removed_at: string | null
          season: number | null
          source_key: string
          thumbnail_url: string
          title: string
          type: string
          week: number | null
          youtube_id: string
        }
        Insert: {
          college?: boolean
          duration_s?: number | null
          game_id?: string | null
          hidden_at?: string | null
          is_short?: boolean
          last_checked_at: string
          published_at: string
          removed_at?: string | null
          season?: number | null
          source_key: string
          thumbnail_url: string
          title: string
          type: string
          week?: number | null
          youtube_id: string
        }
        Update: {
          college?: boolean
          duration_s?: number | null
          game_id?: string | null
          hidden_at?: string | null
          is_short?: boolean
          last_checked_at?: string
          published_at?: string
          removed_at?: string | null
          season?: number | null
          source_key?: string
          thumbnail_url?: string
          title?: string
          type?: string
          week?: number | null
          youtube_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "videos_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "nfl_games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "videos_source_key_fkey"
            columns: ["source_key"]
            isOneToOne: false
            referencedRelation: "video_sources"
            referencedColumns: ["key"]
          },
        ]
      }
      waiver_claim_actions: {
        Row: {
          action_id: string
          actor_id: string
          created_at: string
          id: string
          league_id: string
          result: Json
          team_id: string
          verb: string
        }
        Insert: {
          action_id: string
          actor_id: string
          created_at?: string
          id?: string
          league_id: string
          result: Json
          team_id: string
          verb: string
        }
        Update: {
          action_id?: string
          actor_id?: string
          created_at?: string
          id?: string
          league_id?: string
          result?: Json
          team_id?: string
          verb?: string
        }
        Relationships: [
          {
            foreignKeyName: "waiver_claim_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiver_claim_actions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiver_claim_actions_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      waiver_claims: {
        Row: {
          action_id: string
          add_player_id: string
          cancelled_at: string | null
          cancelled_by: string | null
          claim_order: number
          created_at: string
          created_by: string
          drop_player_id: string | null
          faab_bid: number
          id: string
          league_id: string
          priority: number | null
          process_at: string | null
          processed_at: string | null
          result_reason: string | null
          status: string
          team_id: string
        }
        Insert: {
          action_id: string
          add_player_id: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          claim_order?: number
          created_at?: string
          created_by: string
          drop_player_id?: string | null
          faab_bid?: number
          id?: string
          league_id: string
          priority?: number | null
          process_at?: string | null
          processed_at?: string | null
          result_reason?: string | null
          status?: string
          team_id: string
        }
        Update: {
          action_id?: string
          add_player_id?: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          claim_order?: number
          created_at?: string
          created_by?: string
          drop_player_id?: string | null
          faab_bid?: number
          id?: string
          league_id?: string
          priority?: number | null
          process_at?: string | null
          processed_at?: string | null
          result_reason?: string | null
          status?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "waiver_claims_add_player_id_fkey"
            columns: ["add_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiver_claims_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiver_claims_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiver_claims_drop_player_id_fkey"
            columns: ["drop_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiver_claims_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waiver_claims_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      waiver_runs: {
        Row: {
          attempts: number
          created_at: string
          id: string
          input: Json | null
          last_error: string | null
          league_id: string
          processed_at: string | null
          result: Json | null
          run_at: string
          status: string
          summary: Json | null
          updated_at: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          input?: Json | null
          last_error?: string | null
          league_id: string
          processed_at?: string | null
          result?: Json | null
          run_at: string
          status: string
          summary?: Json | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          input?: Json | null
          last_error?: string | null
          league_id?: string
          processed_at?: string | null
          result?: Json | null
          run_at?: string
          status?: string
          summary?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "waiver_runs_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_rankings: {
        Row: {
          accuracy_score: number | null
          cred_points_earned: number | null
          id: string
          position: string
          rankings: Json
          season: number
          submitted_at: string | null
          user_id: string
          week: number
        }
        Insert: {
          accuracy_score?: number | null
          cred_points_earned?: number | null
          id?: string
          position: string
          rankings: Json
          season: number
          submitted_at?: string | null
          user_id: string
          week: number
        }
        Update: {
          accuracy_score?: number | null
          cred_points_earned?: number | null
          id?: string
          position?: string
          rankings?: Json
          season?: number
          submitted_at?: string | null
          user_id?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "weekly_rankings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      active_game_window: {
        Row: {
          is_active: boolean | null
        }
        Relationships: []
      }
      consensus_rankings: {
        Row: {
          average_rank: number | null
          consensus_position_rank: number | null
          full_name: string | null
          player_id: string | null
          position: string | null
          ranker_count: number | null
          team: string | null
          weighted_rank: number | null
        }
        Relationships: [
          {
            foreignKeyName: "list_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_placeholder_seat: {
        Args: { p_league_id: string; p_team_name?: string }
        Returns: Json
      }
      admin_rescore_final_week: {
        Args: {
          p_action_id: string
          p_actor_id: string
          p_dry_run?: boolean
          p_league_id: string
          p_member_note: string
          p_reason: string
          p_teams: Json
          p_week: number
        }
        Returns: Json
      }
      applied_migration_versions: {
        Args: never
        Returns: {
          version: string
        }[]
      }
      apply_stat_fix_week: {
        Args: {
          p_dry_run?: boolean
          p_fix_id: string
          p_league_id: string
          p_teams: Json
          p_week: number
        }
        Returns: Json
      }
      archive_league: {
        Args: { p_league_id: string; p_reason?: string }
        Returns: Json
      }
      archive_league_internal: {
        Args: { p_at: string; p_league_id: string; p_reason: string }
        Returns: Json
      }
      assign_manager: {
        Args: { p_league_id: string; p_team_id: string; p_user_id: string }
        Returns: Json
      }
      caller_is_server_internal: { Args: never; Returns: boolean }
      claim_ai_generation: {
        Args: { p_feature: string; p_limit: number; p_user_id: string }
        Returns: {
          daily_limit: number
          is_allowed: boolean
          used_today: number
        }[]
      }
      claim_league_invite: { Args: { p_token: string }; Returns: Json }
      commish_change_setting: {
        Args: {
          p_action_id?: string
          p_key: string
          p_league_id: string
          p_reason?: string
          p_rescore?: boolean
          p_value?: Json
        }
        Returns: Json
      }
      commish_change_setting_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_key: string
          p_league_id: string
          p_reason: string
          p_rescore: boolean
          p_value: Json
        }
        Returns: Json
      }
      commish_edit_bracket: {
        Args: {
          p_action_id?: string
          p_away?: string
          p_home: string
          p_league_id: string
          p_matchup_id: string
          p_reason?: string
        }
        Returns: Json
      }
      commish_edit_bracket_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_away: string
          p_home: string
          p_league_id: string
          p_matchup_id: string
          p_reason: string
        }
        Returns: Json
      }
      commish_edit_faab: {
        Args: {
          p_action_id?: string
          p_balance?: number
          p_league_id: string
          p_reason?: string
          p_team_id: string
        }
        Returns: Json
      }
      commish_edit_faab_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_balance: number
          p_league_id: string
          p_reason: string
          p_team_id: string
        }
        Returns: Json
      }
      commish_edit_lineup: {
        Args: {
          p_action_id?: string
          p_league_id: string
          p_reason?: string
          p_slot_map: Json
          p_team_id: string
          p_week: number
        }
        Returns: Json
      }
      commish_edit_lineup_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_league_id: string
          p_reason: string
          p_slot_map: Json
          p_team_id: string
          p_week: number
        }
        Returns: Json
      }
      commish_edit_schedule: {
        Args: {
          p_action_id?: string
          p_away: string
          p_home: string
          p_league_id: string
          p_matchup_id: string
          p_reason?: string
        }
        Returns: Json
      }
      commish_edit_schedule_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_away: string
          p_home: string
          p_league_id: string
          p_matchup_id: string
          p_reason: string
        }
        Returns: Json
      }
      commish_edit_score: {
        Args: {
          p_action_id?: string
          p_away: number
          p_home: number
          p_league_id: string
          p_matchup_id: string
          p_reason?: string
        }
        Returns: Json
      }
      commish_force_add_drop: {
        Args: {
          p_action_id?: string
          p_add?: string
          p_drop?: string
          p_league_id: string
          p_reason?: string
          p_team_id: string
        }
        Returns: Json
      }
      commish_force_or_reverse_trade: {
        Args: {
          p_action_id?: string
          p_league_id: string
          p_op?: string
          p_reason?: string
          p_trade_id: string
        }
        Returns: Json
      }
      commish_force_or_reverse_trade_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_league_id: string
          p_op: string
          p_reason: string
          p_trade_id: string
        }
        Returns: Json
      }
      commish_matchup_edit_lock: {
        Args: { p_league_id: string; p_matchup_id: string }
        Returns: Json
      }
      commish_matchup_edit_lock_internal: {
        Args: { p_league_id: string; p_matchup_id: string }
        Returns: Json
      }
      commish_matchup_override_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_away: number
          p_home: number
          p_league_id: string
          p_matchup_id: string
          p_reason: string
          p_verb: string
          p_winner: string
        }
        Returns: Json
      }
      commish_move_player: {
        Args: {
          p_action_id?: string
          p_from_team_id: string
          p_league_id: string
          p_player_id: string
          p_reason?: string
          p_to_team_id: string
        }
        Returns: Json
      }
      commish_override_freeze_internal: {
        Args: {
          p_matchup_final: boolean
          p_set_over: boolean
          p_was_overridden: boolean
          p_week_final: boolean
        }
        Returns: Json
      }
      commish_rename_team: {
        Args: {
          p_action_id?: string
          p_league_id: string
          p_name?: string
          p_reason?: string
          p_team_id: string
        }
        Returns: Json
      }
      commish_rename_team_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_league_id: string
          p_name: string
          p_reason: string
          p_team_id: string
        }
        Returns: Json
      }
      commish_roster_lineup_sync_internal: {
        Args: {
          p_add: string
          p_current: number
          p_first_week: number
          p_ir_keys: string[]
          p_league_id: string
          p_remove: string
          p_season: number
          p_team_id: string
        }
        Returns: Json
      }
      commish_roster_override_internal: {
        Args: {
          p_action_id: string
          p_add: string
          p_at: string
          p_drop: string
          p_from_team_id: string
          p_league_id: string
          p_player_id: string
          p_reason: string
          p_team_id: string
          p_to_team_id: string
          p_verb: string
        }
        Returns: Json
      }
      commish_set_autopilot: {
        Args: {
          p_action_id?: string
          p_league_id: string
          p_on?: boolean
          p_reason?: string
          p_team_id: string
        }
        Returns: Json
      }
      commish_set_autopilot_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_league_id: string
          p_on: boolean
          p_reason: string
          p_team_id: string
        }
        Returns: Json
      }
      commish_set_league_note: {
        Args: { p_league_id: string; p_note?: string; p_reason?: string }
        Returns: Json
      }
      commish_set_league_note_internal: {
        Args: {
          p_at: string
          p_league_id: string
          p_note: string
          p_reason: string
        }
        Returns: Json
      }
      commish_set_result: {
        Args: {
          p_action_id?: string
          p_league_id: string
          p_matchup_id: string
          p_reason?: string
          p_winner: string
        }
        Returns: Json
      }
      commish_setting_bool_internal: {
        Args: { p_key: string; p_value: Json }
        Returns: Json
      }
      commish_setting_canon_internal: {
        Args: {
          p_key: string
          p_league: Database["public"]["Tables"]["leagues"]["Row"]
          p_value: Json
        }
        Returns: Json
      }
      commish_setting_enum_internal: {
        Args: { p_allowed: string[]; p_key: string; p_value: Json }
        Returns: Json
      }
      commish_setting_int_internal: {
        Args: { p_hi: number; p_key: string; p_lo: number; p_value: Json }
        Returns: Json
      }
      commish_setting_policy: { Args: { p_key: string }; Returns: Json }
      commish_trade_closed_words_internal: {
        Args: { p_trade: Database["public"]["Tables"]["trades"]["Row"] }
        Returns: string
      }
      commish_trade_rescore_internal: {
        Args: {
          p_league: Database["public"]["Tables"]["leagues"]["Row"]
          p_lineups: Json
          p_teams: string[]
          p_week: number
        }
        Returns: Json
      }
      create_league: {
        Args: {
          p_action_id: string
          p_faab_budget: number
          p_format: string
          p_lineup_lock: string
          p_name: string
          p_playoff_start_week: number
          p_playoff_teams: number
          p_regular_season_weeks: number
          p_roster_settings: Json
          p_scoring_system_id: string
          p_season: number
          p_settings: Json
          p_team_count: number
          p_team_name: string
          p_trade_deadline_week: number
          p_trade_review: string
          p_waiver_type: string
        }
        Returns: Json
      }
      create_league_invite: {
        Args: {
          p_invited_email?: string
          p_invited_username?: string
          p_league_id: string
          p_max_uses?: number
          p_target_team_id?: string
        }
        Returns: Json
      }
      create_mock_draft: {
        Args: {
          p_action_id?: string
          p_cpu_speed?: string
          p_human_team_id?: string
          p_league_id?: string
          p_settings?: Json
          p_slot?: number
        }
        Returns: Json
      }
      cron_lineup_lock: { Args: { p_now?: string }; Returns: Json }
      cron_log_prune: {
        Args: {
          p_keep?: string
          p_keep_failed?: string
          p_max_rows?: number
          p_now?: string
        }
        Returns: Json
      }
      cron_ping_route: { Args: { p_path: string }; Returns: number }
      cron_wake_pregame_refresh: { Args: { p_now?: string }; Returns: Json }
      cron_wake_score_week: { Args: { p_now?: string }; Returns: Json }
      cron_wake_sync_live: { Args: { p_now?: string }; Returns: Json }
      delete_mock_draft: { Args: { p_draft_id: string }; Returns: undefined }
      draft_actor_name: { Args: never; Returns: string }
      draft_adjust_budget: {
        Args: {
          p_action_id?: string
          p_delta: number
          p_draft_id: string
          p_reason?: string
          p_team_id: string
        }
        Returns: Json
      }
      draft_apply_pick_internal: {
        Args: {
          p_action_id: string
          p_draft_id: string
          p_is_auto: boolean
          p_made_via: string
          p_picked_by: string
          p_player_id: string
        }
        Returns: Json
      }
      draft_auction_high_bid_gate_internal: {
        Args: {
          p_draft: Database["public"]["Tables"]["drafts"]["Row"]
          p_remedy: string
          p_team_id: string
          p_verb: string
        }
        Returns: undefined
      }
      draft_auction_pause_gate_internal: {
        Args: {
          p_draft: Database["public"]["Tables"]["drafts"]["Row"]
          p_verb: string
        }
        Returns: undefined
      }
      draft_auction_reserve: { Args: { p_config: Json }; Returns: number }
      draft_auction_solvent: { Args: { p_draft_id: string }; Returns: boolean }
      draft_autopick_resolve: {
        Args: { p_draft_id: string; p_team_id: string }
        Returns: string
      }
      draft_award_nomination_internal: {
        Args: { p_draft_id: string }
        Returns: boolean
      }
      draft_bid_broadcast_payload: {
        Args: { b: Database["public"]["Tables"]["draft_bids"]["Row"] }
        Returns: Json
      }
      draft_bid_void_broadcast_payload: {
        Args: { p_rows: Database["public"]["Tables"]["draft_bids"]["Row"][] }
        Returns: Json
      }
      draft_broadcast_payload: {
        Args: { d: Database["public"]["Tables"]["drafts"]["Row"] }
        Returns: Json
      }
      draft_cancel_nomination: {
        Args: { p_draft_id: string; p_reason?: string }
        Returns: Json
      }
      draft_commish_receipt_internal: {
        Args: {
          p_acting_as_team_id?: string
          p_action_type: string
          p_after: Json
          p_before: Json
          p_is_mock: boolean
          p_league_id: string
          p_metadata: Json
          p_reason: string
          p_target_id: string
          p_target_type: string
          p_verb: string
        }
        Returns: string
      }
      draft_complete_internal: {
        Args: { p_draft_id: string; p_now?: string }
        Returns: {
          budget_adjustments: Json
          completed_at: string | null
          config: Json
          created_at: string | null
          current_deadline: string | null
          current_nomination: Json | null
          current_pick_number: number | null
          current_round: number | null
          deadline_remaining_ms: number | null
          draft_order: Json | null
          draft_type: string
          id: string
          is_mock: boolean
          league_id: string | null
          nomination_order: Json | null
          on_clock_team_id: string | null
          paused_at: string | null
          started_at: string | null
          status: string
          total_rounds: number | null
          updated_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "drafts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      draft_create: { Args: { p_league_id: string }; Returns: Json }
      draft_create_internal: {
        Args: { p_league_id: string; p_require_commish: boolean }
        Returns: Json
      }
      draft_end: {
        Args: { p_draft_id: string; p_reason?: string }
        Returns: Json
      }
      draft_force_pick: {
        Args: {
          p_action_id?: string
          p_draft_id: string
          p_player_id: string
          p_reason?: string
        }
        Returns: Json
      }
      draft_league_alive: { Args: { p_league_id: string }; Returns: boolean }
      draft_liveness_freshness: { Args: never; Returns: string }
      draft_make_pick: {
        Args: { p_action_id: string; p_draft_id: string; p_player_id: string }
        Returns: Json
      }
      draft_mock_auction_cpu_due: {
        Args: {
          p_bid_count: number
          p_bidding: boolean
          p_config: Json
          p_current_deadline: string
          p_draft_id: string
          p_nomination_seq: number
          p_updated_at: string
        }
        Returns: string
      }
      draft_mock_cpu_bid_value: {
        Args: {
          p_adp_rank: number
          p_budget: number
          p_draft_id: string
          p_need: number
          p_nomination_seq: number
          p_pass: number
          p_slots: number
          p_team_id: string
          p_teams: number
        }
        Returns: number
      }
      draft_mock_cpu_due: {
        Args: {
          p_config: Json
          p_current_deadline: string
          p_draft_id: string
          p_pick_number: number
          p_updated_at: string
        }
        Returns: string
      }
      draft_mock_cpu_need: {
        Args: { p_draft_id: string; p_player_id: string; p_team_id: string }
        Returns: number
      }
      draft_mock_cpu_raise_amount: {
        Args: {
          p_ceiling: number
          p_draft_id: string
          p_high_bid: number
          p_nomination_seq: number
          p_pass: number
          p_team_id: string
        }
        Returns: number
      }
      draft_mock_cpu_respond_internal: {
        Args: { p_draft_id: string }
        Returns: number
      }
      draft_mock_launcher_gate_internal: {
        Args: {
          p_draft: Database["public"]["Tables"]["drafts"]["Row"]
          p_verb: string
        }
        Returns: undefined
      }
      draft_mock_think_fraction: {
        Args: { p_draft_id: string; p_pick_number: number }
        Returns: number
      }
      draft_mock_unit_random: { Args: { p_seed: string }; Returns: number }
      draft_move_player: {
        Args: {
          p_draft_id: string
          p_from_team: string
          p_player_id: string
          p_price?: number
          p_reason?: string
          p_to_team: string
        }
        Returns: Json
      }
      draft_nominate: {
        Args: {
          p_action_id: string
          p_draft_id: string
          p_opening_bid: number
          p_player_id: string
        }
        Returns: Json
      }
      draft_nomination_order_internal: {
        Args: {
          p_candidate: Json
          p_config_order?: Json
          p_draft_order: Json
          p_label: string
          p_league_id: string
          p_mode: string
          p_pin_slot?: number
          p_pin_team?: string
          p_seed: string
          p_team_count: number
        }
        Returns: Json
      }
      draft_nomination_uncontestable: {
        Args: { p_draft_id: string; p_high_bid: number; p_nominator: string }
        Returns: boolean
      }
      draft_pause: {
        Args: { p_draft_id: string; p_reason?: string }
        Returns: Json
      }
      draft_pause_internal: {
        Args: { p_actor: string; p_draft_id: string; p_message: string }
        Returns: Json
      }
      draft_pick_broadcast_payload: {
        Args: { p: Database["public"]["Tables"]["draft_picks"]["Row"] }
        Returns: Json
      }
      draft_place_bid: {
        Args: {
          p_action_id: string
          p_amount: number
          p_draft_id: string
          p_nomination_seq?: number
          p_player_id?: string
          p_team_id?: string
        }
        Returns: Json
      }
      draft_place_bid_internal: {
        Args: {
          p_action_id: string
          p_amount: number
          p_draft_id: string
          p_label: string
          p_team_id: string
        }
        Returns: Json
      }
      draft_queue_for_team: {
        Args: { p_draft_id: string; p_team_id: string }
        Returns: Json
      }
      draft_queue_replace: {
        Args: { p_draft_id: string; p_players: string[]; p_team_id: string }
        Returns: Json
      }
      draft_reassign_pick: {
        Args: {
          p_draft_id: string
          p_pick_id: string
          p_player_id?: string
          p_price?: number
          p_reason?: string
          p_team_id?: string
        }
        Returns: Json
      }
      draft_reset: {
        Args: { p_draft_id: string; p_reason?: string }
        Returns: Json
      }
      draft_resolve_order_internal: {
        Args: {
          p_candidate: Json
          p_config_order: Json
          p_label: string
          p_league_id: string
          p_mode: string
          p_pin_slot?: number
          p_pin_team?: string
          p_seed: string
          p_team_count: number
        }
        Returns: Json
      }
      draft_resume: {
        Args: { p_draft_id: string; p_reason?: string }
        Returns: Json
      }
      draft_reverse_won_bid: {
        Args: { p_draft_id: string; p_pick_id: string; p_reason?: string }
        Returns: Json
      }
      draft_rounds_from_roster: { Args: { p_roster: Json }; Returns: number }
      draft_set_clock: {
        Args: {
          p_anti_snipe_seconds?: number
          p_bid_seconds?: number
          p_draft_id: string
          p_extend_current?: boolean
          p_nomination_seconds?: number
          p_pick_timer_seconds?: number
          p_reason?: string
        }
        Returns: Json
      }
      draft_set_order: {
        Args: { p_draft_id: string; p_order: string[]; p_reason?: string }
        Returns: Json
      }
      draft_settings_range_guard: {
        Args: { p_draft: Json; p_roster: Json }
        Returns: undefined
      }
      draft_start: { Args: { p_league_id: string }; Returns: Json }
      draft_start_internal: {
        Args: {
          p_league_id: string
          p_now?: string
          p_require_commish: boolean
        }
        Returns: Json
      }
      draft_system_nominate_internal: {
        Args: { p_draft_id: string }
        Returns: string
      }
      draft_team_budget: {
        Args: { p_draft_id: string; p_team_id: string }
        Returns: {
          committed: number
          max_bid: number
          open_slots: number
          remaining: number
        }[]
      }
      draft_team_for_pick: {
        Args: {
          p_draft_order: Json
          p_draft_type: string
          p_pick_number: number
          p_snake_reversal: boolean
        }
        Returns: string
      }
      draft_tick: { Args: never; Returns: Json }
      draft_touch: { Args: { p_draft_id: string }; Returns: undefined }
      draft_undo: {
        Args: {
          p_draft_id: string
          p_reason?: string
          p_to_pick_number?: number
        }
        Returns: Json
      }
      draft_void_nomination_internal: {
        Args: { p_draft_id: string }
        Returns: number
      }
      duplicate_list: {
        Args: {
          p_force_public?: boolean
          p_slug: string
          p_source_id: string
          p_title: string
        }
        Returns: {
          ai_persona_id: string | null
          comments_enabled: boolean | null
          cover_color: string | null
          created_at: string | null
          deleted_at: string | null
          description: string | null
          folder_id: string | null
          hide_order: boolean | null
          id: string
          is_big_board: boolean | null
          is_favorited: boolean | null
          is_favorites: boolean
          is_private: boolean | null
          is_team: boolean | null
          like_count: number | null
          owner_id: string
          player_count: number | null
          position_filter: string | null
          ranking_mode: string
          roster_settings: Json | null
          scoring_system_id: string | null
          slug: string
          thumbnail_url: string | null
          tiers_enabled: boolean | null
          title: string
          updated_at: string | null
          view_count: number | null
        }
        SetofOptions: {
          from: "*"
          to: "lists"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      faab_tiebreaker_old_default_rewrite_internal: {
        Args: never
        Returns: Json
      }
      finalize_matchups: {
        Args: { p_league_id?: string; p_now?: string }
        Returns: Json
      }
      get_join_preview: { Args: { p_value: string }; Returns: Json }
      ingest_write_batch: {
        Args: { p_now: string; p_rows: Json }
        Returns: Json
      }
      is_league_commish: { Args: { p_league_id: string }; Returns: boolean }
      is_league_member: { Args: { p_league_id: string }; Returns: boolean }
      is_platform_operator: { Args: never; Returns: boolean }
      is_standalone_mock_launcher: {
        Args: { p_draft_id: string }
        Returns: boolean
      }
      job_pause_note_internal: {
        Args: { p_at: string; p_job: string; p_scope: string }
        Returns: number
      }
      job_paused_internal: {
        Args: { p_job: string; p_league_id: string }
        Returns: boolean
      }
      join_league_by_code: { Args: { p_code_or_slug: string }; Returns: Json }
      league_archive_trade_reason_internal: { Args: never; Returns: string }
      league_archive_who_internal: { Args: { p_user: string }; Returns: string }
      league_broadcast_payload: {
        Args: { l: Database["public"]["Tables"]["leagues"]["Row"] }
        Returns: Json
      }
      league_chat_broadcast_payload: {
        Args: { c: Database["public"]["Tables"]["league_chat"]["Row"] }
        Returns: Json
      }
      league_generate_schedule: {
        Args: { p_league_id: string; p_now?: string }
        Returns: Json
      }
      league_playoff_bracket: { Args: { p_league_id: string }; Returns: Json }
      league_receipt_diff_internal: {
        Args: { p_depth?: number; p_new: Json; p_old: Json; p_prefix?: string }
        Returns: Json
      }
      league_restore_apply_internal: {
        Args: { p_at: string; p_league_id: string }
        Returns: number
      }
      league_restore_hold_internal: {
        Args: { p_at: string; p_league_id: string }
        Returns: number
      }
      league_roster_broadcast_payload: {
        Args: { r: Database["public"]["Tables"]["league_rosters"]["Row"] }
        Returns: Json
      }
      league_settings_doc_internal: {
        Args: { p_league_id: string }
        Returns: Json
      }
      league_standings: { Args: { p_league_id: string }; Returns: Json }
      league_standings_internal: {
        Args: { p_league_id: string; p_projected: boolean }
        Returns: Json
      }
      league_standings_projected: {
        Args: { p_league_id: string }
        Returns: Json
      }
      league_week_advance: {
        Args: { p_league_id?: string; p_now?: string }
        Returns: Json
      }
      league_week_broadcast_payload: {
        Args: { w: Database["public"]["Tables"]["league_weeks"]["Row"] }
        Returns: Json
      }
      league_week_close_stamp: {
        Args: {
          p_digest: string
          p_league_id: string
          p_now: string
          p_scores: Json
          p_week: number
        }
        Returns: Json
      }
      league_week_list_words_internal: {
        Args: { p_weeks: Json }
        Returns: string
      }
      league_week_scores_digest_internal: {
        Args: { p_league_id: string; p_season: number; p_week: number }
        Returns: string
      }
      league_weeks_rules_backfill_internal: {
        Args: { p_apply?: boolean }
        Returns: Json
      }
      league_weeks_to_close: {
        Args: { p_league_ids?: string[]; p_limit?: number; p_now: string }
        Returns: {
          digest: string
          league_id: string
          reason: string
          season: number
          week: number
        }[]
      }
      leave_league: { Args: { p_league_id: string }; Returns: Json }
      lineup_autopilot_internal: {
        Args: {
          p_at: string
          p_league_id: string
          p_season: number
          p_team_id: string
          p_week: number
        }
        Returns: Json
      }
      lineup_carry_internal: {
        Args: {
          p_at: string
          p_league_id: string
          p_season: number
          p_team_id: string
          p_week: number
        }
        Returns: Json
      }
      lineup_current_week_internal: {
        Args: { p_at: string; p_league_id: string }
        Returns: number
      }
      lineup_designation_internal: {
        Args: { p_status: string }
        Returns: string
      }
      lineup_fit_internal: {
        Args: { p_players: Json; p_slots: Json }
        Returns: Json
      }
      lineup_kept_starter_internal: {
        Args: {
          p_at: string
          p_player_id: string
          p_season: number
          p_slot: string
          p_starters: Json
          p_week: number
        }
        Returns: {
          datum_arm: string
          detail: string
          kept: boolean
          kickoff_at: string
          on_bye: boolean
          why: string
        }[]
      }
      lineup_kickoff_internal: {
        Args: {
          p_at: string
          p_nfl_team: string
          p_season: number
          p_week: number
        }
        Returns: {
          datum_arm: string
          kickoff_at: string
          on_bye: boolean
        }[]
      }
      lineup_lock_due_reason: { Args: { p_now: string }; Returns: string }
      lineup_lock_tick: {
        Args: { p_league_id?: string; p_now?: string }
        Returns: Json
      }
      lineup_played_internal: {
        Args: {
          p_at: string
          p_league_id: string
          p_player_id: string
          p_season: number
          p_week: number
        }
        Returns: {
          datum_arm: string
          kickoff_at: string
          played: boolean
        }[]
      }
      lineup_played_lock_internal: {
        Args: {
          p_at: string
          p_current_week: number
          p_league_id: string
          p_player_id: string
          p_season: number
        }
        Returns: Json
      }
      lineup_player_kickoff_internal: {
        Args: {
          p_at: string
          p_league_id: string
          p_player_id: string
          p_season: number
          p_week: number
        }
        Returns: {
          datum_arm: string
          kickoff_at: string
          on_bye: boolean
        }[]
      }
      lineup_record_kicked_off_internal: {
        Args: {
          p_at: string
          p_kickoff_at: string
          p_player_id: string
          p_season: number
          p_week: number
        }
        Returns: boolean
      }
      lineup_started_elsewhere_internal: {
        Args: {
          p_league_id: string
          p_player_id: string
          p_season: number
          p_team_id: string
          p_week: number
        }
        Returns: Json
      }
      list_link_title_is_placeholder_internal: {
        Args: { p_kind: string; p_title: string }
        Returns: boolean
      }
      live_game_window_open: {
        Args: { p_now: string; p_season?: number }
        Returns: boolean
      }
      live_game_window_since: {
        Args: { p_now: string; p_season?: number }
        Returns: string
      }
      live_poll_season: { Args: { p_now: string }; Returns: number }
      log_commissioner_action_internal: {
        Args: {
          p_acting_as_team_id?: string
          p_action_type: string
          p_actor_id: string
          p_after: Json
          p_before: Json
          p_league_id: string
          p_metadata: Json
          p_reason: string
          p_target_id: string
          p_target_type: string
        }
        Returns: string
      }
      log_operator_action_internal: {
        Args: {
          p_action_id: string
          p_actor_id: string
          p_after: Json
          p_before: Json
          p_league_id: string
          p_metadata?: Json
          p_reason: string
          p_scope: string
          p_verb: string
        }
        Returns: string
      }
      long_fg_two_point_doc_plan_internal: {
        Args: { p_doc: Json; p_system: string }
        Returns: Json
      }
      long_fg_two_point_rules_add_internal: { Args: never; Returns: Json }
      mark_content_report_reviewed: {
        Args: { p_report_id: string }
        Returns: Json
      }
      mark_stat_fix_written: { Args: { p_fix_id: string }; Returns: Json }
      matchup_broadcast_payload: {
        Args: { m: Database["public"]["Tables"]["matchups"]["Row"] }
        Returns: Json
      }
      matchup_result_internal: {
        Args: { p_away: number; p_away_team_id: string; p_home: number }
        Returns: string
      }
      mock_draft_expire: { Args: never; Returns: Json }
      notify_league_invite_internal: {
        Args: {
          p_league_id: string
          p_league_name: string
          p_team_name: string
          p_token: string
          p_user_id: string
        }
        Returns: undefined
      }
      notify_league_member_internal: {
        Args: {
          p_body: string
          p_data: Json
          p_title: string
          p_type: string
          p_user_id: string
        }
        Returns: undefined
      }
      notify_list_followers: {
        Args: { p_actor: string; p_list_id: string }
        Returns: undefined
      }
      op_archived_league_prelude_internal: {
        Args: {
          p_action_id: string
          p_league_id: string
          p_reason: string
          p_verb: string
        }
        Returns: Json
      }
      op_cron_last_runs_internal: { Args: never; Returns: Json }
      op_job_check_internal: {
        Args: { p_job: string; p_kind: string }
        Returns: undefined
      }
      op_job_words_internal: { Args: { p_job: string }; Returns: string }
      op_league_detail: { Args: { p_league_id: string }; Returns: Json }
      op_league_detail_internal: {
        Args: { p_at: string; p_league_id: string }
        Returns: Json
      }
      op_league_line_internal: {
        Args: { p_league_id: string; p_text: string }
        Returns: undefined
      }
      op_league_row_internal: {
        Args: { l: Database["public"]["Tables"]["leagues"]["Row"] }
        Returns: Json
      }
      op_league_state: { Args: { p_league_id: string }; Returns: Json }
      op_league_state_internal: {
        Args: { p_at: string; p_league_id: string }
        Returns: Json
      }
      op_list_leagues: {
        Args: {
          p_desc?: boolean
          p_include_deleted?: boolean
          p_limit?: number
          p_offset?: number
          p_q?: string
          p_sort?: string
        }
        Returns: Json
      }
      op_list_leagues_internal: {
        Args: {
          p_at: string
          p_desc: boolean
          p_include_deleted: boolean
          p_limit: number
          p_offset: number
          p_q: string
          p_sort: string
        }
        Returns: Json
      }
      op_notice_recipients_internal: {
        Args: { p_audience: string; p_league_id: string }
        Returns: string[]
      }
      op_pause_job: {
        Args: {
          p_action_id?: string
          p_job: string
          p_league_id?: string
          p_reason?: string
        }
        Returns: Json
      }
      op_pause_job_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_job: string
          p_league_id: string
          p_reason: string
        }
        Returns: Json
      }
      op_pause_json_internal: {
        Args: { p: Database["public"]["Tables"]["job_pauses"]["Row"] }
        Returns: Json
      }
      op_platform_state: { Args: never; Returns: Json }
      op_platform_state_internal: { Args: { p_at: string }; Returns: Json }
      op_restore_league: {
        Args: { p_action_id?: string; p_league_id: string; p_reason?: string }
        Returns: Json
      }
      op_restore_league_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_league_id: string
          p_reason: string
        }
        Returns: Json
      }
      op_resume_job: {
        Args: {
          p_action_id?: string
          p_job: string
          p_league_id?: string
          p_reason?: string
        }
        Returns: Json
      }
      op_resume_job_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_job: string
          p_league_id: string
          p_reason: string
        }
        Returns: Json
      }
      op_run_job_now: {
        Args: {
          p_action_id?: string
          p_job: string
          p_league_id?: string
          p_reason?: string
        }
        Returns: Json
      }
      op_run_job_now_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_job: string
          p_league_id: string
          p_reason: string
        }
        Returns: Json
      }
      op_send_notification: {
        Args: {
          p_action_id?: string
          p_audience: string
          p_body?: string
          p_channels?: string[]
          p_league_id?: string
          p_link?: string
          p_reason?: string
          p_title: string
        }
        Returns: Json
      }
      op_send_notification_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_audience: string
          p_body: string
          p_channels: string[]
          p_league_id: string
          p_link: string
          p_reason: string
          p_title: string
        }
        Returns: Json
      }
      op_set_commissioner: {
        Args: {
          p_action_id?: string
          p_league_id: string
          p_new_member_id: string
          p_reason?: string
        }
        Returns: Json
      }
      op_set_commissioner_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_league_id: string
          p_new_member_id: string
          p_reason: string
        }
        Returns: Json
      }
      op_set_game_status: {
        Args: {
          p_action_id?: string
          p_game_id: string
          p_reason?: string
          p_status: string
        }
        Returns: Json
      }
      op_set_game_status_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_game_id: string
          p_reason: string
          p_status: string
        }
        Returns: Json
      }
      op_verb_prelude_internal: {
        Args: {
          p_action_id: string
          p_league_id: string
          p_reason: string
          p_verb: string
        }
        Returns: Json
      }
      op_week_games_internal: {
        Args: { p_at: string; p_season: number; p_week: number }
        Returns: Json
      }
      player_points_rows_check_internal: {
        Args: {
          p_i: number
          p_players: Json
          p_points: Json
          p_team: string
          p_who: string
        }
        Returns: undefined
      }
      playoff_bracket_size_internal: {
        Args: { p_playoff_teams: number }
        Returns: number
      }
      playoff_bracket_state_internal: {
        Args: { p_league_id: string }
        Returns: Json
      }
      playoff_bracket_sync_internal: {
        Args: { p_league_id: string; p_now: string }
        Returns: Json
      }
      playoff_round_pairs_internal: {
        Args: { p_bracket: number; p_entrants: Json; p_key: string }
        Returns: Json
      }
      pool_game_lock_any_internal: {
        Args: {
          p_at: string
          p_current_week: number
          p_nfl_team: string
          p_season: number
        }
        Returns: Json
      }
      pool_game_lock_internal: {
        Args: {
          p_at: string
          p_nfl_team: string
          p_season: number
          p_week: number
        }
        Returns: {
          datum_arm: string
          kickoff_at: string
          locked: boolean
          on_bye: boolean
          window_ends_at: string
        }[]
      }
      pool_game_lock_player_internal: {
        Args: {
          p_at: string
          p_current_week: number
          p_league_id: string
          p_player_id: string
          p_season: number
        }
        Returns: Json
      }
      pregame_refresh_step: { Args: { p_now: string }; Returns: Json }
      process_waivers_internal: {
        Args: { p_at: string; p_league_id: string }
        Returns: Json
      }
      profile_avatar_url_allowed_internal: {
        Args: { p_url: string }
        Returns: boolean
      }
      rate_limit_rule_internal: {
        Args: { p_bucket: string }
        Returns: {
          max_hits: number
          window_ms: number
        }[]
      }
      rate_limit_take: {
        Args: { p_bucket: string; p_scope: string }
        Returns: Json
      }
      rate_limit_take_internal: {
        Args: {
          p_bucket: string
          p_now: string
          p_scope: string
          p_user_id: string
        }
        Returns: Json
      }
      rebuild_team_week_results: {
        Args: { p_league_id: string; p_week: number }
        Returns: Json
      }
      record_stat_fix: {
        Args: {
          p_landed_at: string
          p_lines: Json
          p_reason: string
          p_season: number
          p_supersedes?: string
        }
        Returns: string
      }
      release_ai_generation: {
        Args: { p_feature: string; p_user_id: string }
        Returns: number
      }
      remove_list_comment: {
        Args: { p_comment_id: string; p_list_id: string }
        Returns: Json
      }
      remove_manager: {
        Args: {
          p_action_id?: string
          p_league_id: string
          p_member_id: string
          p_mode: string
          p_reason?: string
          p_successor_user_id?: string
        }
        Returns: Json
      }
      rename_own_team: {
        Args: { p_name?: string; p_team_id: string }
        Returns: Json
      }
      rename_own_team_internal: {
        Args: { p_at: string; p_name: string; p_team_id: string }
        Returns: Json
      }
      reorder_list_players: {
        Args: { p_list_id: string; p_positions: Json }
        Returns: undefined
      }
      report_content: {
        Args: {
          p_note?: string
          p_reason?: string
          p_target_id: string
          p_target_type: string
        }
        Returns: Json
      }
      restore_league: {
        Args: { p_league_id: string; p_reason?: string }
        Returns: Json
      }
      restore_league_internal: {
        Args: { p_at: string; p_league_id: string; p_reason: string }
        Returns: Json
      }
      revoke_league_invite: {
        Args: { p_invite_id: string; p_league_id: string }
        Returns: undefined
      }
      roster_add_drop: {
        Args: {
          p_action_id?: string
          p_add?: string
          p_drop?: string
          p_league_id: string
          p_team_id: string
        }
        Returns: Json
      }
      roster_add_drop_internal: {
        Args: {
          p_action_id: string
          p_add: string
          p_at: string
          p_drop: string
          p_league_id: string
          p_team_id: string
        }
        Returns: Json
      }
      rotate_invite_code: { Args: { p_league_id: string }; Returns: Json }
      schedule_build_internal: {
        Args: {
          p_first_week: number
          p_regular_season_weeks: number
          p_second_opponent: boolean
          p_seed: number
          p_team_ids: string[]
        }
        Returns: {
          away_team_id: string
          home_team_id: string
          round_type: string
          week: number
        }[]
      }
      schedule_edit_matchup: {
        Args: {
          p_action_id: string
          p_away: string
          p_home: string
          p_league_id: string
          p_matchup_id: string
          p_reason: string
        }
        Returns: Json
      }
      schedule_first_week_internal: {
        Args: { p_now: string; p_season: number }
        Returns: number
      }
      schedule_fit_internal: {
        Args: {
          p_first_week: number
          p_playoff_teams: number
          p_playoff_weeks_per_round: number
          p_regular_season_weeks: number
        }
        Returns: {
          fits: boolean
          last_week: number
          playoff_rounds: number
          playoff_teams: number
          regular_season_weeks: number
          shrunk: boolean
        }[]
      }
      schedule_lcg_next: { Args: { p_state: number }; Returns: number }
      schedule_playoff_drop: {
        Args: { p_playoff_teams: number }
        Returns: number
      }
      schedule_playoff_rounds: {
        Args: { p_playoff_teams: number }
        Returns: number
      }
      schedule_preview: {
        Args: { p_league_id: string; p_seed: number }
        Returns: Json
      }
      schedule_remix_confirm: {
        Args: {
          p_action_id?: string
          p_league_id: string
          p_reason?: string
          p_seed: number
        }
        Returns: Json
      }
      schedule_remix_plan_internal: {
        Args: { p_at: string; p_league_id: string; p_seed: number }
        Returns: Json
      }
      schedule_window_internal: {
        Args: { p_at: string; p_first_week: number; p_season: number }
        Returns: {
          datum_arm: string
          first_kickoff_at: string
          free: boolean
        }[]
      }
      score_backfill_player_points: {
        Args: { p_league_id: string; p_teams: Json; p_week: number }
        Returns: Json
      }
      score_bracket_resync: {
        Args: { p_league_id: string; p_now: string }
        Returns: Json
      }
      score_fanout_ack: {
        Args: {
          p_claim_token: string
          p_consumed: Json
          p_defer_until?: string
          p_deferred?: Json
        }
        Returns: Json
      }
      score_fanout_claim: {
        Args: { p_batch: number; p_lease_seconds?: number; p_now?: string }
        Returns: {
          claim_token: string
          claimed_at: string
          enqueued_at: string
          player_id: string
          season: number
          week: number
        }[]
      }
      score_week_slot_due: { Args: { p_now: string }; Returns: boolean }
      score_week_wake_reason: {
        Args: { p_now: string; p_slot?: boolean }
        Returns: string
      }
      score_write_week_batch: {
        Args: { p_league_id: string; p_scores: Json; p_week: number }
        Returns: Json
      }
      scoring_detect_tier_cuts: { Args: { p_rules: Json }; Returns: Json }
      scoring_fork_template: {
        Args: { p_league_id: string; p_template_id: string }
        Returns: string
      }
      scoring_rules_validate: { Args: { p_rules: Json }; Returns: undefined }
      scoring_stall_check: { Args: { p_now?: string }; Returns: Json }
      scoring_system_label_lock_internal: {
        Args: { p_scoring_system_id: string }
        Returns: string
      }
      scoring_system_league_use_internal: {
        Args: { p_scoring_system_id: string }
        Returns: string
      }
      scoring_tier_keys_from_cuts: {
        Args: { p_cuts: Json; p_prefix: string }
        Returns: string[]
      }
      scoring_update_rules: {
        Args: { p_league_id: string; p_rules: Json }
        Returns: string
      }
      seat_league_member_internal: {
        Args: {
          p_faab_budget: number
          p_league_id: string
          p_team_id?: string
          p_user_id: string
        }
        Returns: string
      }
      set_league_invite_slug: {
        Args: { p_league_id: string; p_slug: string }
        Returns: Json
      }
      set_league_status: {
        Args: { p_league_id: string; p_status: string }
        Returns: undefined
      }
      set_lineup: {
        Args: {
          p_action_id?: string
          p_league_id: string
          p_reason?: string
          p_slot_map: Json
          p_team_id: string
          p_week: number
        }
        Returns: Json
      }
      set_lineup_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_league_id: string
          p_reason?: string
          p_slot_map: Json
          p_team_id: string
          p_week: number
        }
        Returns: Json
      }
      set_member_role: {
        Args: { p_league_id: string; p_member_id: string; p_role: string }
        Returns: Json
      }
      set_team_autodraft: {
        Args: {
          p_league_id: string
          p_on: boolean
          p_reason?: string
          p_team_id: string
        }
        Returns: Json
      }
      snapshot_league_scoring: {
        Args: { p_league_id: string }
        Returns: undefined
      }
      snapshot_league_scoring_internal: {
        Args: { p_league_id: string }
        Returns: undefined
      }
      soft_delete_league: { Args: { p_league_id: string }; Returns: undefined }
      start_sit_question_vote_exists: {
        Args: { p_question_id: string }
        Returns: boolean
      }
      stat_correction_backfill_applied_internal: {
        Args: never
        Returns: number
      }
      stat_correction_mark_applied: {
        Args: { p_event_ids: string[]; p_now: string }
        Returns: Json
      }
      stat_correction_week_state_but_for_internal: {
        Args: {
          p_after: Json
          p_league_id: string
          p_moves: Json
          p_season: number
          p_week: number
        }
        Returns: Json
      }
      stat_correction_week_state_internal: {
        Args: { p_league_id: string; p_season: number; p_week: number }
        Returns: Json
      }
      stat_fix_targets: {
        Args: {
          p_league_ids?: string[]
          p_limit?: number
          p_owed_only?: boolean
        }
        Returns: {
          fix_id: string
          league_id: string
          season: number
          state: string
          week: number
        }[]
      }
      stat_key_label_internal: { Args: { p_key: string }; Returns: string }
      sync_live_lease_release: {
        Args: { p_now: string; p_token: string }
        Returns: boolean
      }
      sync_live_lease_take: {
        Args: { p_now: string; p_seconds: number }
        Returns: string
      }
      team_broadcast_payload: {
        Args: { t: Database["public"]["Tables"]["teams"]["Row"] }
        Returns: Json
      }
      team_default_name_internal: {
        Args: { p_user_id: string }
        Returns: string
      }
      team_is_mock_seat:{ Args: { p_team_id: string }; Returns: boolean }
      team_league_id: { Args: { p_team_id: string }; Returns: string }
      team_rename_normalize_internal: {
        Args: { p_name: string; p_verb: string }
        Returns: string
      }
      team_week_result_broadcast_payload: {
        Args: { r: Database["public"]["Tables"]["team_week_results"]["Row"] }
        Returns: Json
      }
      trade_broadcast_payload: {
        Args: { t: Database["public"]["Tables"]["trades"]["Row"] }
        Returns: Json
      }
      trade_check_internal: {
        Args: {
          p_items: Json
          p_league: Database["public"]["Tables"]["leagues"]["Row"]
          p_proposer: Database["public"]["Tables"]["teams"]["Row"]
          p_proposer_drops: string[]
          p_recipient: Database["public"]["Tables"]["teams"]["Row"]
          p_recipient_drops: string[]
          p_verb: string
        }
        Returns: Json
      }
      trade_close_internal: {
        Args: {
          p_at: string
          p_reason: string
          p_status: string
          p_title: string
          p_trade_id: string
          p_type: string
        }
        Returns: Json
      }
      trade_deadline: { Args: { p_league_id: string }; Returns: Json }
      trade_deadline_internal: {
        Args: { p_league: Database["public"]["Tables"]["leagues"]["Row"] }
        Returns: Json
      }
      trade_deadline_read_internal: {
        Args: { p_at: string; p_league_id: string }
        Returns: Json
      }
      trade_deadline_view_internal: {
        Args: {
          p_at: string
          p_league: Database["public"]["Tables"]["leagues"]["Row"]
        }
        Returns: Json
      }
      trade_execute_internal: {
        Args: { p_at: string; p_trade_id: string; p_via: string }
        Returns: Json
      }
      trade_lock_internal: {
        Args: {
          p_at: string
          p_league: Database["public"]["Tables"]["leagues"]["Row"]
          p_trade_id: string
        }
        Returns: Json
      }
      trade_notify_team_internal: {
        Args: {
          p_body: string
          p_data: Json
          p_league_id: string
          p_skip_actor: boolean
          p_team_id: string
          p_title: string
          p_type: string
        }
        Returns: string
      }
      trade_preview: {
        Args: {
          p_drops?: string[]
          p_from_team_id?: string
          p_items?: Json
          p_league_id: string
          p_to_team_id?: string
          p_trade_id?: string
        }
        Returns: Json
      }
      trade_preview_internal: {
        Args: {
          p_at: string
          p_drops: string[]
          p_from_team_id: string
          p_items: Json
          p_league_id: string
          p_to_team_id: string
          p_trade_id: string
        }
        Returns: Json
      }
      trade_propose: {
        Args: {
          p_action_id?: string
          p_drops?: string[]
          p_from_team_id: string
          p_items: Json
          p_league_id: string
          p_note?: string
          p_reason?: string
          p_to_team_id: string
        }
        Returns: Json
      }
      trade_propose_core_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_countered_from: string
          p_drops: string[]
          p_from_team_id: string
          p_items: Json
          p_league: Database["public"]["Tables"]["leagues"]["Row"]
          p_note: string
          p_to_team_id: string
          p_verb: string
        }
        Returns: Json
      }
      trade_propose_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_drops: string[]
          p_from_team_id: string
          p_items: Json
          p_league_id: string
          p_note: string
          p_reason: string
          p_to_team_id: string
        }
        Returns: Json
      }
      trade_respond: {
        Args: {
          p_action_id?: string
          p_drops?: string[]
          p_items?: Json
          p_league_id: string
          p_note?: string
          p_op: string
          p_reason?: string
          p_trade_id: string
        }
        Returns: Json
      }
      trade_respond_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_drops: string[]
          p_items: Json
          p_league_id: string
          p_note: string
          p_op: string
          p_reason: string
          p_trade_id: string
        }
        Returns: Json
      }
      trade_summary_internal: { Args: { p_trade_id: string }; Returns: string }
      trade_tick: {
        Args: { p_league_id?: string; p_now?: string }
        Returns: Json
      }
      trade_view_internal: { Args: { p_trade_id: string }; Returns: Json }
      trade_vote: {
        Args: {
          p_action_id?: string
          p_league_id: string
          p_trade_id: string
          p_vote: string
        }
        Returns: Json
      }
      trade_vote_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_league_id: string
          p_trade_id: string
          p_vote: string
        }
        Returns: Json
      }
      trade_vote_tally: { Args: { p_trade_id: string }; Returns: Json }
      trade_vote_tally_internal: {
        Args: {
          p_league: Database["public"]["Tables"]["leagues"]["Row"]
          p_trade: Database["public"]["Tables"]["trades"]["Row"]
        }
        Returns: Json
      }
      trade_vote_veto_internal: {
        Args: {
          p_at: string
          p_league: Database["public"]["Tables"]["leagues"]["Row"]
          p_trade_id: string
        }
        Returns: Json
      }
      trade_vote_view_internal: {
        Args: { p_at: string; p_trade_id: string }
        Returns: Json
      }
      transaction_broadcast_payload: {
        Args: { t: Database["public"]["Tables"]["transactions"]["Row"] }
        Returns: Json
      }
      update_league_profile: {
        Args: {
          p_avatar_url?: string
          p_clear_avatar?: boolean
          p_league_id: string
          p_name?: string
        }
        Returns: undefined
      }
      update_league_settings: {
        Args: {
          p_faab_budget: number
          p_format: string
          p_league_id: string
          p_lineup_lock: string
          p_playoff_start_week: number
          p_playoff_teams: number
          p_regular_season_weeks: number
          p_roster_settings: Json
          p_scoring_system_id: string
          p_settings: Json
          p_team_count: number
          p_trade_deadline_week: number
          p_trade_review: string
          p_waiver_type: string
        }
        Returns: undefined
      }
      username_is_reserved_internal: {
        Args: { p_username: string }
        Returns: boolean
      }
      waiver_claim_cancel: {
        Args: {
          p_action_id?: string
          p_claim_id: string
          p_league_id: string
          p_reason?: string
        }
        Returns: Json
      }
      waiver_claim_cancel_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_claim_id: string
          p_league_id: string
          p_reason: string
        }
        Returns: Json
      }
      waiver_claim_edit: {
        Args: {
          p_action_id?: string
          p_bid?: number
          p_claim_id: string
          p_drop?: string
          p_league_id: string
          p_reason?: string
        }
        Returns: Json
      }
      waiver_claim_edit_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_bid: number
          p_claim_id: string
          p_drop: string
          p_league_id: string
          p_reason: string
        }
        Returns: Json
      }
      waiver_claim_notify_internal: {
        Args: {
          p_claim: Database["public"]["Tables"]["waiver_claims"]["Row"]
          p_extra: Json
          p_league: Database["public"]["Tables"]["leagues"]["Row"]
          p_reason: string
          p_status: string
        }
        Returns: string
      }
      waiver_claim_receipt_internal: {
        Args: {
          p_act_text: string
          p_action_id: string
          p_action_type: string
          p_claim_ids: Json
          p_league_id: string
          p_owner_body: string
          p_owner_data: Json
          p_owner_title: string
          p_reason: string
          p_season: number
          p_team: Database["public"]["Tables"]["teams"]["Row"]
          p_verb: string
        }
        Returns: Json
      }
      waiver_claim_reorder: {
        Args: {
          p_action_id?: string
          p_claim_ids: string[]
          p_league_id: string
          p_reason?: string
          p_team_id: string
        }
        Returns: Json
      }
      waiver_claim_reorder_internal: {
        Args: {
          p_action_id: string
          p_at: string
          p_claim_ids: string[]
          p_league_id: string
          p_reason: string
          p_team_id: string
        }
        Returns: Json
      }
      waiver_claim_submit: {
        Args: {
          p_action_id?: string
          p_add: string
          p_bid?: number
          p_drop?: string
          p_league_id: string
          p_reason?: string
          p_team_id: string
        }
        Returns: Json
      }
      waiver_claim_submit_internal: {
        Args: {
          p_action_id: string
          p_add: string
          p_at: string
          p_bid: number
          p_drop: string
          p_league_id: string
          p_reason: string
          p_team_id: string
        }
        Returns: Json
      }
      waiver_last_open_internal: {
        Args: { p_at: string; p_sched: Json }
        Returns: string
      }
      waiver_last_run_internal: {
        Args: { p_at: string; p_sched: Json }
        Returns: string
      }
      waiver_next_run_internal: {
        Args: { p_after: string; p_sched: Json }
        Returns: string
      }
      waiver_priority_backfill_internal: { Args: never; Returns: Json }
      waiver_priority_seed_internal: {
        Args: { p_league_id: string }
        Returns: Json
      }
      waiver_resolve_run_internal: { Args: { p_input: Json }; Returns: Json }
      waiver_schedule_from_legacy_internal: {
        Args: { p_settings: Json }
        Returns: Json
      }
      waiver_schedule_internal: {
        Args: { p_settings: Json; p_waiver_type: string }
        Returns: Json
      }
      waiver_tick: {
        Args: { p_league_id?: string; p_now?: string }
        Returns: Json
      }
      waiver_window_internal: {
        Args: {
          p_at: string
          p_league: Database["public"]["Tables"]["leagues"]["Row"]
        }
        Returns: Json
      }
      week_games_state_internal: {
        Args: { p_season: number; p_week: number }
        Returns: {
          all_final: boolean
          final_games: number
          open_games: number
          postponed_games: number
          postponed_list: string
          total_games: number
        }[]
      }
      week_lock_release_internal: {
        Args: { p_last_game_ends_at: string; p_starts_at: string }
        Returns: string
      }
      week_median_internal: { Args: { p_points: number[] }; Returns: number }
      week_release_ceiling_internal: {
        Args: { p_starts_at: string }
        Returns: string
      }
      week_release_floor_internal: {
        Args: { p_starts_at: string }
        Returns: string
      }
      week_results_derive_internal: {
        Args: {
          p_league_id: string
          p_projected: boolean
          p_season: number
          p_week: number
        }
        Returns: {
          h2h_result: string
          opponent_team_id: string
          points: number
          second_opponent_team_id: string
          second_result: string
          team_id: string
        }[]
      }
      week_results_pending_internal: {
        Args: { p_league_id: string; p_season: number; p_week: number }
        Returns: Json
      }
      week_results_write_internal: {
        Args: { p_league_id: string; p_season: number; p_week: number }
        Returns: {
          median: number
          results: number
          teams: number
        }[]
      }
      week_scores_owed_internal: {
        Args: { p_league_id: string; p_season: number; p_week: number }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const







// ============================================================================
// Hand-written convenience aliases.
//
// These are NOT emitted by `supabase gen types`. Keep this block when
// regenerating database.ts (or re-add it) — the app imports these from
// `@/types/database`.
// ============================================================================

export type AiCallLog = Database['public']['Tables']['ai_call_log']['Row']
export type AiPersona = Database['public']['Tables']['ai_personas']['Row']
export type Draft = Database['public']['Tables']['drafts']['Row']
export type DraftBid = Database['public']['Tables']['draft_bids']['Row']
export type DraftPick = Database['public']['Tables']['draft_picks']['Row']
export type DraftLiveness = Database['public']['Tables']['draft_liveness']['Row']
export type DraftDndMark = Database['public']['Tables']['draft_dnd_marks']['Row']
export type DraftQueueEntry = Database['public']['Tables']['draft_queues']['Row']
export type League = Database['public']['Tables']['leagues']['Row']
export type LeagueInvite = Database['public']['Tables']['league_invites']['Row']
export type LeagueList = Database['public']['Tables']['league_lists']['Row']
export type LeagueMember = Database['public']['Tables']['league_members']['Row']
export type LeaguePlayerPoolRow =
  Database['public']['Tables']['league_player_pool']['Row']
export type LeagueRoster = Database['public']['Tables']['league_rosters']['Row']
export type LeagueTransaction = Database['public']['Tables']['transactions']['Row']
export type LeagueWeek = Database['public']['Tables']['league_weeks']['Row']
export type CommissionerAction =
  Database['public']['Tables']['commissioner_actions']['Row']
export type CommishLineupAction =
  Database['public']['Tables']['commish_lineup_actions']['Row']
export type CommishMatchupAction =
  Database['public']['Tables']['commish_matchup_actions']['Row']
// 214 (Community C9): server-owned — read only with the service role (Admin › Reports).
export type ContentReport = Database['public']['Tables']['content_reports']['Row']
export type LineupAction = Database['public']['Tables']['lineup_actions']['Row']
export type List = Database['public']['Tables']['lists']['Row']
export type ListComment = Database['public']['Tables']['list_comments']['Row']
export type ListFolder = Database['public']['Tables']['list_folders']['Row']
export type ListPlayer = Database['public']['Tables']['list_players']['Row']
export type Matchup = Database['public']['Tables']['matchups']['Row']
export type PersonaContentItem =
  Database['public']['Tables']['persona_content_items']['Row']
export type PersonaContextRow =
  Database['public']['Tables']['persona_context']['Row']
export type PersonaPost = Database['public']['Tables']['persona_posts']['Row']
export type PersonaSource = Database['public']['Tables']['persona_sources']['Row']
export type PersonaSourceRanking =
  Database['public']['Tables']['persona_source_rankings']['Row']
export type Player = Database['public']['Tables']['players']['Row']
export type Profile = Database['public']['Tables']['profiles']['Row']
/** The signed-in user's own profile as the app holds it (migration 210, F720):
 *  `stripe_customer_id` is not readable through the API roles, and `is_admin`
 *  comes from `is_platform_operator()`, not from the row. */
export type ClientProfile = Omit<Profile, 'stripe_customer_id'>
export type ScheduleAction = Database['public']['Tables']['schedule_actions']['Row']
export type ScoringSystem = Database['public']['Tables']['scoring_systems']['Row']
export type Tag = Database['public']['Tables']['tags']['Row']
export type Team = Database['public']['Tables']['teams']['Row']
export type TeamLineup = Database['public']['Tables']['team_lineups']['Row']
export type TeamManager = Database['public']['Tables']['team_managers']['Row']
export type TeamWeekResult =
  Database['public']['Tables']['team_week_results']['Row']

/** Tier grade a player can be assigned within a ranked list. */
export type ListTier = 'S' | 'A' | 'B' | 'C' | 'D' | 'F'

/** Roster slot a player can occupy in a team list (mirrors the list_players.slot CHECK). */
export type TeamSlot =
  | 'QB'
  | 'RB'
  | 'WR'
  | 'FLEX'
  | 'TE'
  | 'DST'
  | 'K'
  | 'IR'
  | 'BENCH'

/** Shape of lists.roster_settings (JSONB) for team lists. */
export interface ListRosterSettings {
  total: number
  qb: number
  rb: number
  wr: number
  te: number
  flex: number
  k: number
  dst: number
  bench: number
  ir: number
}
