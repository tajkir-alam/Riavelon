import { describe, expect, it } from "vitest";
import { assertKey, assertWithinLimit, cloudinaryRef, FileTooLargeError, storageKey, uploadLimits } from "./storage";

Object.assign(process.env, {
  AUTH_SECRET: "test-secret-test-secret-test-secret-123",
  DATABASE_URL: "postgres://test",
  MAX_IMAGE_UPLOAD_MB: "10",
  MAX_VIDEO_UPLOAD_MB: "100",
  MAX_AUDIO_UPLOAD_MB: "2.5",
});

const date = new Date("2026-12-11T10:00:00Z");

describe("storageKey", () => {
  it("files uploads under the workspace and the person who uploaded them", () => {
    expect(storageKey({ workspaceId: "ws_1", origin: "upload", kind: "image", ext: "JPG", userId: "user-9", id: "ast_a", date })).toBe(
      "workspaces/ws_1/uploads/user-9/images/2026-12/ast_a.jpg",
    );
  });

  it("files Riavelon's own output by origin and kind", () => {
    expect(storageKey({ workspaceId: "ws_1", origin: "render", kind: "video", ext: "mp4", id: "ast_b", date })).toBe("workspaces/ws_1/renders/videos/2026-12/ast_b.mp4");
    expect(storageKey({ workspaceId: "ws_1", origin: "generated", kind: "image", ext: "png", id: "ast_c", date })).toBe("workspaces/ws_1/generated/images/2026-12/ast_c.png");
    expect(storageKey({ workspaceId: "ws_1", origin: "stock", kind: "audio", ext: "mp3", id: "ast_d", date })).toBe("workspaces/ws_1/stock/audio/2026-12/ast_d.mp3");
  });

  it("keeps uploads without a known uploader together and strips unsafe characters", () => {
    expect(storageKey({ workspaceId: "../ws", origin: "upload", kind: "audio", ext: "m.p3", id: "ast/e", date })).toBe("workspaces/ws/uploads/team/audio/2026-12/aste.mp3");
  });

  it("produces keys that pass validation", () => {
    expect(() => assertKey(storageKey({ workspaceId: "ws_1", origin: "upload", kind: "video", ext: "mov", userId: "u1" }))).not.toThrow();
  });
});

describe("assertKey", () => {
  it("accepts the older two-level layout", () => {
    expect(() => assertKey("ws_1/2026-12/ast_a.png")).not.toThrow();
  });

  it("rejects traversal, empty segments and missing extensions", () => {
    for (const bad of ["../ws/2026-12/a.png", "workspaces//ws/a.png", "workspaces/ws/a", "/workspaces/ws/a.png", "a.png"]) {
      expect(() => assertKey(bad), bad).toThrow();
    }
  });
});

describe("cloudinaryRef", () => {
  it("maps images and videos to ids without the extension and keeps the folder", () => {
    expect(cloudinaryRef("workspaces/ws_1/renders/images/2026-12/ast_a.jpg", "riavelon")).toEqual({
      publicId: "riavelon/workspaces/ws_1/renders/images/2026-12/ast_a",
      resourceType: "image",
      format: "jpg",
      assetFolder: "riavelon/workspaces/ws_1/renders/images/2026-12",
    });
    expect(cloudinaryRef("workspaces/ws_1/uploads/u1/audio/2026-12/ast_b.mp3", "riavelon").resourceType).toBe("video");
  });

  it("stores unknown types as raw files with the extension in the id", () => {
    const ref = cloudinaryRef("workspaces/ws_1/uploads/u1/audio/2026-12/ast_c.weba", "riavelon-dev");
    expect(ref.resourceType).toBe("raw");
    expect(ref.publicId).toBe("riavelon-dev/workspaces/ws_1/uploads/u1/audio/2026-12/ast_c.weba");
    expect(ref.format).toBeUndefined();
  });
});

describe("upload limits", () => {
  it("reads per-kind limits in MB from the environment", () => {
    expect(uploadLimits()).toEqual({ image: 10 * 1024 * 1024, video: 100 * 1024 * 1024, audio: 2.5 * 1024 * 1024 });
  });

  it("allows files up to the limit and explains anything bigger", () => {
    expect(() => assertWithinLimit("image", 10 * 1024 * 1024)).not.toThrow();
    expect(() => assertWithinLimit("image", 12 * 1024 * 1024, "hero.png")).toThrow(new FileTooLargeError("“hero.png” is 12 MB. Images can be up to 10 MB."));
    expect(() => assertWithinLimit("audio", 3 * 1024 * 1024)).toThrow("This file is 3 MB. Audio files can be up to 2.5 MB.");
  });
});
