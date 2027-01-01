export type SeasonId = 'new_year' | 'ramadan' | 'eid_fitr' | 'eid_adha';

export interface SeasonalConfig {
  enabled: boolean;
  /** Shift calendar evaluation in days (-3 to +3). Example: -1 delays an event by 1 day (moonsighting). */
  dayOffset: number;
  /** null = automatic by date; 'none' = force disable all; SeasonId = force preview/activate that season */
  forceEvent: SeasonId | 'none' | null;
  disabledEvents: SeasonId[];
  updatedAt: string;
}

export interface SeasonMeta {
  id: SeasonId;
  nameAr: string;
  greetingAr: string;
  dateHintAr: string;
  hasFireworks: boolean;
  hasBalloons: boolean;
  hasLanterns: boolean;
  hasSheep: boolean;
  hasGoldDecor: boolean;
}

export interface SeasonalStatusResponse {
  config: SeasonalConfig;
  activeEvent: SeasonId | null;
  eventInfo: SeasonMeta | null;
  cairoDate: string;
  hijriDate: string;
}

export const SEASON_IDS: SeasonId[] = ['new_year', 'ramadan', 'eid_fitr', 'eid_adha'];

export const SEASON_META: Record<SeasonId, SeasonMeta> = {
  new_year: {
    id: 'new_year',
    nameAr: 'رأس السنة',
    greetingAr: 'سنة جديدة سعيدة',
    dateHintAr: '31 ديسمبر – 3 يناير',
    hasFireworks: true,
    hasBalloons: false,
    hasLanterns: false,
    hasSheep: false,
    hasGoldDecor: true,
  },
  ramadan: {
    id: 'ramadan',
    nameAr: 'رمضان',
    greetingAr: 'رمضان كريم',
    dateHintAr: 'شهر رمضان كاملاً',
    hasFireworks: false,
    hasBalloons: false,
    hasLanterns: true,
    hasSheep: false,
    hasGoldDecor: false,
  },
  eid_fitr: {
    id: 'eid_fitr',
    nameAr: 'عيد الفطر',
    greetingAr: 'عيد مبارك',
    dateHintAr: '1 – 3 شوال',
    hasFireworks: true,
    hasBalloons: true,
    hasLanterns: false,
    hasSheep: false,
    hasGoldDecor: false,
  },
  eid_adha: {
    id: 'eid_adha',
    nameAr: 'عيد الأضحى',
    greetingAr: 'عيد مبارك',
    dateHintAr: '10 – 13 ذو الحجة',
    hasFireworks: true,
    hasBalloons: true,
    hasLanterns: false,
    hasSheep: true,
    hasGoldDecor: false,
  },
};

export const DEFAULT_SEASONAL_CONFIG: SeasonalConfig = {
  enabled: true,
  dayOffset: 0,
  forceEvent: null,
  disabledEvents: [],
  updatedAt: '',
};

function getDateParts(date: Date, calendar: 'gregory' | 'islamic-umalqura') {
  const fmt = new Intl.DateTimeFormat(
    calendar === 'islamic-umalqura' ? 'en-US-u-ca-islamic-umalqura' : 'en-US',
    {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    },
  );
  const parts = fmt.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
  };
}

export function resolveSeasonalStatus(
  rawConfig?: Partial<SeasonalConfig> | null,
  nowDate: Date = new Date(),
): SeasonalStatusResponse {
  const disabledSet = new Set<SeasonId>(
    Array.isArray(rawConfig?.disabledEvents)
      ? rawConfig!.disabledEvents.filter((id): id is SeasonId => SEASON_IDS.includes(id))
      : [],
  );
  const dayOffset = Math.max(-3, Math.min(3, Math.round(Number(rawConfig?.dayOffset) || 0)));
  const forceEvent =
    rawConfig?.forceEvent === 'none'
      ? 'none'
      : rawConfig?.forceEvent && SEASON_IDS.includes(rawConfig.forceEvent)
        ? rawConfig.forceEvent
        : null;

  const config: SeasonalConfig = {
    enabled: rawConfig?.enabled !== false,
    dayOffset,
    forceEvent,
    disabledEvents: Array.from(disabledSet),
    updatedAt: typeof rawConfig?.updatedAt === 'string' ? rawConfig.updatedAt : '',
  };

  const shifted = new Date(nowDate.getTime() + dayOffset * 86_400_000);
  const greg = getDateParts(shifted, 'gregory');
  const hijri = getDateParts(shifted, 'islamic-umalqura');

  const pad = (n: number) => String(n).padStart(2, '0');
  const cairoDate = `${greg.year}-${pad(greg.month)}-${pad(greg.day)}`;
  const hijriDate = `${hijri.year}-${pad(hijri.month)}-${pad(hijri.day)}`;

  let activeEvent: SeasonId | null = null;

  if (config.enabled && config.forceEvent !== 'none') {
    if (config.forceEvent) {
      activeEvent = config.forceEvent;
    } else if (
      (greg.month === 12 && greg.day === 31) ||
      (greg.month === 1 && greg.day >= 1 && greg.day <= 3)
    ) {
      activeEvent = 'new_year';
    } else if (hijri.month === 9) {
      activeEvent = 'ramadan';
    } else if (hijri.month === 10 && hijri.day >= 1 && hijri.day <= 3) {
      activeEvent = 'eid_fitr';
    } else if (hijri.month === 12 && hijri.day >= 10 && hijri.day <= 13) {
      activeEvent = 'eid_adha';
    }

    if (activeEvent && disabledSet.has(activeEvent)) {
      activeEvent = null;
    }
  }

  return {
    config,
    activeEvent,
    eventInfo: activeEvent ? SEASON_META[activeEvent] : null,
    cairoDate,
    hijriDate,
  };
}

export async function fetchSeasonalStatus(): Promise<SeasonalStatusResponse> {
  try {
    const resp = await fetch('/api/seasonal-config', { cache: 'no-store' });
    if (!resp.ok) throw new Error('failed');
    return (await resp.json()) as SeasonalStatusResponse;
  } catch {
    return resolveSeasonalStatus(DEFAULT_SEASONAL_CONFIG);
  }
}

export async function updateSeasonalConfigOnServer(
  idToken: string,
  nextConfig: Partial<SeasonalConfig>,
): Promise<SeasonalStatusResponse> {
  const resp = await fetch('/api/seasonal-config', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(nextConfig),
  });
  const data = (await resp.json().catch(() => ({}))) as SeasonalStatusResponse & { messageAr?: string };
  if (!resp.ok) {
    throw new Error(data.messageAr || 'تعذر حفظ إعدادات المناسبات على السيرفر.');
  }
  return data;
}
