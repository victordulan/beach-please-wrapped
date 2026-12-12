// W3 (phones): browserele din aplicații (IG, TikTok, FB, Threads…) se detectează la începutul /wrapped.
import { describe, expect, it } from "vitest";
import { isInAppBrowser, isIOSDevice, inAppBlocksSharing } from "@/lib/inApp";

const IG_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.3.24.90";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";

describe("isInAppBrowser", () => {
  it("matches the in-app browsers, including Threads (Barcelona) and LinkedIn", () => {
    for (const ua of [IG_IOS, "… FBAN/FBIOS …", "… FB_IAB/FB4A …", "… musical_ly_34 …", "… BytedanceWebview/d8a21c6 …", "… Snapchat/12 …", "… Barcelona 289.0 …", "… LinkedInApp/9 …"])
      expect(isInAppBrowser(ua)).toBe(true);
  });
  it("does not match normal browsers", () => {
    expect(isInAppBrowser(SAFARI)).toBe(false);
    expect(isInAppBrowser(CHROME_ANDROID)).toBe(false);
    expect(isInAppBrowser("")).toBe(false);
  });
});

describe("inAppBlocksSharing", () => {
  it("true only in an in-app browser that cannot share files", () => {
    expect(inAppBlocksSharing({ userAgent: IG_IOS })).toBe(true);
    expect(inAppBlocksSharing({ userAgent: IG_IOS, share: () => Promise.resolve(), canShare: () => true })).toBe(false);
    expect(inAppBlocksSharing({ userAgent: IG_IOS, share: () => Promise.resolve(), canShare: () => { throw new Error("x"); } })).toBe(true);
    expect(inAppBlocksSharing({ userAgent: SAFARI })).toBe(false);
  });
});

describe("isIOSDevice", () => {
  it("iPhone, iPad in desktop mode; not Android or a Mac", () => {
    expect(isIOSDevice({ userAgent: SAFARI })).toBe(true);
    expect(isIOSDevice({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 5 })).toBe(true);
    expect(isIOSDevice({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 0 })).toBe(false);
    expect(isIOSDevice({ userAgent: CHROME_ANDROID })).toBe(false);
  });
});
