import { QuantifySettings } from '../types';

export const DEFAULT_QUANTIFY_SETTINGS: QuantifySettings = {
  unlockHour: 14, // 2:00 PM EAT
  unlockMinute: 0,
  timezone: 'Africa/Nairobi',
  timezoneLabel: 'EAT (East Africa Time)'
};

export interface EatTimeInfo {
  now: Date;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateString: string; // 'YYYY-MM-DD'
  dateStr: string; // Alias for dateString
  timeString12h: string; // '2:15 PM'
  timeString24h: string; // '14:15:20'
}

/**
 * Returns the current time decomposed in East Africa Time (EAT, UTC+3)
 */
export function getCurrentEatTime(timeZone = 'Africa/Nairobi'): EatTimeInfo {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  const parts = formatter.formatToParts(now);
  const map: Record<string, string> = {};
  parts.forEach(p => { map[p.type] = p.value; });

  const year = parseInt(map.year || '2026', 10);
  const month = parseInt(map.month || '1', 10);
  const day = parseInt(map.day || '1', 10);
  const hour = parseInt(map.hour === '24' ? '0' : map.hour || '0', 10);
  const minute = parseInt(map.minute || '0', 10);
  const second = parseInt(map.second || '0', 10);

  const dateString = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  
  const hour12 = hour % 12 || 12;
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const timeString12h = `${hour12}:${String(minute).padStart(2, '0')} ${ampm}`;
  const timeString24h = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;

  return {
    now,
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateString,
    dateStr: dateString,
    timeString12h,
    timeString24h
  };
}

/**
 * Formats unlock time e.g. 14, 0 -> "2:00 PM EAT"
 */
export function formatUnlockTime(hour: number, minute: number, tzLabel = 'EAT'): string {
  const h12 = hour % 12 || 12;
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const minStr = String(minute).padStart(2, '0');
  return `${h12}:${minStr} ${ampm} ${tzLabel}`;
}

/**
 * Checks if current EAT time is on or after the unlock time
 */
export function isQuantifyUnlocked(settings: QuantifySettings = DEFAULT_QUANTIFY_SETTINGS): {
  unlocked: boolean;
  isUnlocked: boolean;
  countdownText: string;
  eatTime: EatTimeInfo;
  unlockTimeString: string;
} {
  const eat = getCurrentEatTime(settings?.timezone || 'Africa/Nairobi');
  const targetH = settings?.unlockHour ?? 14;
  const targetM = settings?.unlockMinute ?? 0;

  const currentSecondsOfDay = eat.hour * 3600 + eat.minute * 60 + eat.second;
  const targetSecondsOfDay = targetH * 3600 + targetM * 60;

  const isUnlocked = currentSecondsOfDay >= targetSecondsOfDay;

  let diffSeconds = targetSecondsOfDay - currentSecondsOfDay;
  if (diffSeconds <= 0) {
    diffSeconds += 24 * 3600;
  }

  const hours = Math.floor(diffSeconds / 3600);
  const minutes = Math.floor((diffSeconds % 3600) / 60);
  const seconds = diffSeconds % 60;
  const countdownText = `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;

  return {
    unlocked: isUnlocked,
    isUnlocked,
    countdownText,
    eatTime: eat,
    unlockTimeString: formatUnlockTime(targetH, targetM)
  };
}

/**
 * Computes human-readable countdown until the next unlock
 */
export function getTimeUntilNextUnlock(settings: QuantifySettings = DEFAULT_QUANTIFY_SETTINGS): {
  isUnlockedNow: boolean;
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
} {
  const status = isQuantifyUnlocked(settings);
  const eat = status.eatTime;
  const targetH = settings?.unlockHour ?? 14;
  const targetM = settings?.unlockMinute ?? 0;

  const currentSecondsOfDay = eat.hour * 3600 + eat.minute * 60 + eat.second;
  const targetSecondsOfDay = targetH * 3600 + targetM * 60;

  let diffSeconds = targetSecondsOfDay - currentSecondsOfDay;
  if (diffSeconds <= 0) {
    diffSeconds += 24 * 3600;
  }

  const hours = Math.floor(diffSeconds / 3600);
  const minutes = Math.floor((diffSeconds % 3600) / 60);
  const seconds = diffSeconds % 60;
  const formatted = `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;

  return {
    isUnlockedNow: status.isUnlocked,
    hours,
    minutes,
    seconds,
    formatted
  };
}
