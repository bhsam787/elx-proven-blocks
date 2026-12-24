/**
 * Which devices a section is on: any of "m" (phones), "t" (tablets), "d" (desktop), "" = off everywhere.
 * An A/B test on some devices only ever says something about those: a winner is switched on there,
 * a loser is switched off there. Pure, unit-tested in packages/bundle-core/test/nextSteps.test.ts.
 */
import { DEVICES, type Device } from "./device";
import { testDeviceCode, type TestDevice } from "./testDevice";

export const ALL_ON = "mtd";
const LETTER: Record<Device, string> = { mobile: "m", tablet: "t", desktop: "d" };
export const deviceLetter = (device: Device) => LETTER[device];

/** Known letters once, in order; anything unreadable = on everywhere. */
export const cleanDevices = (value: unknown) => (typeof value === "string" ? [...ALL_ON].filter((letter) => value.includes(letter)).join("") : ALL_ON);
const join = (a: string, b: string) => cleanDevices(a + b);
export const without = (a: string, b: string) => [...a].filter((letter) => !b.includes(letter)).join("");
/** The letters a test covers ("all" = every device). */
export const testedLetters = (device: TestDevice) => testDeviceCode(device) || ALL_ON;

/**
 * Starting a test: a section that is on everywhere goes off on the devices outside the test;
 * one that was already limited keeps its other devices (e.g. a winner of an earlier test).
 */
export const devicesAtStart = (now: string, device: TestDevice) => (now === ALL_ON ? testedLetters(device) : join(now, testedLetters(device)));
/** Ending a test: the tested devices get the section ("show") or lose it ("hide"); the others stay as they are. */
export const devicesAtEnd = (now: string, device: TestDevice, keep: "show" | "hide") =>
  keep === "hide" ? without(now, testedLetters(device)) : join(now, testedLetters(device));

/** "phones", "tablets and desktop", "all devices", "no device". */
export function deviceNames(letters: string) {
  if (letters === ALL_ON) return "all devices";
  const names = DEVICES.filter((device) => letters.includes(LETTER[device.id])).map((device) => device.label.toLowerCase());
  return names.length ? names.join(" and ") : "no device";
}
/** For a toast or a line of text. */
export const onText = (letters: string) => (letters ? `On for ${deviceNames(letters)}${letters === ALL_ON ? "" : `, off on ${deviceNames(without(ALL_ON, letters))}`}` : "Off on all devices");
