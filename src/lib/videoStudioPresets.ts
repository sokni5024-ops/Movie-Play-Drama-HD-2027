export interface SubtitleSegment {
  id: string;
  startSec: number;
  endSec: number;
  original: string;
  khmer: string;
  dubbed?: boolean;
}

export interface PlatformPreset {
  id: string;
  name: string;
  badge: string;
  description: string;
  ratio: '16:9' | '9:16' | '4:5' | '1:1';
  width: number;
  height: number;
  padding: 'blur' | 'crop' | 'letterbox';
}

export interface WatermarkLayoutPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  type: 'text' | 'logo';
  text?: string;
  x: number; // 0-100 %
  y: number; // 0-100 %
  fontSize: number;
  color: string;
  bgColor?: string;
  opacity: number;
}

export interface SponsorPlacementPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  x: number;
  y: number;
  widthPct: number;
  heightPct: number;
  badge: string;
}

export interface ColorFilterPreset {
  id: string;
  name: string;
  category: string;
  cssFilter: string;
}

export interface FramePreset {
  id: string;
  name: string;
  styleType: 'Solid' | 'Double' | 'Gradient' | 'Cinematic' | 'Neon' | 'Dashed';
  description: string;
  color: string;
  secondaryColor?: string;
  thicknessPct: number; // fraction of short edge
}

export const PLATFORM_PRESETS: PlatformPreset[] = [
  {
    id: 'youtube_16_9',
    name: 'YouTube (16:9 Landscape)',
    badge: '16:9 · 1080p',
    description: 'Standard 16:9 widescreen format optimized for desktop & TV playback.',
    ratio: '16:9',
    width: 1920,
    height: 1080,
    padding: 'blur',
  },
  {
    id: 'tiktok_9_16',
    name: 'TikTok (9:16 Vertical)',
    badge: '9:16 · Full HD',
    description: 'Full vertical immersion with smart blurred background padding.',
    ratio: '9:16',
    width: 1080,
    height: 1920,
    padding: 'blur',
  },
  {
    id: 'instagram_reels',
    name: 'Instagram Reels / Feed',
    badge: 'Reels 9:16 · Feed 4:5',
    description: 'Optimized for Reels (9:16) or high-engagement Carousel/Feed (4:5 or 1:1).',
    ratio: '4:5',
    width: 1080,
    height: 1350,
    padding: 'blur',
  },
  {
    id: 'facebook_video',
    name: 'Facebook Video & Reels',
    badge: '16:9 / 4:5 / 1:1',
    description: 'Compatible with Facebook Watch, Feed, and mobile Reels stream.',
    ratio: '16:9',
    width: 1920,
    height: 1080,
    padding: 'blur',
  },
  {
    id: 'x_twitter',
    name: 'X (Twitter)',
    badge: '16:9 / 1:1',
    description: 'Fast streaming bitrate optimized for Twitter/X video cards.',
    ratio: '1:1',
    width: 1080,
    height: 1080,
    padding: 'crop',
  },
  {
    id: 'custom_manual',
    name: 'Custom Manual Tuning',
    badge: 'Manual',
    description: 'Full manual freedom over aspect ratio, framing, and color adjustments.',
    ratio: '16:9',
    width: 1920,
    height: 1080,
    padding: 'blur',
  },
];

