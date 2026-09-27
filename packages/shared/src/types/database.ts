/**
 * Hand-maintained mirror of supabase/schema.sql.
 *
 * If you have the Supabase CLI configured, prefer regenerating this file
 * instead of hand-editing it:
 *
 *   supabase gen types typescript --project-id <project-id> > packages/shared/src/types/database.ts
 *
 * The shape below matches the CLI's output format (Database / Tables / Row /
 * Insert / Update) so swapping in a generated file is a drop-in replacement.
 */

export type UserRole = 'customer' | 'worker' | 'admin';

export type JobStatus = 'requested' | 'assigned' | 'on_the_way' | 'arrived' | 'in_progress' | 'completed' | 'cancelled';

export type PaymentStatus = 'unpaid' | 'escrow_held' | 'pending_confirmation' | 'disputed' | 'paid' | 'refunded';

export type PaymentMethod = 'cash' | 'kbzpay' | 'wavepay' | 'card';

export type BookingWindow = 'morning' | 'afternoon' | 'evening';

export type PaymentEventType =
  | 'customer_claimed_paid'
  | 'worker_confirmed_received'
  | 'dispute_raised'
  | 'admin_resolved_paid'
  | 'admin_resolved_unpaid';

export type MandalayTownship =
  | 'aungmyethazan'
  | 'chanayethazan'
  | 'maha_aungmye'
  | 'chan_mya_tharsi'
  | 'pyigyidagon'
  | 'amarapura'
  | 'patheingyi';

export type ZoneTier = 'same_township' | 'other_township';

