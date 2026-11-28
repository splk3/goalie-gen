export const USER_ROLES = ["coach", "goalie_coach", "club_director", "goalie", "parent"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  coach: "Coach",
  goalie_coach: "Goalie Coach",
  club_director: "Club Director",
  goalie: "Goalie",
  parent: "Parent",
};

export interface UserProfile {
  id: string;
  display_name: string | null;
  roles: UserRole[];
  club_name: string | null;
  team_name: string | null;
  accepted_terms_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserProfileUpdate {
  display_name?: string | null;
  roles?: UserRole[];
  club_name?: string | null;
  team_name?: string | null;
}

export interface DrillMetadataRow {
  slug: string;
  name: string;
  description: string | null;
  drill_creation_date: string;
  drill_updated_date: string | null;
  is_active: boolean;
  team_drill: boolean;
  skill_levels: string[];
  age_levels: string[];
  fundamental_skills: string[];
  skating_skills: string[];
  equipment: string[];
  space_required: string[];
  game_situations: string[];
  has_image: boolean;
  has_video: boolean;
  video_url: string | null;
  progression_count: number;
}

export interface DrillRecord extends DrillMetadataRow {
  favorite_count: number;
  rating_count: number;
  rating_sum: number;
  average_rating: number | null;
  synced_at: string;
  updated_at: string;
}

export interface DrillEngagementStats {
  slug: string;
  favorite_count: number;
  rating_count: number;
  average_rating: number | null;
}

export interface DrillFavoriteRow {
  user_id: string;
  drill_slug: string;
  created_at: string;
}

export interface DrillRatingRow {
  user_id: string;
  drill_slug: string;
  rating: number;
  created_at: string;
  updated_at: string;
}

export type PendingAuthAction =
  | { type: "favorite_drill"; slug: string; drillName?: string }
  | { type: "rate_drill"; slug: string; rating: number; drillName?: string };

export type AuthModalMode = "sign_in" | "sign_up" | "otp" | "forgot_password" | "update_password";

export interface OpenAuthModalOptions {
  mode?: AuthModalMode;
  reason?: string;
  pendingAction?: PendingAuthAction;
  returnTo?: string;
}

export interface SupabaseDatabase {
  __InternalSupabase: {
    PostgrestVersion: "12";
  };
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          roles: string[];
          club_name: string | null;
          team_name: string | null;
          accepted_terms_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          roles?: string[];
          club_name?: string | null;
          team_name?: string | null;
          accepted_terms_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          roles?: string[];
          club_name?: string | null;
          team_name?: string | null;
          accepted_terms_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      drills: {
        Row: {
          slug: string;
          name: string;
          description: string | null;
          drill_creation_date: string;
          drill_updated_date: string | null;
          is_active: boolean;
          team_drill: boolean;
          skill_levels: string[];
          age_levels: string[];
          fundamental_skills: string[];
          skating_skills: string[];
          equipment: string[];
          space_required: string[];
          game_situations: string[];
          has_image: boolean;
          has_video: boolean;
          video_url: string | null;
          progression_count: number;
          favorite_count: number;
          rating_count: number;
          rating_sum: number;
          average_rating: number | null;
          synced_at: string;
          updated_at: string;
        };
        Insert: {
          slug: string;
          name: string;
          description?: string | null;
          drill_creation_date: string;
          drill_updated_date?: string | null;
          is_active?: boolean;
          team_drill?: boolean;
          skill_levels?: string[];
          age_levels?: string[];
          fundamental_skills?: string[];
          skating_skills?: string[];
          equipment?: string[];
          space_required?: string[];
          game_situations?: string[];
          has_image?: boolean;
          has_video?: boolean;
          video_url?: string | null;
          progression_count?: number;
          favorite_count?: number;
          rating_count?: number;
          rating_sum?: number;
          average_rating?: number | null;
          synced_at?: string;
          updated_at?: string;
        };
        Update: {
          slug?: string;
          name?: string;
          description?: string | null;
          drill_creation_date?: string;
          drill_updated_date?: string | null;
          is_active?: boolean;
          team_drill?: boolean;
          skill_levels?: string[];
          age_levels?: string[];
          fundamental_skills?: string[];
          skating_skills?: string[];
          equipment?: string[];
          space_required?: string[];
          game_situations?: string[];
          has_image?: boolean;
          has_video?: boolean;
          video_url?: string | null;
          progression_count?: number;
          favorite_count?: number;
          rating_count?: number;
          rating_sum?: number;
          average_rating?: number | null;
          synced_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      drill_favorites: {
        Row: {
          user_id: string;
          drill_slug: string;
          created_at: string;
        };
        Insert: {
          user_id: string;
          drill_slug: string;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          drill_slug?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      drill_ratings: {
        Row: {
          user_id: string;
          drill_slug: string;
          rating: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          drill_slug: string;
          rating: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          drill_slug?: string;
          rating?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
}
