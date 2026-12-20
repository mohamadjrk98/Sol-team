export type HierarchyLevel = 'board' | 'coordinator' | 'volunteer';
export type VolunteerStatus = 'active' | 'left' | 'dismissed' | 'vacation' | 'paused';

export type Volunteer = {
  id?: string;
  slug: string;
  full_name: string;
  role: string;
  hierarchy_level: HierarchyLevel;
  department: string | null;
  team_name: string | null;
  team_names?: string[];
  position_rank: number;
  specialization: string | null;
  joined_year: number | null;
  joined_date?: string | null;
  location: string | null;
  age: number | null;
  avatar_url: string | null;
  bio: string | null;
  motivation: string | null;
  skills: string[];
  achievements: string[];
  works: string[];
  certificates: string[];
  social_links: Record<string, string>;
  volunteer_status?: VolunteerStatus;
  exit_reason?: string | null;
  is_featured: boolean;
  // Admin-only consent / visibility flags (never returned by the public views)
  is_published?: boolean;
  photo_public?: boolean;
  links_public?: boolean;
  show_age?: boolean;
  show_location?: boolean;
  card_enabled?: boolean;
  legacy_public?: boolean;
  consent_recorded_at?: string | null;
  consent_note?: string | null;
};

/** What the public site may receive: no exit_reason and no admin consent bookkeeping. */
export type PublicVolunteer = Omit<
  Volunteer,
  'exit_reason' | 'legacy_public' | 'is_published' | 'photo_public' | 'links_public' | 'show_age' | 'show_location' | 'consent_recorded_at' | 'consent_note'
>;

/** Minimal data for a membership card (card eligibility is separate from profile visibility). */
export type MemberCardData = Pick<
  Volunteer,
  'slug' | 'full_name' | 'role' | 'department' | 'team_name' | 'team_names' | 'specialization' | 'position_rank' | 'joined_year' | 'joined_date' | 'volunteer_status' | 'avatar_url'
> & { profile_published: boolean };

/** Minimal data the star-vote client needs. */
export type VoteCandidate = Pick<Volunteer, 'slug' | 'full_name' | 'role' | 'team_name' | 'team_names'>;

export type InitiativeStatus = 'completed' | 'in_progress' | 'planned';

export type Initiative = {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  status: InitiativeStatus;
  category: string;
  date: string;
  location: string;
  image_url: string;
  team: string;
  beneficiaries_count?: number;
  volunteer_hours?: number;
  progress_percent?: number;
  is_featured?: boolean;
};

export type ImpactMetric = {
  label: string;
  value: number;
  suffix?: string;
  description: string;
};

export type SiteSettings = {
  id: string;
  team_name: string;
  short_name: string;
  slogan: string;
  description: string;
  location: string;
  phone: string;
  instagram: string;
  founded_at: string;
  meeting_text: string;
  join_intro: string;
};