export const WATERMARK_PRESETS: WatermarkLayoutPreset[] = [
  { id: 'wm_1', name: 'Top-Right Logo Badge', category: 'Watermark', description: 'Classic watermark icon placed neatly in top right corner.', type: 'logo', x: 88, y: 10, fontSize: 28, color: '#ffffff', opacity: 0.9 },
  { id: 'wm_2', name: 'Top-Left Logo Badge', category: 'Watermark', description: 'Header corner branding badge.', type: 'logo', x: 12, y: 10, fontSize: 28, color: '#ffffff', opacity: 0.9 },
  { id: 'wm_3', name: 'Bottom-Right Watermark', category: 'Watermark', description: 'Subtle bottom corner channel mark.', type: 'logo', x: 88, y: 88, fontSize: 26, color: '#ffffff', opacity: 0.78 },
  { id: 'wm_4', name: 'Bottom-Left Watermark', category: 'Watermark', description: 'Clean corner signature logo.', type: 'logo', x: 12, y: 88, fontSize: 26, color: '#ffffff', opacity: 0.78 },
  { id: 'wm_5', name: 'Center Faint Copyright', category: 'Watermark', description: 'Anti-reupload faint center channel tag.', type: 'text', text: '@movieplaydramahd', x: 50, y: 50, fontSize: 42, color: '#ffffff', opacity: 0.25 },
  { id: 'wm_6', name: 'Top Header Drama Title', category: 'Banner', description: 'Bold Khmer drama title bar at the top.', type: 'text', text: 'រឿងភាគល្បី · FULL HD', x: 50, y: 8, fontSize: 38, color: '#FDE047', bgColor: 'rgba(0,0,0,0.68)', opacity: 1 },
  { id: 'wm_7', name: 'Episode Pill Top-Left', category: 'Banner', description: 'Clear episode tag for short dramas.', type: 'text', text: 'EP 01', x: 14, y: 9, fontSize: 32, color: '#FFFFFF', bgColor: 'rgba(124,58,237,0.9)', opacity: 1 },
  { id: 'wm_8', name: 'Bottom Follow Bar', category: 'CTA', description: 'Call-to-action bar encouraging followers.', type: 'text', text: 'ចុច Follow ដើម្បីមើលភាគបន្ត!', x: 50, y: 91, fontSize: 30, color: '#FFFFFF', bgColor: 'rgba(225,29,72,0.85)', opacity: 1 },
  { id: 'wm_9', name: 'Top-Center Gold Title', category: 'Banner', description: 'Luxury gold movie title overlay.', type: 'text', text: 'Movie Play Drama HD', x: 50, y: 10, fontSize: 40, color: '#F59E0B', opacity: 0.96 },
  { id: 'wm_10', name: 'Subtle Handle Bottom-Right', category: 'Watermark', description: 'Small white @handle stamp.', type: 'text', text: '@movieplaydramahd', x: 82, y: 92, fontSize: 22, color: '#E2E8F0', opacity: 0.72 },
  { id: 'wm_11', name: 'Subtle Handle Top-Left', category: 'Watermark', description: 'Small corner handle tag.', type: 'text', text: '@movieplaydramahd', x: 18, y: 7, fontSize: 22, color: '#E2E8F0', opacity: 0.72 },
  { id: 'wm_12', name: 'Khmer Dub Badge', category: 'Badge', description: 'Highlights Khmer dubbed release.', type: 'text', text: 'និយាយខ្មែរ · 1080p', x: 82, y: 10, fontSize: 26, color: '#10B981', bgColor: 'rgba(15,23,42,0.82)', opacity: 1 },
  { id: 'wm_13', name: 'VIP Exclusive Ribbon', category: 'Badge', description: 'Amber VIP label for premium clips.', type: 'text', text: 'VIP EXCLUSIVE', x: 16, y: 10, fontSize: 24, color: '#0F172A', bgColor: 'rgba(245,158,11,0.95)', opacity: 1 },
  { id: 'wm_14', name: 'Bottom Warning Note', category: 'Notice', description: 'Clean copyright notice strip.', type: 'text', text: 'ហាមយកទៅផុសបន្តដោយគ្មានការអនុញ្ញាត', x: 50, y: 94, fontSize: 22, color: '#CBD5E1', bgColor: 'rgba(0,0,0,0.65)', opacity: 0.9 },
  { id: 'wm_15', name: 'Reels Safe-Zone Title', category: 'Banner', description: 'Positioned safely above mobile buttons.', type: 'text', text: 'ឈុតពិសេសថ្ងៃនេះ 🔥', x: 50, y: 18, fontSize: 38, color: '#FFFFFF', bgColor: 'rgba(0,0,0,0.58)', opacity: 1 },
  { id: 'wm_16', name: 'Part 1 Label', category: 'Badge', description: 'Part indicator for multi-part clips.', type: 'text', text: 'ភាគទី ១', x: 50, y: 12, fontSize: 34, color: '#38BDF8', bgColor: 'rgba(15,23,42,0.82)', opacity: 1 },
  { id: 'wm_17', name: '4K HDR Stamp', category: 'Badge', description: 'Quality indicator corner pill.', type: 'text', text: '4K HDR', x: 88, y: 8, fontSize: 22, color: '#FDE047', bgColor: 'rgba(0,0,0,0.75)', opacity: 0.95 },
  { id: 'wm_18', name: 'Telegram Join Tag', category: 'CTA', description: 'Drives viewers to your channel.', type: 'text', text: 'Telegram: @movieplaydramahd', x: 50, y: 86, fontSize: 26, color: '#FFFFFF', bgColor: 'rgba(0,136,204,0.88)', opacity: 1 },
  { id: 'wm_19', name: 'Center Logo Stamp', category: 'Watermark', description: 'Translucent centered brand logo.', type: 'logo', x: 50, y: 50, fontSize: 48, color: '#ffffff', opacity: 0.32 },
  { id: 'wm_20', name: 'Top-Right Mini Stamp', category: 'Watermark', description: 'Compact unobtrusive badge.', type: 'text', text: 'NTB', x: 92, y: 7, fontSize: 20, color: '#FFFFFF', bgColor: 'rgba(139,92,246,0.85)', opacity: 0.9 },
];

