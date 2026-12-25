// Live context: current local date/time/timezone on every message, plus
// opt-in browser geolocation. Location is kept in memory only — never in
// localStorage, SQLite, or exports — and BUDDY never invents a place name.
export function nowContext(location = null, date = new Date()) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "local timezone";
  const fmt = opts => new Intl.DateTimeFormat(undefined, { timeZone: tz, ...opts }).format(date);
  return {
    iso: date.toISOString(),
    weekday: fmt({ weekday: "long" }),
    localDate: fmt({ day: "numeric", month: "long", year: "numeric" }),
    localTime: fmt({ hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    timezone: tz,
    utcOffsetMinutes: -date.getTimezoneOffset(),
    location: location || null,
  };
}
export function describeLocation(loc) {
  if (!loc) return null;
  const lat = `${Math.abs(loc.latitude).toFixed(4)}° ${loc.latitude >= 0 ? "N" : "S"}`;
  const lon = `${Math.abs(loc.longitude).toFixed(4)}° ${loc.longitude >= 0 ? "E" : "W"}`;
  const acc = loc.accuracy ? `, accurate to about ${Math.round(loc.accuracy)} metres` : "";
  return `${lat}, ${lon}${acc} (reported by your browser at ${loc.reportedAt})`;
}
export function formatContext(ctx) {
  const lines = [
    `Current local date/time: ${ctx.weekday} ${ctx.localDate}, ${ctx.localTime}`,
    `Timezone: ${ctx.timezone} (UTC${ctx.utcOffsetMinutes >= 0 ? "+" : ""}${ctx.utcOffsetMinutes / 60})`,
  ];
  lines.push(ctx.location
    ? `User location (browser-reported coordinates, do not invent a place name): ${describeLocation(ctx.location)}`
    : "User location: not shared. Never guess or invent it; if asked, say location sharing is off.");
  return lines.join("\n");
}
export class LocationTracker {
  constructor(onChange = () => {}) {
    this.onChange = onChange; this.enabled = false;
    this.location = null; this.error = null;
  }
  snapshot() { return this.enabled ? this.location : null; }
  enable() {
    if (!("geolocation" in navigator)) {
      this.error = "Geolocation is not supported in this browser.";
      this.onChange(this); return Promise.resolve(false);
    }
    this.enabled = true; this.error = null; this.onChange(this);
    return this.refresh();
  }
  disable() { this.enabled = false; this.location = null; this.error = null; this.onChange(this); }
  refresh() {
    if (!this.enabled) return Promise.resolve(false);
    return new Promise(resolve => {
      navigator.geolocation.getCurrentPosition(
        pos => {
          this.location = {
            latitude: pos.coords.latitude, longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            reportedAt: new Date(pos.timestamp).toLocaleTimeString(),
            timestamp: pos.timestamp,
          };
          this.error = null; this.onChange(this); resolve(true);
        },
        err => {
          this.error = err.code === 1
            ? "Location permission was denied, so I don't know where you are."
            : "Your browser couldn't determine your location just now.";
          if (err.code === 1) this.enabled = false;
          this.location = null; this.onChange(this); resolve(false);
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
    });
  }
  async ensureFresh(maxAgeMs = 60000) {
    if (this.enabled && (!this.location || Date.now() - this.location.timestamp > maxAgeMs))
      await this.refresh();
    return this.snapshot();
  }
}
