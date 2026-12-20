import { normalizeVolunteerSlug } from './volunteer-slug';
import { normalizeTeamName, normalizeTeamNames, normalizeTeamRole } from './teams';
import { createClient } from '@supabase/supabase-js';
import { defaultSiteSettings, impactMetrics, initiatives, sampleVolunteers } from './sample-data';
import { ImpactMetric, Initiative, MemberCardData, PublicVolunteer, SiteSettings, Volunteer } from './types';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const hasSupabase = Boolean(url && anonKey);

export const supabase = hasSupabase ? createClient(url!, anonKey!) : null;
export const supabaseAdmin = url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false } }) : null;

// Public reads go ONLY through the allow-listed views (see supabase/migrations/001_volunteer_privacy.sql).
// Never select('*') from the base `volunteers` table in anything that can reach the browser.
const PUBLIC_VOLUNTEER_COLUMNS =
  'id,slug,full_name,role,hierarchy_level,department,team_name,team_names,position_rank,specialization,joined_year,joined_date,location,age,avatar_url,bio,motivation,skills,achievements,works,certificates,social_links,volunteer_status,is_featured,card_enabled';
const MEMBER_CARD_COLUMNS =
  'slug,full_name,role,department,team_name,team_names,specialization,position_rank,joined_year,joined_date,volunteer_status,avatar_url,profile_published';

function currentTeamFields(v: {team_name?: string | null; team_names?: string[]; role?: string}) {
  const team_names = normalizeTeamNames([...(v.team_names || []), ...(v.team_name ? [v.team_name] : [])]);
  return { team_names, team_name: (v.team_name && normalizeTeamName(v.team_name)) || team_names[0] || null, role: normalizeTeamRole(v.role || 'متطوع') };
}

function normalizeVolunteer(v: any): PublicVolunteer {
  const { exit_reason: _drop, ...rest } = v; // defence in depth: never forward it even if a column slips in
  return {
    ...rest,
    ...currentTeamFields(v),
    skills: v.skills ?? [],
    achievements: v.achievements ?? [],
    works: v.works ?? [],
    certificates: v.certificates ?? [],
    social_links: v.social_links ?? {},
    volunteer_status: v.volunteer_status ?? 'active',
    card_enabled: Boolean(v.card_enabled)
  };
}

// Sample (dev-only) members: strip internal fields and allow the card so the UI can be previewed.
function sampleToPublic(v: Volunteer): PublicVolunteer {
  return normalizeVolunteer({ ...v, card_enabled: true });
}

export async function getVolunteers(): Promise<PublicVolunteer[]> {
  if (!supabase) return sampleVolunteers.map(sampleToPublic);
  const { data, error } = await supabase.from('public_volunteers').select(PUBLIC_VOLUNTEER_COLUMNS).order('position_rank', { ascending: true });
  if (error || !data) return [];
  return data.map(normalizeVolunteer);
}

export async function getFeaturedVolunteers(): Promise<PublicVolunteer[]> {
  const all = await getVolunteers();
  return all.filter((v) => v.is_featured).slice(0, 6);
}

export async function getVolunteerBySlug(slug: string): Promise<PublicVolunteer | null> {
  slug = normalizeVolunteerSlug(slug);
  if (!supabase) return sampleVolunteers.filter((v) => v.slug === slug).map(sampleToPublic)[0] ?? null;
  const { data, error } = await supabase.from('public_volunteers').select(PUBLIC_VOLUNTEER_COLUMNS).eq('slug', slug).maybeSingle();
  if (error) return null;
  return data ? normalizeVolunteer(data) : null;
}

/** Membership card data. Independent from profile visibility (card_enabled, not is_published). */
export async function getMemberCardBySlug(slug: string): Promise<MemberCardData | null> {
  slug = normalizeVolunteerSlug(slug);
  if (!supabase) {
    const v = sampleVolunteers.find((x) => x.slug === slug);
    return v ? { ...v, ...currentTeamFields(v), avatar_url: v.avatar_url ?? null, profile_published: true } : null;
  }
  const { data } = await supabase.from('public_member_cards').select(MEMBER_CARD_COLUMNS).eq('slug', slug).maybeSingle();
  return data ? { ...(data as MemberCardData), ...currentTeamFields(data) } : null;
}

export async function getMemberCardSlugs(): Promise<string[]> {
  if (!supabase) return sampleVolunteers.map((v) => v.slug);
  const { data } = await supabase.from('public_member_cards').select('slug');
  return (data || []).map((r: { slug: string }) => r.slug);
}

function normalizeInitiative(i: any): Initiative {
  return {
    slug: i.slug,
    title: i.title,
    excerpt: i.excerpt,
    content: i.content,
    status: i.status,
    category: i.category,
    date: i.date,
    location: i.location,
    image_url: i.image_url || '/team-banner.jpg',
    team: i.team ? normalizeTeamName(i.team) : i.team,
    beneficiaries_count: Number(i.beneficiaries_count ?? 0),
    volunteer_hours: Number(i.volunteer_hours ?? 0),
    progress_percent: Number(i.progress_percent ?? 0),
    is_featured: Boolean(i.is_featured)
  };
}

export async function getInitiatives(): Promise<Initiative[]> {
  if (!supabase) return initiatives;
  const { data, error } = await supabase.from('initiatives').select('*').order('date', { ascending: false });
  if (error || !data) return initiatives;
  return data.map(normalizeInitiative);
}

export async function getInitiativeBySlug(slug: string): Promise<Initiative | null> {
  if (!supabase) return initiatives.find((i) => i.slug === slug) ?? null;
  const { data, error } = await supabase.from('initiatives').select('*').eq('slug', slug).single();
  if (error || !data) return initiatives.find((i) => i.slug === slug) ?? null;
  return normalizeInitiative(data);
}

export async function getImpactMetrics(): Promise<ImpactMetric[]> {
  if (!supabase) return impactMetrics;
  const { data, error } = await supabase.from('impact_metrics').select('*').order('value', { ascending: false });
  if (error || !data) return impactMetrics;
  return data.map((m) => ({
    label: m.label,
    value: Number(m.value ?? 0),
    suffix: m.suffix ?? '',
    description: m.description ?? ''
  }));
}


export async function getSiteSettings(): Promise<SiteSettings> {
  if (!supabase) return defaultSiteSettings;
  const { data, error } = await supabase.from('site_settings').select('*').eq('id', 'main').maybeSingle();
  if (error || !data) return defaultSiteSettings;
  return { ...defaultSiteSettings, ...data } as SiteSettings;
}