// Generate 100+ sponsor placement presets cleanly
const SPONSOR_ANCHORS: Array<{ name: string; cat: string; x: number; y: number }> = [
  { name: 'Top-Right Badge', cat: 'Top Corners', x: 88, y: 12 },
  { name: 'Top-Left Badge', cat: 'Top Corners', x: 12, y: 12 },
  { name: 'Top-Center Bar', cat: 'Banners', x: 50, y: 9 },
  { name: 'Bottom-Right Badge', cat: 'Bottom Corners', x: 88, y: 86 },
  { name: 'Bottom-Left Badge', cat: 'Bottom Corners', x: 12, y: 86 },
  { name: 'Bottom-Center Banner', cat: 'Banners', x: 50, y: 90 },
  { name: 'Mid-Right Card', cat: 'Side Edges', x: 88, y: 50 },
  { name: 'Mid-Left Card', cat: 'Side Edges', x: 12, y: 50 },
  { name: 'Upper-Center Tag', cat: 'Floating PiP', x: 50, y: 20 },
  { name: 'Lower-Third Left', cat: 'Lower Thirds', x: 24, y: 80 },
  { name: 'Lower-Third Right', cat: 'Lower Thirds', x: 76, y: 80 },
  { name: 'Safe Reels Top', cat: 'Social Safe', x: 50, y: 16 },
  { name: 'Safe Reels Bottom', cat: 'Social Safe', x: 50, y: 76 },
  { name: 'Corner Inset TR', cat: 'Floating PiP', x: 80, y: 18 },
  { name: 'Corner Inset TL', cat: 'Floating PiP', x: 20, y: 18 },
  { name: 'Corner Inset BR', cat: 'Floating PiP', x: 80, y: 78 },
  { name: 'Corner Inset BL', cat: 'Floating PiP', x: 20, y: 78 },
  { name: 'Full Top Ribbon', cat: 'Banners', x: 50, y: 5 },
];

const SPONSOR_SIZES: Array<{ label: string; w: number; h: number; desc: string }> = [
  { label: 'Micro', w: 10, h: 8, desc: 'Minimal unobtrusive mark.' },
  { label: 'Small', w: 15, h: 12, desc: 'Compact corner sponsor logo.' },
  { label: 'Standard', w: 22, h: 16, desc: 'Standard visibility corner sponsor badge.' },
  { label: 'Prominent', w: 28, h: 20, desc: 'Large high-impact sponsor logo card.' },
  { label: 'Wide', w: 38, h: 12, desc: 'Horizontal sponsor strip card.' },
  { label: 'Banner', w: 62, h: 14, desc: 'Full campaign promo banner.' },
];

