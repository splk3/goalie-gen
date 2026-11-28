import {
  buildAuthCallbackUrl,
  clearPendingAuthState,
  consumePendingAuthAction,
  consumeReturnToPath,
  peekReturnToPath,
  sanitizeReturnTo,
  savePendingAuthAction,
  saveReturnToPath,
} from "../authRedirect";

describe("authRedirect", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("sanitizeReturnTo", () => {
    it("allows valid internal relative paths with queries and hashes", () => {
      expect(sanitizeReturnTo("/")).toBe("/");
      expect(sanitizeReturnTo("/goalie-drills")).toBe("/goalie-drills");
      expect(sanitizeReturnTo("  /goalie-drills?team_drill=yes#results  ")).toBe(
        "/goalie-drills?team_drill=yes#results"
      );
    });

    it("falls back for empty, null, undefined, or non-leading-slash paths", () => {
      expect(sanitizeReturnTo(null)).toBe("/");
      expect(sanitizeReturnTo(undefined)).toBe("/");
      expect(sanitizeReturnTo("")).toBe("/");
      expect(sanitizeReturnTo("   ")).toBe("/");
      expect(sanitizeReturnTo("goalie-drills", "/profile")).toBe("/profile");
    });

    it("rejects external origins, protocol-relative URLs, backslashes, and control characters", () => {
      expect(sanitizeReturnTo("https://evil.example/phish")).toBe("/");
      expect(sanitizeReturnTo("http://goaliegen.com/drills")).toBe("/");
      expect(sanitizeReturnTo("javascript:alert(1)")).toBe("/");
      expect(sanitizeReturnTo("//evil.example")).toBe("/");
      expect(sanitizeReturnTo("/\\evil.example")).toBe("/");
      expect(sanitizeReturnTo("/drills\\test")).toBe("/");
      expect(sanitizeReturnTo("/drills\nredirect")).toBe("/");
      expect(sanitizeReturnTo("/drills\x00test", "/goalie-drills")).toBe("/goalie-drills");
    });
  });

  describe("returnTo storage", () => {
    it("peeks sanitized returnTo path without clearing storage", () => {
      expect(peekReturnToPath()).toBeNull();
      saveReturnToPath("/goalie-drills?favorites=1");
      expect(peekReturnToPath()).toBe("/goalie-drills?favorites=1");
      expect(consumeReturnToPath()).toBe("/goalie-drills?favorites=1");
      expect(peekReturnToPath()).toBeNull();
    });

    it("saves and consumes sanitized returnTo path once", () => {
      saveReturnToPath("/drills/butterfly-slides?view=1");
      expect(consumeReturnToPath()).toBe("/drills/butterfly-slides?view=1");
      expect(consumeReturnToPath()).toBeNull();
    });

    it("sanitizes unsafe returnTo paths when storing", () => {
      saveReturnToPath("https://evil.example/attack");
      expect(consumeReturnToPath()).toBe("/");
    });
  });

  describe("pending auth action storage", () => {
    it("saves and consumes favorite_drill pending action once", () => {
      savePendingAuthAction({
        type: "favorite_drill",
        slug: "butterfly-slides",
        drillName: "Butterfly Slides",
      });

      expect(consumePendingAuthAction()).toEqual({
        type: "favorite_drill",
        slug: "butterfly-slides",
        drillName: "Butterfly Slides",
      });
      expect(consumePendingAuthAction()).toBeNull();
    });

    it("saves and consumes valid rate_drill pending action once", () => {
      savePendingAuthAction({
        type: "rate_drill",
        slug: "t-push-box",
        rating: 4,
        drillName: "T-Push Box",
      });

      expect(consumePendingAuthAction()).toEqual({
        type: "rate_drill",
        slug: "t-push-box",
        rating: 4,
        drillName: "T-Push Box",
      });
      expect(consumePendingAuthAction()).toBeNull();
    });

    it("returns null for expired pending actions past the 30-minute TTL", () => {
      const nowSpy = jest.spyOn(Date, "now");
      nowSpy.mockReturnValue(1_000_000);

      savePendingAuthAction({
        type: "favorite_drill",
        slug: "butterfly-slides",
      });

      nowSpy.mockReturnValue(1_000_000 + 30 * 60 * 1000 + 1);
      expect(consumePendingAuthAction()).toBeNull();
    });

    it("ignores corrupted or invalid pending action payloads", () => {
      window.sessionStorage.setItem("goalie_gen_pending_auth_action", "{not-json");
      expect(consumePendingAuthAction()).toBeNull();

      window.sessionStorage.setItem(
        "goalie_gen_pending_auth_action",
        JSON.stringify({
          createdAt: Date.now(),
          action: { type: "rate_drill", slug: "butterfly-slides", rating: 6 },
        })
      );
      expect(consumePendingAuthAction()).toBeNull();

      window.sessionStorage.setItem(
        "goalie_gen_pending_auth_action",
        JSON.stringify({
          createdAt: Date.now(),
          action: { type: "unknown", slug: "butterfly-slides" },
        })
      );
      expect(consumePendingAuthAction()).toBeNull();
    });
  });

  describe("clearPendingAuthState", () => {
    it("clears both returnTo and pendingAction from sessionStorage", () => {
      saveReturnToPath("/goalie-drills");
      savePendingAuthAction({ type: "favorite_drill", slug: "butterfly-slides" });

      clearPendingAuthState();

      expect(consumeReturnToPath()).toBeNull();
      expect(consumePendingAuthAction()).toBeNull();
    });
  });

  describe("buildAuthCallbackUrl", () => {
    it("builds a callback URL without returnTo when omitted or root", () => {
      const urlDefault = new URL(buildAuthCallbackUrl());
      expect(urlDefault.origin).toBe(window.location.origin);
      expect(urlDefault.pathname).toBe("/auth/callback");
      expect(urlDefault.searchParams.has("returnTo")).toBe(false);

      const urlRoot = new URL(buildAuthCallbackUrl("/"));
      expect(urlRoot.searchParams.has("returnTo")).toBe(false);
    });

    it("appends sanitized non-root returnTo query parameter", () => {
      const url = new URL(buildAuthCallbackUrl("/drills/butterfly-slides?tab=steps"));
      expect(url.pathname).toBe("/auth/callback");
      expect(url.searchParams.get("returnTo")).toBe("/drills/butterfly-slides?tab=steps");
    });

    it("strips unsafe external returnTo targets", () => {
      const url = new URL(buildAuthCallbackUrl("https://evil.example/steal"));
      expect(url.pathname).toBe("/auth/callback");
      expect(url.searchParams.has("returnTo")).toBe(false);
    });
  });
});
