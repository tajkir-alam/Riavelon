export type DeviceKind = "phone" | "tablet" | "desktop" | "unknown";

export type Device = { kind: DeviceKind; label: string };

const OS: [RegExp, string, DeviceKind][] = [
  [/iPhone/i, "iPhone", "phone"],
  [/iPad/i, "iPad", "tablet"],
  [/Android.*Mobile/i, "Android phone", "phone"],
  [/Android/i, "Android tablet", "tablet"],
  [/Windows/i, "Windows", "desktop"],
  [/Macintosh|Mac OS X/i, "Mac", "desktop"],
  [/CrOS/i, "Chromebook", "desktop"],
  [/Linux/i, "Linux", "desktop"],
];

const BROWSERS: [RegExp, string][] = [
  [/Edg\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser/, "Samsung Internet"],
  [/Firefox|FxiOS/, "Firefox"],
  [/Chrome|CriOS/, "Chrome"],
  [/Safari/, "Safari"],
];

/** Loopback and unspecified addresses (local development) read as "This computer". */
export function describeIp(ip: string | null | undefined) {
  if (!ip) return "IP unknown";
  if (/^[0:.]+$/.test(ip) || /^(::1|0*:(0*:)*0*1|127\.)/.test(ip) || ip === "::ffff:127.0.0.1") return "This computer";
  return ip;
}

/** A short human label such as "iPhone · Safari". Good enough for an audit view, not for analytics. */
export function describeDevice(userAgent: string | null | undefined): Device {
  if (!userAgent) return { kind: "unknown", label: "Unknown device" };
  const os = OS.find(([re]) => re.test(userAgent));
  const browser = BROWSERS.find(([re]) => re.test(userAgent))?.[1];
  if (!os) return { kind: "unknown", label: browser ?? "Unknown device" };
  return { kind: os[2], label: browser ? `${os[1]} · ${browser}` : os[1] };
}
