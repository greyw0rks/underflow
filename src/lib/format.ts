export function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function shortAddress(address: string, leading = 4, trailing = 4) {
  if (!address) return "—";
  if (address.length <= leading + trailing + 2) return address;
  return `${address.slice(0, leading + 2)}…${address.slice(-trailing)}`;
}

// Reuse formatters while the dashboard clock advances. Bound caller-defined options.
const numbers=new Map<string,Intl.NumberFormat>();
const dates=new Map<string,Intl.DateTimeFormat>();
function formatter<T>(cache: Map<string,T>, options:object, create:()=>T){
  const key=JSON.stringify(options);
  const current=cache.get(key);
  if(current)return current;
  const next=create();
  if(cache.size>=32)cache.clear();
  cache.set(key,next);
  return next;
}
const numberFormat=(options:Intl.NumberFormatOptions)=>formatter(numbers,options,()=>new Intl.NumberFormat("en-US",options));
const dateFormat=(options:Intl.DateTimeFormatOptions)=>formatter(dates,options,()=>new Intl.DateTimeFormat("en-US",options));

export function formatNumber(value: number, decimals = 2) {
  return numberFormat({
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCurrency(value: number, decimals = 2) {
  return numberFormat({
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCompact(value: number) {
  return numberFormat({
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatDate(
  input: string | Date,
  options: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    year: "numeric",
  },
) {
  return dateFormat({
    timeZone: "UTC",
    ...options,
  }).format(new Date(input));
}

export function formatDateTime(input: string | Date) {
  return dateFormat({
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(input));
}

export function formatRelative(input: string | Date, now = new Date()) {
  const diff = Math.max(0, now.getTime() - new Date(input).getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatDuration(seconds: number) {
  if (seconds < 60) return `${Math.round(seconds)} sec`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} hr`;
  const days = seconds / 86400;
  return `${Number.isInteger(days) ? days : days.toFixed(1)} days`;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function maskAmount(decimals = 2, length = 8) {
  return "•".repeat(length);
}

export function toDateTimeLocal(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(
    date.getUTCDate(),
  )}T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

export function isAddressLike(value: string) {
  return /^0x[a-fA-F0-9]{40}$/.test(value.trim());
}
