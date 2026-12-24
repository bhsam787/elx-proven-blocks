/** Which devices an A/B test runs on. On other devices the section follows its own on/off switches (sectionDevices.ts) and nobody is counted. */
export type TestDevice = "all" | "mobile" | "tablet" | "desktop" | "mobile_tablet" | "tablet_desktop";

/** `code`: what the storefront script checks (m = phone, t = tablet, d = computer). */
export const TEST_DEVICES: { value: TestDevice; label: string; text: string; words: string; code: string }[] = [
  { value: "all", label: "All devices", text: "Gives an answer fastest", words: "", code: "" },
  { value: "mobile", label: "Phones only", text: "Only phones are tested", words: " on phones", code: "m" },
  { value: "tablet", label: "Tablets only", text: "Few shoppers use one: takes longest", words: " on tablets", code: "t" },
  { value: "desktop", label: "Desktop only", text: "Only desktop is tested", words: " on desktop", code: "d" },
  { value: "mobile_tablet", label: "Phones & tablets", text: "Desktop stays out of it", words: " on phones and tablets", code: "mt" },
  { value: "tablet_desktop", label: "Tablets & desktop", text: "Phones stay out of it", words: " on tablets and desktop", code: "td" },
];

const find = (value: unknown) => TEST_DEVICES.find((device) => device.value === value) ?? TEST_DEVICES[0];
export const testDeviceOf = (value: unknown): TestDevice => find(value).value;
export const testDeviceCode = (value: unknown) => find(value).code;

/** For a sentence: "Showing it to 50% of shoppers on phones". */
export const deviceWords = (device: TestDevice) => find(device).words;
