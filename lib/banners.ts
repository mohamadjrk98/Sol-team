import { supabase, supabaseAdmin } from '@/lib/supabase';
import { unstable_noStore as noStore } from 'next/cache';
export type HomeBanner = {id:string;title:string;subtitle:string;image_url:string;button_text:string;button_url:string;sort_order:number;is_active:boolean;image_urls?:string[]};
export async function getHomeBanners():Promise<HomeBanner[]>{
 // Read published banner galleries on the server without stale cached results.
 noStore();
 const client=supabaseAdmin ?? supabase;
 if(!client)return [];
 const {data,error}=await client.from('home_banners')
  .select('id,title,subtitle,image_url,image_urls,button_text,button_url,sort_order,is_active')
  .eq('is_active',true)
  .neq('title','__SOL_HOME_HERO_IMAGE__')
  .order('sort_order',{ascending:true}).limit(8);
 if(error){console.error('SOL banner gallery read error:',error.message);return []}
 return (data||[]).map(b=>({
  ...b,
  image_urls:Array.isArray(b.image_urls)&&b.image_urls.length
   ?b.image_urls.filter((u:unknown):u is string=>typeof u==='string'&&u.length>0)
   :(b.image_url?[b.image_url]:[])
 })) as HomeBanner[];
}

// Dedicated homepage hero image, stored in the existing banner table.
export const DEFAULT_HOME_HERO_IMAGE = '/team-photo-2026.webp';
// Retire only the previous homepage photo, preserve any future admin selection.
export function resolveHomeHeroImage(url?: string | null): string {
 return !url || url === '/team-banner.jpg' || url === 'https://eidnhzdggvocspaggmmy.supabase.co/storage/v1/object/public/volunteer-photos/homepage-hero/1797873306439-eb5b7efb-6cb6-4176-9d8e-b0a88d233d27.webp' ? DEFAULT_HOME_HERO_IMAGE : url;
}
export async function getHomeHeroImage():Promise<string>{
 if(!supabase)return DEFAULT_HOME_HERO_IMAGE;
 const {data,error}=await supabase.from('home_banners').select('image_url').eq('title','__SOL_HOME_HERO_IMAGE__').eq('is_active',true).limit(1).maybeSingle();
 if(error)return DEFAULT_HOME_HERO_IMAGE;
 return resolveHomeHeroImage(data?.image_url);
}
