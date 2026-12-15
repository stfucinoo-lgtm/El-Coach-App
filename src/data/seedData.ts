import type {
  Achievement,
  ChatMessage,
  ClubGoal,
  InstantSnap,
  LexiconWord,
  LoreDistrict,
  LoreEventMarker,
  Member,
  PresenceCode,
  PrivatePost,
  SavedMemory,
  SplitExpense,
  ThreatLevel,
  TradeUpdate,
  UnResolution,
  WalletTransaction,
  WeeklyChallenge,
} from '../types/club';

export const ACTIVE_MONTH_KEY = '2026-12';

export const PRESENCE_META: Record<
  PresenceCode,
  { label: string; colorClass: string; badgeBg: string; dotColor: string }
> = {
  available: {
    label: 'متوفر',
    colorClass: 'text-emerald-700 dark:text-emerald-400',
    badgeBg: 'bg-emerald-500/12 border-emerald-500/35',
    dotColor: '#10B981',
  },
  busy: {
    label: 'مشغول',
    colorClass: 'text-rose-700 dark:text-rose-400',
    badgeBg: 'bg-rose-500/12 border-rose-500/35',
    dotColor: '#F43F5E',
  },
  mission: {
    label: 'في مهمة',
    colorClass: 'text-amber-700 dark:text-amber-400',
    badgeBg: 'bg-amber-500/12 border-amber-500/35',
    dotColor: '#D97706',
  },
  trading: {
    label: 'في تداول',
    colorClass: 'text-sky-700 dark:text-sky-400',
    badgeBg: 'bg-sky-500/12 border-sky-500/35',
    dotColor: '#0284C7',
  },
  enroute: {
    label: 'في الطريق',
    colorClass: 'text-indigo-700 dark:text-indigo-300',
    badgeBg: 'bg-indigo-500/12 border-indigo-500/35',
    dotColor: '#6366F1',
  },
};

export const THREAT_META: Record<
  ThreatLevel,
  { label: string; textClass: string; badgeClass: string; strokeColor: string; fillTint: string }
> = {
  low: {
    label: 'منخفض',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    badgeClass: 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
    strokeColor: '#10B981',
    fillTint: 'rgba(16, 185, 129, 0.14)',
  },
  medium: {
    label: 'متوسط',
    textClass: 'text-amber-700 dark:text-amber-400',
    badgeClass: 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300',
    strokeColor: '#F59E0B',
    fillTint: 'rgba(245, 158, 11, 0.14)',
  },
  high: {
    label: 'مرتفع',
    textClass: 'text-orange-700 dark:text-orange-400',
    badgeClass: 'bg-orange-500/12 border-orange-500/35 text-orange-700 dark:text-orange-300',
    strokeColor: '#F97316',
    fillTint: 'rgba(249, 115, 22, 0.16)',
  },
  critical: {
    label: 'خطير جداً',
    textClass: 'text-rose-700 dark:text-rose-400',
    badgeClass: 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300',
    strokeColor: '#EF4444',
    fillTint: 'rgba(239, 68, 68, 0.18)',
  },
};

export const INITIAL_MEMBERS: Member[] = [
  {
    id: 'rashid',
    name: 'ياسين',
    loreTitle: 'الشبح الميداني',
    deviceLabel: 'حساب عضو',
    bio: '',
    avatarUrl: '/src/assets/images/avatar_member_rashid_1796428451314.jpg',
    accentColor: '#059669',
    presence: 'available',
    customStatus: '',
    personalBalance: 0,
    location: {
      lat: 35.6975,
      lng: -0.6335,
      mapX: 48.01,
      mapY: 36.93,
      districtId: '',
      lorePlaceName: 'لم يُحدَّد الموقع بعد',
      source: 'manual',
      updatedAt: 'لم يُحدَّث بعد',
    },
  },
  {
    id: 'sultan',
    name: 'ياسر',
    loreTitle: 'راصد الساحل',
    deviceLabel: 'حساب عضو',
    bio: '',
    avatarUrl: '/src/assets/images/avatar_member_sultan_1796428450131.jpg',
    accentColor: '#38BDF8',
    presence: 'available',
    customStatus: '',
    personalBalance: 0,
    location: {
      lat: 35.6950,
      lng: -0.6380,
      mapX: 47.53,
      mapY: 37.50,
      districtId: '',
      lorePlaceName: 'لم يُحدَّد الموقع بعد',
      source: 'manual',
      updatedAt: 'لم يُحدَّث بعد',
    },
  },
  {
    id: 'fahad',
    name: 'سيفو',
    loreTitle: 'مهندس الظل',
    deviceLabel: 'حساب عضو',
    bio: '',
    avatarUrl: '/src/assets/images/avatar_member_fahad_1796428450717.jpg',
    accentColor: '#22C55E',
    presence: 'available',
    customStatus: '',
    personalBalance: 0,
    location: {
      lat: 35.6925,
      lng: -0.6305,
      mapX: 48.33,
      mapY: 38.07,
      districtId: '',
      lorePlaceName: 'لم يُحدَّد الموقع بعد',
      source: 'manual',
      updatedAt: 'لم يُحدَّث بعد',
    },
  },
];

// تبدأ المنصة فارغة تماماً ليبدأ الأعضاء الثلاثة من الصفر عند التسجيل
export const INITIAL_DISTRICTS: LoreDistrict[] = [];

export const INITIAL_MARKERS: LoreEventMarker[] = [];

export const INITIAL_ACHIEVEMENTS: Achievement[] = [];

export const INITIAL_TRANSACTIONS: WalletTransaction[] = [];

export const INITIAL_TRADES: TradeUpdate[] = [];

export const INITIAL_GOALS: ClubGoal[] = [];

export const INITIAL_WORDS: LexiconWord[] = [];

export const INITIAL_MESSAGES: ChatMessage[] = [];

export const INITIAL_SNAPS: InstantSnap[] = [];

export const INITIAL_POSTS: PrivatePost[] = [];

export const INITIAL_UN_RESOLUTIONS: UnResolution[] = [];

export const INITIAL_SAVED_MEMORIES: SavedMemory[] = [];

export const INITIAL_SPLIT_EXPENSES: SplitExpense[] = [];

export const INITIAL_WEEKLY_CHALLENGES: WeeklyChallenge[] = [];


