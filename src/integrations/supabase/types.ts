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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      checklist_items: {
        Row: {
          active: boolean
          category: Database["public"]["Enums"]["item_category"]
          created_at: string
          id: string
          label: string
          position: number
        }
        Insert: {
          active?: boolean
          category: Database["public"]["Enums"]["item_category"]
          created_at?: string
          id?: string
          label: string
          position?: number
        }
        Update: {
          active?: boolean
          category?: Database["public"]["Enums"]["item_category"]
          created_at?: string
          id?: string
          label?: string
          position?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      routes: {
        Row: {
          active: boolean
          created_at: string
          destination_label: string | null
          destination_lat: number | null
          destination_lng: number | null
          distance_km: number | null
          geometry: Json | null
          id: string
          learned: boolean
          name: string
          origin_label: string | null
          origin_lat: number | null
          origin_lng: number | null
          updated_at: string
          usage_count: number
        }
        Insert: {
          active?: boolean
          created_at?: string
          destination_label?: string | null
          destination_lat?: number | null
          destination_lng?: number | null
          distance_km?: number | null
          geometry?: Json | null
          id?: string
          learned?: boolean
          name: string
          origin_label?: string | null
          origin_lat?: number | null
          origin_lng?: number | null
          updated_at?: string
          usage_count?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          destination_label?: string | null
          destination_lat?: number | null
          destination_lng?: number | null
          distance_km?: number | null
          geometry?: Json | null
          id?: string
          learned?: boolean
          name?: string
          origin_label?: string | null
          origin_lat?: number | null
          origin_lng?: number | null
          updated_at?: string
          usage_count?: number
        }
        Relationships: []
      }
      trip_locations: {
        Row: {
          accuracy: number | null
          captured_at: string
          heading: number | null
          id: number
          lat: number
          lng: number
          speed_kmh: number | null
          trip_id: string
        }
        Insert: {
          accuracy?: number | null
          captured_at?: string
          heading?: number | null
          id?: number
          lat: number
          lng: number
          speed_kmh?: number | null
          trip_id: string
        }
        Update: {
          accuracy?: number | null
          captured_at?: string
          heading?: number | null
          id?: number
          lat?: number
          lng?: number
          speed_kmh?: number | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_locations_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_pauses: {
        Row: {
          duration_seconds: number | null
          id: string
          lat: number | null
          lng: number | null
          paused_at: string
          resumed_at: string | null
          trip_id: string
        }
        Insert: {
          duration_seconds?: number | null
          id?: string
          lat?: number | null
          lng?: number | null
          paused_at?: string
          resumed_at?: string | null
          trip_id: string
        }
        Update: {
          duration_seconds?: number | null
          id?: string
          lat?: number | null
          lng?: number | null
          paused_at?: string
          resumed_at?: string | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_pauses_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_pdfs: {
        Row: {
          created_at: string
          id: string
          storage_path: string
          trip_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          storage_path: string
          trip_id: string
        }
        Update: {
          created_at?: string
          id?: string
          storage_path?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_pdfs_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_responses: {
        Row: {
          answer: string
          created_at: string
          id: string
          item_id: string
          observation: string | null
          phase: string
          photo_url: string | null
          trip_id: string
        }
        Insert: {
          answer: string
          created_at?: string
          id?: string
          item_id: string
          observation?: string | null
          phase?: string
          photo_url?: string | null
          trip_id: string
        }
        Update: {
          answer?: string
          created_at?: string
          id?: string
          item_id?: string
          observation?: string | null
          phase?: string
          photo_url?: string | null
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trip_responses_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "checklist_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_responses_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          avg_speed: number | null
          chassi: string | null
          completed_at: string | null
          created_at: string
          destination: string | null
          distance_km: number | null
          driver_id: string
          finished_at: string | null
          id: string
          last_lat: number | null
          last_lng: number | null
          last_location_at: string | null
          max_speed: number | null
          moving_seconds: number | null
          notes: string | null
          paused_seconds: number | null
          planned_route: Json | null
          plate: string | null
          route_id: string | null
          share_token: string | null
          started_at: string
          started_trip_at: string | null
          status: Database["public"]["Enums"]["trip_status"]
          stops_count: number | null
          vehicle: string | null
          vehicle_id: string | null
        }
        Insert: {
          avg_speed?: number | null
          chassi?: string | null
          completed_at?: string | null
          created_at?: string
          destination?: string | null
          distance_km?: number | null
          driver_id: string
          finished_at?: string | null
          id?: string
          last_lat?: number | null
          last_lng?: number | null
          last_location_at?: string | null
          max_speed?: number | null
          moving_seconds?: number | null
          notes?: string | null
          paused_seconds?: number | null
          planned_route?: Json | null
          plate?: string | null
          route_id?: string | null
          share_token?: string | null
          started_at?: string
          started_trip_at?: string | null
          status?: Database["public"]["Enums"]["trip_status"]
          stops_count?: number | null
          vehicle?: string | null
          vehicle_id?: string | null
        }
        Update: {
          avg_speed?: number | null
          chassi?: string | null
          completed_at?: string | null
          created_at?: string
          destination?: string | null
          distance_km?: number | null
          driver_id?: string
          finished_at?: string | null
          id?: string
          last_lat?: number | null
          last_lng?: number | null
          last_location_at?: string | null
          max_speed?: number | null
          moving_seconds?: number | null
          notes?: string | null
          paused_seconds?: number | null
          planned_route?: Json | null
          plate?: string | null
          route_id?: string | null
          share_token?: string | null
          started_at?: string
          started_trip_at?: string | null
          status?: Database["public"]["Enums"]["trip_status"]
          stops_count?: number | null
          vehicle?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trips_route_id_fkey"
            columns: ["route_id"]
            isOneToOne: false
            referencedRelation: "routes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vehicles: {
        Row: {
          active: boolean
          brand: string | null
          chassi: string
          created_at: string
          id: string
          model: string | null
          plate: string | null
          updated_at: string
          year: number | null
        }
        Insert: {
          active?: boolean
          brand?: string | null
          chassi: string
          created_at?: string
          id?: string
          model?: string | null
          plate?: string | null
          updated_at?: string
          year?: number | null
        }
        Update: {
          active?: boolean
          brand?: string | null
          chassi?: string
          created_at?: string
          id?: string
          model?: string | null
          plate?: string | null
          updated_at?: string
          year?: number | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      trip_token_matches: {
        Args: { _token: string; _trip_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "motorista"
      item_category: "obrigatorio" | "avaria"
      trip_status:
        | "em_andamento"
        | "concluida"
        | "em_viagem"
        | "chegada_pendente"
        | "arquivada"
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
  public: {
    Enums: {
      app_role: ["admin", "motorista"],
      item_category: ["obrigatorio", "avaria"],
      trip_status: [
        "em_andamento",
        "concluida",
        "em_viagem",
        "chegada_pendente",
        "arquivada",
      ],
    },
  },
} as const
