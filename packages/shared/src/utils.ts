export function formatCurrencyINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount);
}

export function paiseToInrNumber(paise: bigint | number | string): number {
  if (typeof paise === 'bigint') {
    const whole = paise / 100n;
    const rem = paise % 100n;
    return Number(whole) + Number(rem) / 100;
  }
  if (typeof paise === 'string') {
    const trimmed = paise.trim();
    if (/^-?\d+$/.test(trimmed)) {
      const bi = BigInt(trimmed);
      const whole = bi / 100n;
      const rem = bi % 100n;
      return Number(whole) + Number(rem) / 100;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed / 100 : 0;
  }
  return Number.isFinite(paise) ? paise / 100 : 0;
}

export function formatPaiseToINR(paise: bigint | number | string): string {
  const inr = paiseToInrNumber(paise);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(inr);
}

export function calculateYearlyDiscount(monthlyPrice: number, yearlyPrice: number): number {
  if (monthlyPrice <= 0) return 0;
  const annualMonthlyEquivalent = yearlyPrice / 12;
  const savings = ((monthlyPrice - annualMonthlyEquivalent) / monthlyPrice) * 100;
  return Math.round(savings);
}

export function isValidIndianPhone(phone: string): boolean {
  const clean = phone.replace(/\D/g, '');
  return (
    (clean.length === 10 && /^[6-9]\d{9}$/.test(clean)) ||
    (clean.length === 12 && /^91[6-9]\d{9}$/.test(clean))
  );
}

export function isValidE164Phone(phone: string): boolean {
  return /^\+[1-9]\d{9,14}$/.test(String(phone || '').trim());
}

export function normalizeIndianPhoneE164(phone: string): string {
  const trimmed = String(phone || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';

  if (trimmed.startsWith('+')) {
    const candidate = `+${digits}`;
    return isValidE164Phone(candidate) ? candidate : '';
  }
  if (digits.length === 10) {
    return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : '';
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return /^[6-9]\d{9}$/.test(digits.slice(1)) ? `+91${digits.slice(1)}` : '';
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return /^[6-9]\d{9}$/.test(digits.slice(2)) ? `+${digits}` : '';
  }
  return '';
}

function parseHhMmToMinutes(value: string, fallbackMinutes: number): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return fallbackMinutes;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Checks whether the given timestamp falls inside the TRAI commercial calling
 * window (default 09:00 to 21:00 IST, Asia/Kolkata).
 */
export function isWithinTraiCallingWindow(
  date: Date = new Date(),
  startIst = '09:00',
  endIst = '21:00'
): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(date);

  const hourPart = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minPart = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const currentMinutes = (Number(hourPart) % 24) * 60 + Number(minPart);

  const startMinutes = parseHhMmToMinutes(startIst, 9 * 60);
  const endMinutes = parseHhMmToMinutes(endIst, 21 * 60);

  if (startMinutes <= endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }
  return currentMinutes >= startMinutes || currentMinutes < endMinutes;
}