export const SPONSOR_PRESETS: SponsorPlacementPreset[] = SPONSOR_ANCHORS.flatMap((anchor, aIdx) =>
  SPONSOR_SIZES.map((sz, sIdx) => ({
    id: `sp_${aIdx}_${sIdx}`,
    name: `${anchor.name} (${sz.label})`,
    category: anchor.cat,
    description: sz.desc,
    x: anchor.x,
    y: anchor.y,
    widthPct: sz.w,
    heightPct: sz.h,
    badge: `${sz.w}×${sz.h}%`,
  }))
);

// Generate 500+ real CSS/Canvas color grading filter presets
const FILTER_FAMILIES: Array<{
  category: string;
  names: string[];
  base: string;
}> = [
  {
    category: 'Cinematic',
    names: ['Hollywood Teal & Orange', 'Blade Runner Neon', 'IMAX Blockbuster', 'A24 Moody Matte', 'Dune Golden Desert', 'Noir Silver Screen', 'Anamorphic Dusk', 'Royal Palace Gold', 'Dragon Drama Vivid', 'Emerald Dynasty'],
    base: 'contrast(1.12) saturate(1.18)',
  },
  {
    category: 'Film',
    names: ['Kodak Portra 400', 'Fuji Velvia 50', 'CineStill 800T', 'Kodachrome 64', 'Ilford HP5', 'Super 8 Warm', 'Agfa Vista 200', 'Polaroid Classic', 'Lomo Cross Process', 'Ektachrome Crisp'],
    base: 'contrast(1.06) sepia(0.14) saturate(1.08)',
  },
  {
    category: 'Vintage',
    names: ['90s Hong Kong Cinema', 'Retro VHS Tape', 'Sepia Archive', 'Old Bangkok Haze', 'Faded Postcard', 'Amber Cassette', 'Warm Attic', 'Analog Fade', 'Antique Brass', 'Dusty Gold'],
    base: 'sepia(0.28) contrast(0.95) brightness(1.02)',
  },
  {
    category: 'Portrait',
    names: ['Soft Skin Glow', 'Beauty Peach', 'Studio Key Light', 'Clean Porcelain', 'Warm Editorial', 'Golden Hour Face', 'Velvet Rose', 'Natural Daylight', 'Pearl Clarity', 'Dreamy Pastel'],
    base: 'brightness(1.06) saturate(1.05) contrast(1.03)',
  },
  {
    category: 'Moody',
    names: ['Midnight Rain', 'Deep Forest Shadow', 'Stormy Harbor', 'Dark Academia', 'Cold Espresso', 'Phantom Slate', 'Obsidian Drama', 'Foggy Morning', 'Crimson Dusk', 'Shadow Steel'],
    base: 'brightness(0.9) contrast(1.22) saturate(0.82)',
  },
  {
    category: 'Neon',
    names: ['Cyberpunk Violet', 'Tokyo Electric', 'Synthwave Sunset', 'Laser Magenta', 'Acid Emerald', 'Cobalt Pulse', 'Vaporwave Sky', 'Ultraviolet Night', 'Plasma Cyan', 'Arcade Glow'],
    base: 'saturate(1.45) contrast(1.16)',
  },
  {
    category: 'B&W',
    names: ['Classic Monochrome', 'High-Contrast Noir', 'Soft Charcoal', 'Silver Gelatin', 'Newsprint Gray', 'Tri-X Grain', 'Moonlight Mono', 'Crisp Graphite', 'Muted Pewter', 'Deep Ink'],
    base: 'grayscale(1) contrast(1.18)',
  },
  {
    category: 'Warm',
    names: ['Sunset Amber', 'Honey Glow', 'Terracotta Dream', 'Summer Lantern', 'Spiced Chai', 'Copper Horizon', 'Candlelight', 'Desert Rose', 'Golden Lotus', 'Warm Silk'],
    base: 'sepia(0.22) saturate(1.22) brightness(1.03)',
  },
  {
    category: 'Cool',
    names: ['Arctic Ice', 'Glacier Mist', 'Nordic Blue', 'Midnight Teal', 'Rainy Glass', 'Oceanic Deep', 'Winter Sky', 'Frostbite', 'Moonlit Jade', 'Steel Horizon'],
    base: 'hue-rotate(190deg) saturate(0.88) contrast(1.08)',
  },
  {
    category: 'HDR',
    names: ['Ultra Crisp HD', 'Vivid Punch', 'Dynamic Drama', 'Sharp Detail', 'Broadcast Pro', 'Netflix Pop', 'Crystal Clear', 'Studio Master', 'Rich Shadows', 'Brilliant Color'],
    base: 'contrast(1.2) saturate(1.28) brightness(1.03)',
  },
];

