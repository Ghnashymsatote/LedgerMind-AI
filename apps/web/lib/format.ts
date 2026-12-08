const count = new Intl.NumberFormat("en-IN");
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const dateTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
});

export function formatCount(value: number) {
  return count.format(value);
}

export function formatDate(value: string) {
  return shortDate.format(new Date(value));
}

export function formatDateTime(value: string) {
  return dateTime.format(new Date(value));
}

export function formatMoney(value: string, currency = "INR") {
  const formatter = new Intl.NumberFormat("en-IN", { style: "currency", currency });
  // Intl accepts decimal strings at runtime, preserving the value from the API.
  return (formatter.format as (decimal: string) => string)(value);
}
