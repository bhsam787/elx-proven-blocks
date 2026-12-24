/** The device a shopper uses, as the pixel reports it (phone = the screen's short side under 600 px; tablet = a bigger touch screen). */
export type Device = "mobile" | "tablet" | "desktop";
/** "all": every shopper, also the ones counted before devices were tracked. */
export type DeviceFilter = "all" | Device;

export const DEVICES: { id: Device; label: string; icon: string }[] = [
  { id: "mobile", label: "Phones", icon: "phone" },
  { id: "tablet", label: "Tablets", icon: "tablet" },
  { id: "desktop", label: "Desktop", icon: "desktop" },
];

export const isDevice = (value: unknown): value is Device => value === "mobile" || value === "tablet" || value === "desktop";
export const deviceFilterOf = (value: unknown): DeviceFilter => (isDevice(value) ? value : "all");

/** What each device did in the period (revenue in major units). */
export interface DeviceRow {
  device: Device;
  saw: number;
  /** Used a section, or added a bundle to the cart. */
  used: number;
  orders: number;
  revenue: number;
}
export interface DeviceReport {
  rows: DeviceRow[];
  /** First day devices were tracked on this store, or null. */
  since: string | null;
}
/** Plans without the device report. */
export const NO_DEVICES: DeviceReport = { rows: [], since: null };
/** One A/B test group on one device. */
export interface DeviceGroup {
  visitors: number;
  orders: number;
  /** Major units; bundle tests only. */
  revenue: number;
}
/** Device → group id ("show" / "holdout", or a bundle version's id) → numbers. */
export type DeviceGroups = Partial<Record<Device, Record<string, DeviceGroup>>>;
