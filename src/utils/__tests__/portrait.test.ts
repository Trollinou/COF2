import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAX_PORTRAIT_SOURCE_DIMENSION,
  loadImageElementFromDataUri,
  resolvePortraitMimeType,
} from "../portrait";

describe("portrait helpers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resolves MIME types from file.type or allowed extension", () => {
    expect(
      resolvePortraitMimeType(
        new File(["a"], "hero.png", { type: "image/png" }),
      ),
    ).toBe("image/png");
    expect(
      resolvePortraitMimeType(new File(["a"], "hero.JPEG", { type: "" })),
    ).toBe("image/jpeg");
    expect(
      resolvePortraitMimeType(new File(["a"], "hero.avif", { type: "" })),
    ).toBe("image/avif");
    expect(
      resolvePortraitMimeType(
        new File(["<svg/>"], "evil.svg", { type: "image/svg+xml" }),
      ),
    ).toBeNull();
  });

  it("rejects images exceeding MAX_PORTRAIT_SOURCE_DIMENSION or 33 MP after onload", async () => {
    class FakeImage {
      naturalWidth = MAX_PORTRAIT_SOURCE_DIMENSION + 1;
      naturalHeight = 100;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        this.onload?.();
      }
    }
    vi.stubGlobal("Image", FakeImage);

    await expect(
      loadImageElementFromDataUri("data:image/png;base64,AA=="),
    ).rejects.toThrow("Dimensions d'image trop grandes");

    class FakePixelBombImage {
      naturalWidth = 6000;
      naturalHeight = 6000;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        this.onload?.();
      }
    }
    vi.stubGlobal("Image", FakePixelBombImage);

    await expect(
      loadImageElementFromDataUri("data:image/png;base64,AA=="),
    ).rejects.toThrow("Dimensions d'image trop grandes");
  });
});