const FILTER_TIERS = ['Soft', 'Balanced', 'Rich', 'Bold', 'Master', 'Pro'];

export const COLOR_FILTERS: ColorFilterPreset[] = FILTER_FAMILIES.flatMap((fam, fIdx) =>
  fam.names.flatMap((name, nIdx) =>
    FILTER_TIERS.map((tier, tIdx) => {
      const hue = ((nIdx * 7 + tIdx * 5) % 28) - 14;
      const bri = (0.94 + tIdx * 0.025 + (nIdx % 3) * 0.01).toFixed(2);
      const con = (1.0 + tIdx * 0.05 + (nIdx % 2) * 0.04).toFixed(2);
      const sat = fam.category === 'B&W' ? '0' : (0.9 + tIdx * 0.1 + (nIdx % 3) * 0.06).toFixed(2);
      const extraHue = fam.category === 'Cool' ? `hue-rotate(${12 + tIdx * 4}deg)` : fam.category === 'Neon' ? `hue-rotate(${hue * 2}deg)` : hue ? `hue-rotate(${hue}deg)` : '';
      return {
        id: `flt_${fIdx}_${nIdx}_${tIdx}`,
        name: tIdx === 1 ? name : `${name} · ${tier}`,
        category: fam.category,
        cssFilter: `${fam.base} brightness(${bri}) contrast(${con}) saturate(${sat}) ${extraHue}`.trim(),
      };
    })
  )
);