/** Postgres `point` type as returned by supabase-js: `{ x: longitude, y: latitude }`. */
export interface GeoPoint {
  x: number;
  y: number;
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          role: UserRole;
          avatar_url: string | null;
          created_at: string;
          deleted_at: string | null;
          email_verified: boolean;
        };
        Insert: {
          id: string;
          full_name: string;
          role?: UserRole;
          avatar_url?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          email_verified?: boolean;
        };
        Update: {
          id?: string;
          full_name?: string;
          role?: UserRole;
          avatar_url?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          email_verified?: boolean;
        };
        Relationships: [];
      };
      profile_private: {
        Row: {
          id: string;
          phone_number: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      worker_profiles: {
        Row: {
          id: string;
          skills: string[];
          is_verified: boolean;
          is_available: boolean;
          rating_avg: number | null;
          total_jobs: number | null;
          payout_info: Record<string, unknown>;
          coverage_townships: MandalayTownship[];
          home_township: MandalayTownship | null;
          suspended_at: string | null;
        };
        Insert: {
          id: string;
          skills?: string[];
          is_verified?: boolean;
          is_available?: boolean;
          rating_avg?: number | null;
          total_jobs?: number | null;
          payout_info?: Record<string, unknown>;
          coverage_townships?: MandalayTownship[];
          home_township?: MandalayTownship | null;
          suspended_at?: string | null;
        };
        Update: {
          id?: string;
          skills?: string[];
          is_verified?: boolean;
          is_available?: boolean;
          rating_avg?: number | null;
          total_jobs?: number | null;
          payout_info?: Record<string, unknown>;
          coverage_townships?: MandalayTownship[];
          home_township?: MandalayTownship | null;
          suspended_at?: string | null;
        };
        Relationships: [];
      };
      jobs: {
        Row: {
          id: string;
          customer_id: string;
          worker_id: string | null;
          category: string;
          description: string;
          location_address: string;
          location_coords: GeoPoint | null;
          status: JobStatus;
          estimated_amount: number;
          payment_status: PaymentStatus;
          payment_method: PaymentMethod;
          photo_url: string | null;
          photo_urls: string[];
          service_id: string | null;
          township: MandalayTownship | null;
          scheduled_date: string | null;
          scheduled_window: BookingWindow | null;
          materials_amount: number;
          cancellation_reason: string | null;
          assigned_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          customer_id: string;
          worker_id?: string | null;
          category: string;
          description: string;
          location_address: string;
          location_coords?: GeoPoint | null;
          status?: JobStatus;
          estimated_amount?: number;
          payment_status?: PaymentStatus;
          payment_method?: PaymentMethod;
          photo_url?: string | null;
          photo_urls?: string[];
          service_id?: string | null;
          township?: MandalayTownship | null;
          scheduled_date?: string | null;
          scheduled_window?: BookingWindow | null;
          materials_amount?: number;
          cancellation_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          customer_id?: string;
          worker_id?: string | null;
          category?: string;
          description?: string;
          location_address?: string;
          location_coords?: GeoPoint | null;
          status?: JobStatus;
          estimated_amount?: number;
          payment_status?: PaymentStatus;
          payment_method?: PaymentMethod;
          photo_url?: string | null;
          photo_urls?: string[];
          service_id?: string | null;
          township?: MandalayTownship | null;
          scheduled_date?: string | null;
          scheduled_window?: BookingWindow | null;
          materials_amount?: number;
          cancellation_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      push_tokens: {
        Row: {
          id: string;
          user_id: string;
          token: string;
          platform: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          token: string;
          platform?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          token?: string;
          platform?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      job_auto_releases: {
        Row: {
          id: string;
          job_id: string;
          worker_id: string;
          released_at: string;
        };
        Insert: {
          id?: string;
          job_id: string;
          worker_id: string;
          released_at?: string;
        };
        Update: {
          id?: string;
          job_id?: string;
          worker_id?: string;
          released_at?: string;
        };
        Relationships: [];
      };
      job_cancellation_events: {
        Row: {
          id: string;
          job_id: string;
          cancelled_by: string;
          cancelled_by_role: 'customer' | 'worker' | 'admin';
          job_status_at_cancellation: JobStatus;
          reason: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          job_id: string;
          cancelled_by: string;
          cancelled_by_role: 'customer' | 'worker' | 'admin';
          job_status_at_cancellation: JobStatus;
          reason?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          job_id?: string;
          cancelled_by?: string;
          cancelled_by_role?: 'customer' | 'worker' | 'admin';
          job_status_at_cancellation?: JobStatus;
          reason?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      payment_events: {
        Row: {
          id: string;
          job_id: string;
          event_type: PaymentEventType;
          actor_id: string;
          amount: number | null;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          job_id: string;
          event_type: PaymentEventType;
          actor_id: string;
          amount?: number | null;
          note?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      job_payouts: {
        Row: {
          id: string;
          job_id: string;
          worker_id: string;
          gross_amount: number;
          commission_rate: number;
          platform_fee_amount: number;
          worker_payout_amount: number;
          paid_out_at: string | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      ratings: {
        Row: {
          id: string;
          job_id: string;
          worker_id: string;
          customer_id: string;
          stars: number;
          comment: string | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      saved_addresses: {
        Row: {
          id: string;
          customer_id: string;
          label: string;
          address: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          customer_id: string;
          label: string;
          address: string;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      worker_verification: {
        Row: {
          worker_id: string;
          nrc_number: string | null;
          nrc_photo_path: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          worker_id: string;
          nrc_number?: string | null;
          nrc_photo_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          worker_id?: string;
          nrc_number?: string | null;
          nrc_photo_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      technician_services: {
        Row: {
          id: string;
          worker_id: string;
          is_diagnostic_fee: boolean;
          zone_tier: ZoneTier | null;
          category: string | null;
          title: string;
          description: string | null;
          price: number;
          is_active: boolean;
          rate_last_updated_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          worker_id: string;
          is_diagnostic_fee?: boolean;
          zone_tier?: ZoneTier | null;
          category?: string | null;
          title: string;
          description?: string | null;
          price: number;
          is_active?: boolean;
          rate_last_updated_at?: string;
          created_at?: string;
        };
        Update: {
          zone_tier?: ZoneTier | null;
          category?: string | null;
          title?: string;
          description?: string | null;
          price?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      // body is encrypted at rest (body_encrypted bytea) — there's no client
      // grant to select/insert this table directly anymore. Use the
      // get_job_messages/send_job_message functions below, which decrypt
      // server-side and return plaintext body. read_at stays directly
      // updatable (see JobMessageUpdate) since it isn't sensitive.
      job_messages: {
        Row: {
          id: string;
          job_id: string;
          sender_id: string;
          body_encrypted: string;
          read_at: string | null;
          created_at: string;
        };
        Insert: never;
        Update: {
          read_at?: string | null;
        };
        Relationships: [];
      };
      feedback: {
        Row: {
          id: string;
          user_id: string;
          category: 'bug' | 'suggestion' | 'compliment' | 'other';
          message: string;
          reviewed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          category: 'bug' | 'suggestion' | 'compliment' | 'other';
          message: string;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Update: {
          reviewed_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      claim_payment_sent: {
        Args: { p_job_id: string; p_amount: number; p_note?: string | null };
        Returns: void;
      };
      confirm_payment_received: {
        Args: { p_job_id: string; p_note?: string | null };
        Returns: void;
      };
      dispute_payment: {
        Args: { p_job_id: string; p_note?: string | null };
        Returns: void;
      };
      admin_resolve_payment: {
        Args: { p_job_id: string; p_resolve_as: 'paid' | 'unpaid'; p_note?: string | null };
        Returns: void;
      };
      rate_job: {
        Args: { p_job_id: string; p_stars: number; p_comment?: string | null };
        Returns: void;
      };
      complete_job_with_price: {
        Args: { p_job_id: string; p_amount: number; p_materials_amount?: number };
        Returns: void;
      };
      get_low_price_flags: {
        Args: Record<string, never>;
        Returns: {
          job_id: string;
          category: string;
          worker_id: string;
          worker_name: string;
          labor_amount: number;
          category_avg_labor_amount: number;
          category_job_count: number;
          completed_at: string;
        }[];
      };
      get_late_cancellation_flags: {
        Args: Record<string, never>;
        Returns: {
          person_id: string;
          person_name: string;
          person_role: 'customer' | 'worker' | 'admin';
          cancellation_count: number;
          last_cancelled_at: string;
        }[];
      };
      get_high_materials_flags: {
        Args: Record<string, never>;
        Returns: {
          job_id: string;
          category: string;
          worker_id: string;
          worker_name: string;
          materials_amount: number;
          category_avg_materials_amount: number;
          category_job_count: number;
          completed_at: string;
        }[];
      };
      mark_payout_paid: {
        Args: { p_payout_id: string };
        Returns: void;
      };
      delete_own_account: {
        Args: Record<string, never>;
        Returns: void;
      };
      get_customer_trust_info: {
        Args: { p_customer_id: string };
        Returns: { completed_jobs: number; cancelled_jobs: number; member_since: string }[];
      };
      get_job_messages: {
        Args: { p_job_id: string };
        Returns: { id: string; job_id: string; sender_id: string; body: string; read_at: string | null; created_at: string }[];
      };
      send_job_message: {
        Args: { p_job_id: string; p_body: string };
        Returns: { id: string; job_id: string; sender_id: string; body: string; read_at: string | null; created_at: string }[];
      };
      mark_job_messages_read: {
        Args: { p_job_id: string };
        Returns: undefined;
      };
      get_unread_job_ids: {
        Args: Record<string, never>;
        Returns: string[];
      };
      get_job_contact: {
        Args: { p_job_id: string };
        Returns: { contact_id: string; full_name: string; phone_number: string; role: UserRole }[];
      };
    };
    Enums: {
      user_role: UserRole;
      job_status: JobStatus;
      payment_status: PaymentStatus;
      payment_method: PaymentMethod;
      payment_event_type: PaymentEventType;
      mandalay_township: MandalayTownship;
    };
  };
}

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type ProfileInsert = Database['public']['Tables']['profiles']['Insert'];
export type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

/** Embedded as `private:profile_private(phone_number)` in admin queries — RLS only returns it to the owner or an admin. */
export interface PrivateContact {
  phone_number: string;
}

export type WorkerProfile = Database['public']['Tables']['worker_profiles']['Row'];
export type WorkerProfileInsert = Database['public']['Tables']['worker_profiles']['Insert'];
export type WorkerProfileUpdate = Database['public']['Tables']['worker_profiles']['Update'];

export type Job = Database['public']['Tables']['jobs']['Row'];
export type JobInsert = Database['public']['Tables']['jobs']['Insert'];
export type JobUpdate = Database['public']['Tables']['jobs']['Update'];

export type PaymentEvent = Database['public']['Tables']['payment_events']['Row'];
export type JobPayout = Database['public']['Tables']['job_payouts']['Row'];
export type Rating = Database['public']['Tables']['ratings']['Row'];
export type SavedAddress = Database['public']['Tables']['saved_addresses']['Row'];
export type SavedAddressInsert = Database['public']['Tables']['saved_addresses']['Insert'];

export type TechnicianService = Database['public']['Tables']['technician_services']['Row'];
export type TechnicianServiceInsert = Database['public']['Tables']['technician_services']['Insert'];

export type WorkerVerification = Database['public']['Tables']['worker_verification']['Row'];
export type WorkerVerificationInsert = Database['public']['Tables']['worker_verification']['Insert'];

export type JobCancellationEvent = Database['public']['Tables']['job_cancellation_events']['Row'];
export type TechnicianServiceUpdate = Database['public']['Tables']['technician_services']['Update'];

/** Convenience shape for screens that need a job with its worker/customer profile joined in. */
export interface JobWithProfiles extends Job {
  customer?: Profile | null;
  worker?: (Profile & { worker_profile?: WorkerProfile | null }) | null;
}

/** Convenience shape for the admin payouts screen: a payout with its worker's name, payout method, and the job's category joined in. */
export interface JobPayoutWithDetails extends JobPayout {
  worker?: (Pick<Profile, 'full_name'> & { private?: PrivateContact | null; worker_profile?: { payout_info: Record<string, unknown> } | null }) | null;
  job?: Pick<Job, 'category' | 'materials_amount'> | null;
}

/** Convenience shape for the technician directory: a worker_profiles row with its profile (name/avatar/phone) joined in. */
export interface TechnicianDirectoryEntry extends WorkerProfile {
  profile: Profile;
}

// Decrypted shape returned by get_job_messages/send_job_message (see the
// job_messages table entry above for why this isn't the table's Row type).
export type JobMessage = Database['public']['Functions']['get_job_messages']['Returns'][number];
export type JobMessageUpdate = Database['public']['Tables']['job_messages']['Update'];

export type Feedback = Database['public']['Tables']['feedback']['Row'];
export type FeedbackInsert = Database['public']['Tables']['feedback']['Insert'];

/** Shape worker_profiles.payout_info is written/read as — the column itself is untyped jsonb. */
export type PayoutMethod = 'bank' | 'kbzpay' | 'wavepay';
export interface PayoutInfo {
  method: PayoutMethod;
  accountName: string;
  accountNumber: string;
  bankName?: string;
}
