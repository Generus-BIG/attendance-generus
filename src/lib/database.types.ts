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
    PostgrestVersion: '14.1'
  }
  public: {
    Tables: {
      absensi_kanban_cards: {
        Row: {
          created_at: string
          due_on: string | null
          id: string
          labels: string[]
          notes: string | null
          position: number
          priority: string | null
          reference_url: string | null
          revision: number
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          due_on?: string | null
          id: string
          labels?: string[]
          notes?: string | null
          position: number
          priority?: string | null
          reference_url?: string | null
          revision?: number
          status: string
          title: string
        }
        Update: {
          created_at?: string
          due_on?: string | null
          id?: string
          labels?: string[]
          notes?: string | null
          position?: number
          priority?: string | null
          reference_url?: string | null
          revision?: number
          status?: string
          title?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      attendance: {
        Row: {
          form_id: string | null
          id: string
          is_pending: boolean | null
          merged_with_participant_id: string | null
          participant_id: string | null
          permission_description: string | null
          permission_reason: string | null
          status: string
          temp_category: string | null
          temp_gender: string | null
          temp_group: string | null
          temp_name: string | null
          timestamp: string | null
        }
        ComputedFields: never
        Insert: {
          form_id?: string | null
          id?: string
          is_pending?: boolean | null
          merged_with_participant_id?: string | null
          participant_id?: string | null
          permission_description?: string | null
          permission_reason?: string | null
          status: string
          temp_category?: string | null
          temp_gender?: string | null
          temp_group?: string | null
          temp_name?: string | null
          timestamp?: string | null
        }
        Update: {
          form_id?: string | null
          id?: string
          is_pending?: boolean | null
          merged_with_participant_id?: string | null
          participant_id?: string | null
          permission_description?: string | null
          permission_reason?: string | null
          status?: string
          temp_category?: string | null
          temp_gender?: string | null
          temp_group?: string | null
          temp_name?: string | null
          timestamp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'attendance_form_id_fkey'
            columns: ['form_id']
            isOneToOne: false
            referencedRelation: 'attendance_forms'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'attendance_merged_with_participant_id_fkey'
            columns: ['merged_with_participant_id']
            isOneToOne: false
            referencedRelation: 'participants'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'attendance_participant_id_fkey'
            columns: ['participant_id']
            isOneToOne: false
            referencedRelation: 'participants'
            referencedColumns: ['id']
          },
        ]
      }
      attendance_forms: {
        Row: {
          allowed_categories: string[] | null
          banner: Json | null
          created_at: string
          date: string
          description: string | null
          form_type: string
          id: string
          is_active: boolean
          kelompok_id: string | null
          slug: string
          title: string
          updated_at: string
          venue: Json | null
        }
        ComputedFields: never
        Insert: {
          allowed_categories?: string[] | null
          banner?: Json | null
          created_at?: string
          date?: string
          description?: string | null
          form_type?: string
          id?: string
          is_active?: boolean
          kelompok_id?: string | null
          slug: string
          title: string
          updated_at?: string
          venue?: Json | null
        }
        Update: {
          allowed_categories?: string[] | null
          banner?: Json | null
          created_at?: string
          date?: string
          description?: string | null
          form_type?: string
          id?: string
          is_active?: boolean
          kelompok_id?: string | null
          slug?: string
          title?: string
          updated_at?: string
          venue?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: 'attendance_forms_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      generus_activities: {
        Row: {
          active_days: unknown
          activity_type: string | null
          category_id: string | null
          created_at: string
          end_time: string | null
          ends_on: string | null
          id: string
          kelompok_id: string | null
          location: string | null
          notes: string | null
          occurrence_index: number
          person_in_charge: string | null
          revision: number
          series_id: string | null
          start_time: string | null
          starts_on: string
          title: string
        }
        ComputedFields: never
        Insert: {
          active_days?: never
          activity_type?: string | null
          category_id?: string | null
          created_at?: string
          end_time?: string | null
          ends_on?: string | null
          id: string
          kelompok_id?: string | null
          location?: string | null
          notes?: string | null
          occurrence_index?: number
          person_in_charge?: string | null
          revision?: number
          series_id?: string | null
          start_time?: string | null
          starts_on: string
          title: string
        }
        Update: {
          active_days?: never
          activity_type?: string | null
          category_id?: string | null
          created_at?: string
          end_time?: string | null
          ends_on?: string | null
          id?: string
          kelompok_id?: string | null
          location?: string | null
          notes?: string | null
          occurrence_index?: number
          person_in_charge?: string | null
          revision?: number
          series_id?: string | null
          start_time?: string | null
          starts_on?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: 'generus_activities_category_id_fkey'
            columns: ['category_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'generus_activities_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      lookup_values: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          type: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          type: string
          value: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          type?: string
          value?: string
        }
        Relationships: []
      }
      lupg_activity_photos: {
        Row: {
          caption: string | null
          created_at: string
          file_size: number | null
          id: string
          report_id: string
          sort_order: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          file_size?: number | null
          id?: string
          report_id: string
          sort_order?: number
          storage_path: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          file_size?: number | null
          id?: string
          report_id?: string
          sort_order?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_activity_photos_report_id_fkey'
            columns: ['report_id']
            isOneToOne: false
            referencedRelation: 'lupg_monthly_reports'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_character_monitoring_activities: {
        Row: {
          active: boolean
          activity_code: string
          activity_label: string
          created_at: string
          id: string
          level_code: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          activity_code: string
          activity_label: string
          created_at?: string
          id?: string
          level_code: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          activity_code?: string
          activity_label?: string
          created_at?: string
          id?: string
          level_code?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      lupg_character_monitoring_reports: {
        Row: {
          activity_id: string
          created_at: string
          id: string
          monthly_report_id: string
          notes: string | null
          status: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          created_at?: string
          id?: string
          monthly_report_id: string
          notes?: string | null
          status?: string | null
          updated_at?: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          id?: string
          monthly_report_id?: string
          notes?: string | null
          status?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_character_monitoring_reports_activity_id_fkey'
            columns: ['activity_id']
            isOneToOne: false
            referencedRelation: 'lupg_character_monitoring_activities'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lupg_character_monitoring_reports_monthly_report_id_fkey'
            columns: ['monthly_report_id']
            isOneToOne: false
            referencedRelation: 'lupg_monthly_reports'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_character_target_items: {
        Row: {
          active: boolean
          category_label: string
          created_at: string
          detail_label: string | null
          id: string
          level_code: string
          material_label: string
          month_index: number
          month_label: string
          reference_from: string | null
          reference_to: string | null
          sort_order: number
          source_row: number | null
          source_sheet: string | null
          template_id: string
          updated_at: string
          uses_reference: boolean
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category_label: string
          created_at?: string
          detail_label?: string | null
          id?: string
          level_code: string
          material_label: string
          month_index: number
          month_label: string
          reference_from?: string | null
          reference_to?: string | null
          sort_order?: number
          source_row?: number | null
          source_sheet?: string | null
          template_id: string
          updated_at?: string
          uses_reference?: boolean
        }
        Update: {
          active?: boolean
          category_label?: string
          created_at?: string
          detail_label?: string | null
          id?: string
          level_code?: string
          material_label?: string
          month_index?: number
          month_label?: string
          reference_from?: string | null
          reference_to?: string | null
          sort_order?: number
          source_row?: number | null
          source_sheet?: string | null
          template_id?: string
          updated_at?: string
          uses_reference?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_character_target_items_template_id_fkey'
            columns: ['template_id']
            isOneToOne: false
            referencedRelation: 'lupg_character_target_templates'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_character_target_reports: {
        Row: {
          created_at: string
          discussion_flag: boolean
          id: string
          material_gap: string | null
          monthly_report_id: string
          notes: string | null
          realization_percent: number | null
          reference_from_actual: string | null
          reference_to_actual: string | null
          status: string
          target_item_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discussion_flag?: boolean
          id?: string
          material_gap?: string | null
          monthly_report_id: string
          notes?: string | null
          realization_percent?: number | null
          reference_from_actual?: string | null
          reference_to_actual?: string | null
          status?: string
          target_item_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          discussion_flag?: boolean
          id?: string
          material_gap?: string | null
          monthly_report_id?: string
          notes?: string | null
          realization_percent?: number | null
          reference_from_actual?: string | null
          reference_to_actual?: string | null
          status?: string
          target_item_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_character_target_reports_monthly_report_id_fkey'
            columns: ['monthly_report_id']
            isOneToOne: false
            referencedRelation: 'lupg_monthly_reports'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lupg_character_target_reports_target_item_id_fkey'
            columns: ['target_item_id']
            isOneToOne: false
            referencedRelation: 'lupg_character_target_items'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_character_target_templates: {
        Row: {
          created_at: string
          created_by: string | null
          error_message: string | null
          id: string
          level_code: string
          mapping_json: NonNullable<Json>
          name: string
          parse_confidence: number | null
          parse_result_json: NonNullable<Json>
          parser_method: string
          source_file_path: string | null
          source_file_size: number | null
          source_filename: string | null
          status: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          id?: string
          level_code?: string
          mapping_json?: NonNullable<Json>
          name: string
          parse_confidence?: number | null
          parse_result_json?: NonNullable<Json>
          parser_method?: string
          source_file_path?: string | null
          source_file_size?: number | null
          source_filename?: string | null
          status?: string
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          id?: string
          level_code?: string
          mapping_json?: NonNullable<Json>
          name?: string
          parse_confidence?: number | null
          parse_result_json?: NonNullable<Json>
          parser_method?: string
          source_file_path?: string | null
          source_file_size?: number | null
          source_filename?: string | null
          status?: string
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      lupg_intensif_activities: {
        Row: {
          activity_date: string
          created_at: string
          id: string
          kelompok_id: string
          notes: string | null
          program_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_date: string
          created_at?: string
          id?: string
          kelompok_id: string
          notes?: string | null
          program_code: string
          updated_at?: string
        }
        Update: {
          activity_date?: string
          created_at?: string
          id?: string
          kelompok_id?: string
          notes?: string | null
          program_code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_intensif_activities_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_intensif_attendance: {
        Row: {
          activity_id: string
          created_at: string
          id: string
          notes: string | null
          participant_category_code: string
          participant_gender: string | null
          participant_id: string
          participant_name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          created_at?: string
          id?: string
          notes?: string | null
          participant_category_code: string
          participant_gender?: string | null
          participant_id: string
          participant_name: string
          status: string
          updated_at?: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          participant_category_code?: string
          participant_gender?: string | null
          participant_id?: string
          participant_name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_intensif_attendance_activity_id_fkey'
            columns: ['activity_id']
            isOneToOne: false
            referencedRelation: 'lupg_intensif_activities'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lupg_intensif_attendance_participant_id_fkey'
            columns: ['participant_id']
            isOneToOne: false
            referencedRelation: 'participants'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_metric_definitions: {
        Row: {
          active: boolean
          category_label: string | null
          code: string
          created_at: string
          denominator_label: string | null
          id: string
          name: string
          scope: string
          sort_order: number
          updated_at: string
          value_format: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category_label?: string | null
          code: string
          created_at?: string
          denominator_label?: string | null
          id?: string
          name: string
          scope?: string
          sort_order?: number
          updated_at?: string
          value_format: string
        }
        Update: {
          active?: boolean
          category_label?: string | null
          code?: string
          created_at?: string
          denominator_label?: string | null
          id?: string
          name?: string
          scope?: string
          sort_order?: number
          updated_at?: string
          value_format?: string
        }
        Relationships: []
      }
      lupg_metric_reports: {
        Row: {
          created_at: string
          current_value: number
          denominator: number | null
          id: string
          metric_code: string
          monthly_report_id: string
          notes: string | null
          prev_value: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_value?: number
          denominator?: number | null
          id?: string
          metric_code: string
          monthly_report_id: string
          notes?: string | null
          prev_value?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_value?: number
          denominator?: number | null
          id?: string
          metric_code?: string
          monthly_report_id?: string
          notes?: string | null
          prev_value?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_metric_reports_metric_code_fkey'
            columns: ['metric_code']
            isOneToOne: false
            referencedRelation: 'lupg_metric_definitions'
            referencedColumns: ['code']
          },
          {
            foreignKeyName: 'lupg_metric_reports_monthly_report_id_fkey'
            columns: ['monthly_report_id']
            isOneToOne: false
            referencedRelation: 'lupg_monthly_reports'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_monthly_report_edit_history: {
        Row: {
          action: string
          edited_at: string
          edited_by: string | null
          id: string
          kelompok_id: string
          monthly_report_id: string
          source_table: string
        }
        ComputedFields: never
        Insert: {
          action: string
          edited_at?: string
          edited_by?: string | null
          id?: string
          kelompok_id: string
          monthly_report_id: string
          source_table: string
        }
        Update: {
          action?: string
          edited_at?: string
          edited_by?: string | null
          id?: string
          kelompok_id?: string
          monthly_report_id?: string
          source_table?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_monthly_report_edit_history_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lupg_monthly_report_edit_history_monthly_report_id_fkey'
            columns: ['monthly_report_id']
            isOneToOne: false
            referencedRelation: 'lupg_monthly_reports'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_monthly_reports: {
        Row: {
          created_at: string
          id: string
          kelompok_id: string
          last_edited_at: string | null
          last_edited_by: string | null
          locked: boolean
          month: string
          mustin_attendance_kk: number | null
          mustin_attendance_percent: number | null
          mustin_sensus_kk: number | null
          status: string
          submitted_at: string | null
          submitted_by: string | null
          submitted_by_label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kelompok_id: string
          last_edited_at?: string | null
          last_edited_by?: string | null
          locked?: boolean
          month: string
          mustin_attendance_kk?: number | null
          mustin_attendance_percent?: never
          mustin_sensus_kk?: number | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          submitted_by_label?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          kelompok_id?: string
          last_edited_at?: string | null
          last_edited_by?: string | null
          locked?: boolean
          month?: string
          mustin_attendance_kk?: number | null
          mustin_attendance_percent?: never
          mustin_sensus_kk?: number | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          submitted_by_label?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_monthly_reports_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_mustin_notes: {
        Row: {
          created_at: string
          deadline: string | null
          id: string
          keputusan_rencana: string
          monthly_report_id: string
          pic: string | null
          pokok_masalah: string
          sort_order: number
          status: string
          template_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deadline?: string | null
          id?: string
          keputusan_rencana: string
          monthly_report_id: string
          pic?: string | null
          pokok_masalah: string
          sort_order?: number
          status?: string
          template_code?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deadline?: string | null
          id?: string
          keputusan_rencana?: string
          monthly_report_id?: string
          pic?: string | null
          pokok_masalah?: string
          sort_order?: number
          status?: string
          template_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_mustin_notes_monthly_report_id_fkey'
            columns: ['monthly_report_id']
            isOneToOne: false
            referencedRelation: 'lupg_monthly_reports'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lupg_mustin_notes_template_code_fkey'
            columns: ['template_code']
            isOneToOne: false
            referencedRelation: 'lupg_mustin_templates'
            referencedColumns: ['code']
          },
        ]
      }
      lupg_mustin_templates: {
        Row: {
          active: boolean
          code: string
          created_at: string
          id: string
          label: string
          placeholder: string | null
          sort_order: number
          sub_items: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          id?: string
          label: string
          placeholder?: string | null
          sort_order?: number
          sub_items?: Json | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          id?: string
          label?: string
          placeholder?: string | null
          sort_order?: number
          sub_items?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      lupg_phq_attendance: {
        Row: {
          created_at: string
          id: string
          meeting_id: string
          notes: string | null
          participant_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          meeting_id: string
          notes?: string | null
          participant_id: string
          status: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          meeting_id?: string
          notes?: string | null
          participant_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_phq_attendance_meeting_id_fkey'
            columns: ['meeting_id']
            isOneToOne: false
            referencedRelation: 'lupg_phq_meetings'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lupg_phq_attendance_participant_id_fkey'
            columns: ['participant_id']
            isOneToOne: false
            referencedRelation: 'lupg_phq_participants'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_phq_meetings: {
        Row: {
          activity_date: string
          created_at: string
          id: string
          kelompok_id: string
          month: string | null
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_date: string
          created_at?: string
          id?: string
          kelompok_id: string
          month?: never
          notes?: string | null
          updated_at?: string
        }
        Update: {
          activity_date?: string
          created_at?: string
          id?: string
          kelompok_id?: string
          month?: never
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_phq_meetings_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_phq_monthly_notes: {
        Row: {
          created_at: string
          id: string
          kelompok_id: string
          month: string
          notes: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kelompok_id: string
          month: string
          notes?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          kelompok_id?: string
          month?: string
          notes?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_phq_monthly_notes_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_phq_participants: {
        Row: {
          birth_date: string | null
          category_code: string
          created_at: string
          gender: string
          highest_ayat_from: number | null
          highest_ayat_to: number | null
          highest_juz: number | null
          highest_juz_mastery_percent: number | null
          highest_surat: string | null
          id: string
          kelompok_id: string
          name: string
          status_active: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          category_code: string
          created_at?: string
          gender: string
          highest_ayat_from?: number | null
          highest_ayat_to?: number | null
          highest_juz?: number | null
          highest_juz_mastery_percent?: number | null
          highest_surat?: string | null
          id?: string
          kelompok_id: string
          name: string
          status_active?: boolean
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          category_code?: string
          created_at?: string
          gender?: string
          highest_ayat_from?: number | null
          highest_ayat_to?: number | null
          highest_juz?: number | null
          highest_juz_mastery_percent?: number | null
          highest_surat?: string | null
          id?: string
          kelompok_id?: string
          name?: string
          status_active?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_phq_participants_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_phq_progress: {
        Row: {
          ayat_from: number | null
          ayat_to: number | null
          created_at: string
          id: string
          juz: number | null
          juz_mastery_percent: number | null
          meeting_id: string
          notes: string | null
          participant_id: string
          score: number
          surat: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ayat_from?: number | null
          ayat_to?: number | null
          created_at?: string
          id?: string
          juz?: number | null
          juz_mastery_percent?: number | null
          meeting_id: string
          notes?: string | null
          participant_id: string
          score: number
          surat?: string | null
          updated_at?: string
        }
        Update: {
          ayat_from?: number | null
          ayat_to?: number | null
          created_at?: string
          id?: string
          juz?: number | null
          juz_mastery_percent?: number | null
          meeting_id?: string
          notes?: string | null
          participant_id?: string
          score?: number
          surat?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_phq_progress_meeting_id_fkey'
            columns: ['meeting_id']
            isOneToOne: false
            referencedRelation: 'lupg_phq_meetings'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lupg_phq_progress_participant_id_fkey'
            columns: ['participant_id']
            isOneToOne: false
            referencedRelation: 'lupg_phq_participants'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_presentation_shares: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          kelompok_id: string | null
          month: string
          selected_slide_keys: string[] | null
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          kelompok_id?: string | null
          month: string
          selected_slide_keys?: string[] | null
          token?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          kelompok_id?: string | null
          month?: string
          selected_slide_keys?: string[] | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_presentation_shares_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_program_analytics_shares: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          month: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          month: string
          token?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          month?: string
          token?: string
        }
        Relationships: []
      }
      lupg_program_definitions: {
        Row: {
          active: boolean
          code: string
          count_label: string
          created_at: string
          denominator_label: string
          id: string
          is_cumulative: boolean
          name: string
          reporting_style: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          count_label: string
          created_at?: string
          denominator_label: string
          id?: string
          is_cumulative?: boolean
          name: string
          reporting_style?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string
          count_label?: string
          created_at?: string
          denominator_label?: string
          id?: string
          is_cumulative?: boolean
          name?: string
          reporting_style?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      lupg_program_reports: {
        Row: {
          count_prev_month: number | null
          count_this_month: number
          created_at: string
          denominator: number
          extras: NonNullable<Json>
          id: string
          monthly_report_id: string
          notes: string | null
          program_code: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          count_prev_month?: number | null
          count_this_month?: number
          created_at?: string
          denominator?: number
          extras?: NonNullable<Json>
          id?: string
          monthly_report_id: string
          notes?: string | null
          program_code: string
          updated_at?: string
        }
        Update: {
          count_prev_month?: number | null
          count_this_month?: number
          created_at?: string
          denominator?: number
          extras?: NonNullable<Json>
          id?: string
          monthly_report_id?: string
          notes?: string | null
          program_code?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_program_reports_monthly_report_id_fkey'
            columns: ['monthly_report_id']
            isOneToOne: false
            referencedRelation: 'lupg_monthly_reports'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lupg_program_reports_program_code_fkey'
            columns: ['program_code']
            isOneToOne: false
            referencedRelation: 'lupg_program_definitions'
            referencedColumns: ['code']
          },
        ]
      }
      lupg_sarpras_items: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      lupg_sarpras_reports: {
        Row: {
          created_at: string
          id: string
          is_fulfilled: boolean
          item_id: string
          monthly_report_id: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_fulfilled?: boolean
          item_id: string
          monthly_report_id: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_fulfilled?: boolean
          item_id?: string
          monthly_report_id?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_sarpras_reports_item_id_fkey'
            columns: ['item_id']
            isOneToOne: false
            referencedRelation: 'lupg_sarpras_items'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lupg_sarpras_reports_monthly_report_id_fkey'
            columns: ['monthly_report_id']
            isOneToOne: false
            referencedRelation: 'lupg_monthly_reports'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_sensus: {
        Row: {
          category_code: string
          count: number
          created_at: string
          gender: string
          id: string
          kelompok_id: string
          last_updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category_code: string
          count?: number
          created_at?: string
          gender: string
          id?: string
          kelompok_id: string
          last_updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category_code?: string
          count?: number
          created_at?: string
          gender?: string
          id?: string
          kelompok_id?: string
          last_updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_sensus_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_sensus_snapshots: {
        Row: {
          category_code: string
          count: number
          created_at: string
          gender: string
          id: string
          kelompok_id: string
          monthly_report_id: string
        }
        ComputedFields: never
        Insert: {
          category_code: string
          count: number
          created_at?: string
          gender: string
          id?: string
          kelompok_id: string
          monthly_report_id: string
        }
        Update: {
          category_code?: string
          count?: number
          created_at?: string
          gender?: string
          id?: string
          kelompok_id?: string
          monthly_report_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_sensus_snapshots_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lupg_sensus_snapshots_monthly_report_id_fkey'
            columns: ['monthly_report_id']
            isOneToOne: false
            referencedRelation: 'lupg_monthly_reports'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_shodaqoh: {
        Row: {
          created_at: string
          id: string
          jumlah_kk: number
          monthly_report_id: string
          nominal: number
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          jumlah_kk?: number
          monthly_report_id: string
          nominal?: number
          notes?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          jumlah_kk?: number
          monthly_report_id?: string
          nominal?: number
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lupg_shodaqoh_monthly_report_id_fkey'
            columns: ['monthly_report_id']
            isOneToOne: true
            referencedRelation: 'lupg_monthly_reports'
            referencedColumns: ['id']
          },
        ]
      }
      participants: {
        Row: {
          birth_date: string | null
          birth_place: string | null
          category_id: string | null
          created_at: string | null
          gender: string | null
          group_id: string | null
          id: string
          is_khusus: boolean
          name: string
          sensus_sync_reverted_at: string | null
          status_active: boolean | null
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          birth_place?: string | null
          category_id?: string | null
          created_at?: string | null
          gender?: string | null
          group_id?: string | null
          id?: string
          is_khusus?: boolean
          name: string
          sensus_sync_reverted_at?: string | null
          status_active?: boolean | null
        }
        Update: {
          birth_date?: string | null
          birth_place?: string | null
          category_id?: string | null
          created_at?: string | null
          gender?: string | null
          group_id?: string | null
          id?: string
          is_khusus?: boolean
          name?: string
          sensus_sync_reverted_at?: string | null
          status_active?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: 'participants_category_id_fkey'
            columns: ['category_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'participants_group_id_fkey'
            columns: ['group_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      pending_participants: {
        Row: {
          attendance_ref_ids: string[] | null
          birth_date: string | null
          birth_place: string | null
          created_at: string | null
          id: string
          name: string
          status: string | null
          suggested_category: string | null
          suggested_gender: string | null
          suggested_group: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          attendance_ref_ids?: string[] | null
          birth_date?: string | null
          birth_place?: string | null
          created_at?: string | null
          id?: string
          name: string
          status?: string | null
          suggested_category?: string | null
          suggested_gender?: string | null
          suggested_group?: string | null
          updated_at?: string | null
        }
        Update: {
          attendance_ref_ids?: string[] | null
          birth_date?: string | null
          birth_place?: string | null
          created_at?: string | null
          id?: string
          name?: string
          status?: string | null
          suggested_category?: string | null
          suggested_gender?: string | null
          suggested_group?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      public_dashboard_shares: {
        Row: {
          created_at: string
          created_by: string | null
          display_mode: string
          form_ids: string[]
          form_mode: string
          id: string
          is_active: boolean
          name: string
          scope: string
          token: string
          updated_at: string
          visible_sections: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          display_mode?: string
          form_ids?: string[]
          form_mode?: string
          id?: string
          is_active?: boolean
          name: string
          scope?: string
          token?: string
          updated_at?: string
          visible_sections?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          created_by?: string | null
          display_mode?: string
          form_ids?: string[]
          form_mode?: string
          id?: string
          is_active?: boolean
          name?: string
          scope?: string
          token?: string
          updated_at?: string
          visible_sections?: NonNullable<Json>
        }
        Relationships: []
      }
      sensus_sync_items: {
        Row: {
          confidence: string
          created_at: string
          deleted_participant_id: string | null
          error: string | null
          id: string
          matched_participant_id: string | null
          patch: NonNullable<Json>
          run_id: string
          source_birth_date: string | null
          source_gender: string
          source_kategori: string
          source_kelompok: string
          source_khusus: boolean
          source_name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          confidence: string
          created_at?: string
          deleted_participant_id?: string | null
          error?: string | null
          id?: string
          matched_participant_id?: string | null
          patch?: NonNullable<Json>
          run_id: string
          source_birth_date?: string | null
          source_gender: string
          source_kategori: string
          source_kelompok: string
          source_khusus?: boolean
          source_name: string
          status?: string
        }
        Update: {
          confidence?: string
          created_at?: string
          deleted_participant_id?: string | null
          error?: string | null
          id?: string
          matched_participant_id?: string | null
          patch?: NonNullable<Json>
          run_id?: string
          source_birth_date?: string | null
          source_gender?: string
          source_kategori?: string
          source_kelompok?: string
          source_khusus?: boolean
          source_name?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sensus_sync_items_matched_participant_id_fkey'
            columns: ['matched_participant_id']
            isOneToOne: false
            referencedRelation: 'participants'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sensus_sync_items_run_id_fkey'
            columns: ['run_id']
            isOneToOne: false
            referencedRelation: 'sensus_sync_runs'
            referencedColumns: ['id']
          },
        ]
      }
      sensus_sync_runs: {
        Row: {
          conflict_count: number
          created_at: string
          duplicate_count: number
          error: string | null
          id: string
          mode: string
          row_count: number
          source_fetched_at: string
          status: string
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          conflict_count?: number
          created_at?: string
          duplicate_count?: number
          error?: string | null
          id?: string
          mode: string
          row_count?: number
          source_fetched_at?: string
          status?: string
          triggered_by?: string | null
        }
        Update: {
          conflict_count?: number
          created_at?: string
          duplicate_count?: number
          error?: string | null
          id?: string
          mode?: string
          row_count?: number
          source_fetched_at?: string
          status?: string
          triggered_by?: string | null
        }
        Relationships: []
      }
      sensus_sync_settings: {
        Row: {
          auto_apply_new: boolean
          cron_daily_time: string | null
          cron_expression: string | null
          cron_mode: string
          id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_apply_new?: boolean
          cron_daily_time?: string | null
          cron_expression?: string | null
          cron_mode?: string
          id?: number
          updated_at?: string
        }
        Update: {
          auto_apply_new?: boolean
          cron_daily_time?: string | null
          cron_expression?: string | null
          cron_mode?: string
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      lupg_intensif_summary: {
        Row: {
          activity_count: number | null
          kelompok_id: string | null
          month: string | null
          present_participant_count: number | null
          program_code: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'lupg_intensif_activities_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_phq_summary: {
        Row: {
          average_score: number | null
          kelompok_id: string | null
          meeting_count: number | null
          month: string | null
          present_participant_count: number | null
          progressed_participant_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'lupg_phq_meetings_kelompok_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      lupg_sensus_participant_derived: {
        Row: {
          category_code: string | null
          count: number | null
          gender: string | null
          kelompok_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'participants_group_id_fkey'
            columns: ['kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
      unmatched_attendance: {
        Row: {
          form_kelompok_id: string | null
          form_title: string | null
          id: string | null
          status: string | null
          temp_group: string | null
          temp_name: string | null
          timestamp: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'attendance_forms_kelompok_id_fkey'
            columns: ['form_kelompok_id']
            isOneToOne: false
            referencedRelation: 'lookup_values'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Functions: {
      apply_sensus_sync_items: { Args: { p_item_ids: string[] }; Returns: Json }
      calculate_age: { Args: { birth: string }; Returns: number }
      can_manage_absensi_planning: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      change_generus_activities: {
        Args: {
          p_changes?: Json
          p_expected_revision: number
          p_id: string
          p_scope: string
        }
        Returns: number
      }
      create_generus_activities: {
        Args: {
          p_activity: Json
          p_id: string
          p_repeat?: string
          p_repeat_until?: string
        }
        Returns: string
      }
      delete_absensi_kanban_card: {
        Args: { p_expected_revision: number; p_id: string }
        Returns: undefined
      }
      delete_attendance_form: { Args: { p_id: string }; Returns: undefined }
      delete_unmatched_attendance: {
        Args: { p_attendance_id: string }
        Returns: boolean
      }
      events_apply: {
        Args: {
          p_action: string
          p_data: Json
          p_event: string
          p_request: string
          p_revision: number
        }
        Returns: string
      }
      events_calendar: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          starts_on: string
          title: string
        }[]
      }
      events_duplicate: {
        Args: {
          p_config: Json
          p_prizes: boolean
          p_request: string
          p_source: string
          p_staff: boolean
        }
        Returns: string
      }
      events_lookup: {
        Args: { p_name: string; p_token: string }
        Returns: Json
      }
      events_read: { Args: { p_event?: string }; Returns: Json }
      events_save_material: {
        Args: {
          p_case: string
          p_code: string
          p_pin: string
          p_questions: string
          p_revision: number
          p_token: string
        }
        Returns: undefined
      }
      events_screen: {
        Args: { p_pin?: string; p_token: string }
        Returns: Json
      }
      fn_lupg_record_monthly_report_edit: {
        Args: { p_action: string; p_report_id: string; p_source_table: string }
        Returns: undefined
      }
      get_public_dashboard_payload: {
        Args: { p_month?: string; p_token: string }
        Returns: Json
      }
      get_public_lupg_presentation_payload: {
        Args: { p_token: string }
        Returns: Json
      }
      get_public_lupg_presentation_payload_base: {
        Args: { p_token: string }
        Returns: Json
      }
      get_public_lupg_program_analytics_payload: {
        Args: { p_month?: string; p_token: string }
        Returns: Json
      }
      get_public_lupg_program_analytics_photo_paths: {
        Args: { p_month?: string; p_token: string }
        Returns: Json
      }
      link_unmatched_attendance: {
        Args: { p_attendance_id: string; p_participant_id: string }
        Returns: boolean
      }
      list_lupg_desa_sensus_totals: {
        Args: Record<PropertyKey, never>
        Returns: {
          category_code: string
          count: number
          gender: string
        }[]
      }
      list_lupg_intensif_candidates: {
        Args: { p_kelompok_id: string; p_program_code: string }
        Returns: {
          birth_date: string
          birth_place: string
          category_code: string
          gender: string
          id: string
          kelompok_id: string
          name: string
          status_active: boolean
        }[]
      }
      lupg_activity_photo_path_matches_report: {
        Args: { p_path: string; p_report_id: string }
        Returns: boolean
      }
      lupg_get_last_editor_display: {
        Args: { p_report_id: string }
        Returns: string
      }
      lupg_get_monthly_audit_dashboard: {
        Args: { p_month: string }
        Returns: {
          history: Json
          kelompok_id: string
          kelompok_name: string
          last_edited_at: string
          last_editor_display_name: string
          report_id: string
          status: string
          submitted_at: string
          submitted_by_label: string
        }[]
      }
      lupg_get_monthly_report_edit_history: {
        Args: { p_limit?: number; p_report_id: string }
        Returns: {
          action: string
          edited_at: string
          edited_by: string
          editor_display_name: string
          id: string
          kelompok_id: string
          monthly_report_id: string
          source_table: string
        }[]
      }
      lupg_get_submitter_display: {
        Args: { p_user_id: string }
        Returns: string
      }
      lupg_mr_readable: { Args: { p_mr_id: string }; Returns: boolean }
      lupg_mr_writable: { Args: { p_mr_id: string }; Returns: boolean }
      lupg_presentation_source_payload: {
        Args: { p_token: string }
        Returns: Json
      }
      lupg_sync_derived_sensus: {
        Args: { p_kelompok_id: string }
        Returns: undefined
      }
      lupg_touch_monthly_report: {
        Args: { p_report_id: string }
        Returns: undefined
      }
      lupg_upsert_sensus_for_report: {
        Args: {
          p_category_code: string
          p_count: number
          p_gender: string
          p_report_id: string
        }
        Returns: {
          category_code: string
          count: number
          created_at: string
          gender: string
          id: string
          kelompok_id: string
          last_updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'lupg_sensus'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      move_absensi_kanban_card: {
        Args: {
          p_before_id?: string
          p_expected_revision: number
          p_id: string
          p_status: string
        }
        Returns: undefined
      }
      normalize_participant_name: { Args: { input: string }; Returns: string }
      preview_sensus_sync_revert: { Args: { p_run_id: string }; Returns: Json }
      promote_eligible_gpn: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      record_temporary_attendance: {
        Args: {
          p_form_id?: string
          p_permission_description?: string
          p_permission_reason?: string
          p_status: string
          p_temp_category?: string
          p_temp_gender?: string
          p_temp_group?: string
          p_temp_name?: string
          p_timestamp: string
        }
        Returns: string
      }
      revert_sensus_sync_run: { Args: { p_run_id: string }; Returns: Json }
      rotate_lupg_presentation_share: {
        Args: { p_share_id: string }
        Returns: {
          created_at: string
          id: string
          is_active: boolean
          kelompok_id: string | null
          month: string
          selected_slide_keys: string[] | null
          token: string
        }
        SetofOptions: {
          from: '*'
          to: 'lupg_presentation_shares'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rotate_lupg_program_analytics_share: {
        Args: { p_share_id: string }
        Returns: {
          created_at: string
          id: string
          is_active: boolean
          month: string
          token: string
        }
        SetofOptions: {
          from: '*'
          to: 'lupg_program_analytics_shares'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      save_absensi_kanban_card: {
        Args: {
          p_card: Json
          p_expected_revision?: number
          p_id: string
          p_status?: string
        }
        Returns: string
      }
      search_form_participants: {
        Args: { p_form_id: string; p_query?: string }
        Returns: {
          category_name: string
          gender: string
          group_name: string
          id: string
          name: string
        }[]
      }
      sensus_sync_cron_configure: {
        Args: { p_expression?: string; p_mode: string; p_time?: string }
        Returns: Json
      }
      sensus_sync_is_cron_bearer: {
        Args: { p_token: string }
        Returns: boolean
      }
      sensus_sync_reconcile_applied: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      submit_attendance_guarded: {
        Args: {
          p_form_id: string
          p_participant_id: string
          p_permission_description?: string
          p_permission_reason?: string
          p_position?: Json
          p_status: string
          p_temp_category?: string
          p_temp_gender?: string
          p_temp_group?: string
          p_temp_name?: string
        }
        Returns: string
      }
      submit_pending_attendance_guarded: {
        Args: {
          p_birth_date: string
          p_birth_place: string
          p_form_id: string
          p_permission_description: string
          p_permission_reason: string
          p_position?: Json
          p_status: string
          p_temp_category: string
          p_temp_gender: string
          p_temp_group: string
          p_temp_name: string
        }
        Returns: {
          attendance_id: string
          outcome: string
          pending_participant_id: string
        }[]
      }
      update_lupg_intensif_participant: {
        Args: {
          p_birth_date: string
          p_birth_place: string
          p_category_code: string
          p_gender: string
          p_name: string
          p_participant_id: string
          p_status_active: boolean
        }
        Returns: {
          birth_date: string
          birth_place: string
          category_code: string
          gender: string
          id: string
          kelompok_id: string
          name: string
          status_active: boolean
        }[]
      }
      user_kelompok: { Args: Record<PropertyKey, never>; Returns: string }
      user_kelompok_id: { Args: Record<PropertyKey, never>; Returns: string }
      user_role: { Args: Record<PropertyKey, never>; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