export const FRAME_PRESETS: FramePreset[] = [
  { id: 'fr_1', name: 'Imperial Gold Slim', styleType: 'Solid', description: 'Clean gold stroke along the video canvas.', color: '#D4AF37', thicknessPct: 0.012 },
  { id: 'fr_2', name: 'Studio Amber Bold', styleType: 'Solid', description: 'Heavy solid frame for prominent framing.', color: '#F59E0B', thicknessPct: 0.026 },
  { id: 'fr_3', name: 'Minimal White', styleType: 'Solid', description: 'Crisp gallery white edge.', color: '#FFFFFF', thicknessPct: 0.014 },
  { id: 'fr_4', name: 'Cinema Crimson', styleType: 'Solid', description: 'Punchy red border for action footage.', color: '#EF4444', thicknessPct: 0.02 },
  { id: 'fr_5', name: 'Royal Violet Edge', styleType: 'Solid', description: 'Modern purple studio border.', color: '#8B5CF6', thicknessPct: 0.018 },
  { id: 'fr_6', name: 'Emerald Dynasty', styleType: 'Solid', description: 'Rich jade green frame.', color: '#10B981', thicknessPct: 0.016 },
  { id: 'fr_7', name: 'Telegram Azure', styleType: 'Solid', description: 'Channel brand blue stroke.', color: '#2AABEE', thicknessPct: 0.016 },
  { id: 'fr_8', name: 'Midnight Obsidian', styleType: 'Solid', description: 'Deep dark mat border.', color: '#0F172A', thicknessPct: 0.03 },
  { id: 'fr_9', name: 'Double Gold Palace', styleType: 'Double', description: 'Classic double-line golden frame.', color: '#FBBF24', secondaryColor: '#78350F', thicknessPct: 0.022 },
  { id: 'fr_10', name: 'Double White Gallery', styleType: 'Double', description: 'Refined museum double stroke.', color: '#F8FAFC', secondaryColor: '#475569', thicknessPct: 0.02 },
  { id: 'fr_11', name: 'Double Crimson', styleType: 'Double', description: 'Bold double red outline.', color: '#F43F5E', secondaryColor: '#881337', thicknessPct: 0.02 },
  { id: 'fr_12', name: 'Double Cyan Pulse', styleType: 'Double', description: 'Tech dual-line cyan frame.', color: '#22D3EE', secondaryColor: '#164E63', thicknessPct: 0.018 },
  { id: 'fr_13', name: 'Sunset Gradient', styleType: 'Gradient', description: 'Warm orange-to-pink edge gradient.', color: '#F97316', secondaryColor: '#EC4899', thicknessPct: 0.022 },
  { id: 'fr_14', name: 'Aurora Gradient', styleType: 'Gradient', description: 'Violet-to-cyan creator glow.', color: '#8B5CF6', secondaryColor: '#06B6D4', thicknessPct: 0.022 },
  { id: 'fr_15', name: 'Gold & Crimson', styleType: 'Gradient', description: 'Historic drama gradient border.', color: '#F59E0B', secondaryColor: '#DC2626', thicknessPct: 0.024 },
  { id: 'fr_16', name: 'Emerald Sky', styleType: 'Gradient', description: 'Fresh teal-to-blue gradient.', color: '#10B981', secondaryColor: '#3B82F6', thicknessPct: 0.02 },
  { id: 'fr_17', name: 'Silver Platinum', styleType: 'Gradient', description: 'Metallic sleek cinema edge.', color: '#E2E8F0', secondaryColor: '#64748B', thicknessPct: 0.018 },
  { id: 'fr_18', name: 'Neon Magenta Glow', styleType: 'Neon', description: 'Glowing pink cyberpunk edge.', color: '#F472B6', secondaryColor: '#A855F7', thicknessPct: 0.014 },
  { id: 'fr_19', name: 'Neon Cyan Glow', styleType: 'Neon', description: 'Electric cyan glowing tube.', color: '#22D3EE', secondaryColor: '#3B82F6', thicknessPct: 0.014 },
  { id: 'fr_20', name: 'Neon Lime Glow', styleType: 'Neon', description: 'Vibrant green highlight.', color: '#4ADE80', secondaryColor: '#10B981', thicknessPct: 0.014 },
  { id: 'fr_21', name: 'Neon Amber Glow', styleType: 'Neon', description: 'Warm glowing spotlight frame.', color: '#FBBF24', secondaryColor: '#EA580C', thicknessPct: 0.014 },
  { id: 'fr_22', name: 'Cinema 2.39:1 Bars', styleType: 'Cinematic', description: 'Classic widescreen black bars.', color: '#000000', thicknessPct: 0.09 },
  { id: 'fr_23', name: 'Thin Cinema Bars', styleType: 'Cinematic', description: 'Subtle top & bottom film matte.', color: '#000000', thicknessPct: 0.05 },
  { id: 'fr_24', name: 'White Film Matte', styleType: 'Cinematic', description: 'Editorial white letterbox bars.', color: '#FFFFFF', thicknessPct: 0.06 },
  { id: 'fr_25', name: 'Gold Film Matte', styleType: 'Cinematic', description: 'Luxury gold-lined cinema bars.', color: '#0B111A', secondaryColor: '#D4AF37', thicknessPct: 0.065 },
  { id: 'fr_26', name: 'Dashed Gold Stitch', styleType: 'Dashed', description: 'Stitched golden corner frame.', color: '#F59E0B', thicknessPct: 0.016 },
  { id: 'fr_27', name: 'Dashed White Sketch', styleType: 'Dashed', description: 'Playful dashed white outline.', color: '#FFFFFF', thicknessPct: 0.014 },
  { id: 'fr_28', name: 'Dashed Violet', styleType: 'Dashed', description: 'Creator style dashed purple.', color: '#A78BFA', thicknessPct: 0.016 },
  { id: 'fr_29', name: 'Rose Quartz Slim', styleType: 'Solid', description: 'Elegant soft pink drama frame.', color: '#FB7185', thicknessPct: 0.012 },
  { id: 'fr_30', name: 'Copper Bronze', styleType: 'Solid', description: 'Classic vintage bronze trim.', color: '#B45309', thicknessPct: 0.018 },
  { id: 'fr_31', name: 'Deep Indigo Bold', styleType: 'Solid', description: 'Strong navy-indigo matte.', color: '#4338CA', thicknessPct: 0.024 },
  { id: 'fr_32', name: 'Champagne Double', styleType: 'Double', description: 'Refined warm cream double edge.', color: '#FEF3C7', secondaryColor: '#B45309', thicknessPct: 0.02 },
];

export const DEFAULT_DEMO_SEGMENTS: SubtitleSegment[] = [
  { id: 'seg_1', startSec: 0.6, endSec: 2.5, original: '我叫江夜，末世三年，', khmer: 'ខ្ញុំឈ្មោះចាំងយេ អស់រយៈពេលបីឆ្នាំនៃថ្ងៃចុងក្រោយ', dubbed: true },
  { id: 'seg_2', startSec: 2.79, endSec: 4.59, original: '我被兄弟斩断手臂，', khmer: 'ខ្ញុំត្រូវបានមិត្តសម្លាញ់កាត់ដៃចោល', dubbed: true },
  { id: 'seg_3', startSec: 4.79, endSec: 7.0, original: '被爱人推下海喂鲨鱼。', khmer: 'ត្រូវមនុស្សជាទីស្រលាញ់រុញទម្លាក់សមុទ្រឱ្យត្រីឆ្លាមស៊ី', dubbed: true },
  { id: 'seg_4', startSec: 7.2, endSec: 8.59, original: '临死那一刻，', khmer: 'ដល់ពេលរៀបនឹងស្លាប់ទៅហើយ', dubbed: true },
  { id: 'seg_5', startSec: 8.8, endSec: 10.59, original: '我觉醒了幽灵船。', khmer: 'ខ្ញុំក៏បានភ្ញាក់ដឹងខ្លួនជាមួយនាវាខ្មោច', dubbed: true },
];

export function pad2(n: number): string {
  return String(Math.floor(Math.max(0, n))).padStart(2, '0');
}

export function pad3(n: number): string {
  return String(Math.floor(Math.max(0, n))).padStart(3, '0');
}

export function formatShortClock(sec: number): string {
  const safe = Math.max(0, sec || 0);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe - Math.floor(safe)) * 100);
  return `${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

export function formatHmsClock(sec: number): string {
  const safe = Math.max(0, sec || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

export function formatSrtTime(sec: number): string {
  const safe = Math.max(0, sec || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.min(999, Math.round((safe - Math.floor(safe)) * 1000));
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(ms)}`;
}

export function formatVttTime(sec: number): string {
  return formatSrtTime(sec).replace(',', '.');
}

export function parseTimestampToSec(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':').map(Number);
  if (parts.some((p) => Number.isNaN(p))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

export function parseSrtOrText(raw: string): SubtitleSegment[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/^WEBVTT.*\n+/i, '').trim();
  if (!normalized) return [];
  const blocks = normalized.split(/\n{2,}/);
  const out: SubtitleSegment[] = [];
  let cursor = 0;

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    const tIdx = lines.findIndex((l) => l.includes('-->'));
    if (tIdx >= 0) {
      const [sRaw, eRaw] = lines[tIdx].split('-->').map((s) => s.trim().split(/\s+/)[0]);
      const startSec = parseTimestampToSec(sRaw || '0');
      const endSec = Math.max(startSec + 0.4, parseTimestampToSec(eRaw || String(startSec + 3)));
      const text = lines.slice(tIdx + 1).join('\n').trim();
      if (text) {
        const hasKhmer = /[\u1780-\u17FF]/.test(text);
        out.push({
          id: `seg_${Date.now()}_${i}`,
          startSec,
          endSec,
          original: hasKhmer ? '' : text,
          khmer: hasKhmer ? text : '',
          dubbed: hasKhmer,
        });
        cursor = endSec + 0.2;
      }
    } else {
      const text = lines.join(' ').trim();
      if (text) {
        const hasKhmer = /[\u1780-\u17FF]/.test(text);
        out.push({
          id: `seg_${Date.now()}_${i}`,
          startSec: Number(cursor.toFixed(2)),
          endSec: Number((cursor + 3.2).toFixed(2)),
          original: hasKhmer ? '' : text,
          khmer: hasKhmer ? text : '',
          dubbed: hasKhmer,
        });
        cursor += 3.5;
      }
    }
  }
  return out;
}

export function naturalSortByName<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  );
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function triggerTextDownload(content: string, filename: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  triggerBlobDownload(blob, filename);
}
