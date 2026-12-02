import { describe, expect, it } from "vitest";
import type { VideoMetadata } from "@/engine";
import type { SessionFrame } from "@/stores/session-context";
import {
  buildContextMarkdownPreview,
  buildInstructionsTextPreview,
  buildManifestJsonPreview,
  computeExportDimensions,
  estimateContextPackageBytes,
} from "@/features/ai-context/preview";
import {
  CONTEXT_TEMPLATE_IDS,
  getContextTemplate,
} from "@/features/ai-context/templates";

const VIDEO: VideoMetadata = {
  filePath: "C:\\Users\\PrivateUser\\Desktop\\bug_gravacao.mp4",
  fileName: "bug_gravacao.mp4",
  extension: "mp4",
  fileSizeBytes: 12_000_000,
  durationSeconds: 32.5,
  width: 1920,
  height: 1080,
  fps: 30,
  codec: "h264",
  pixFmt: "yuv420p",
  formatName: "mp4",
  needsProxy: false,
};

const FRAMES: SessionFrame[] = [
  {
    id: "f1",
    videoId: "v1",
    sequenceNumber: 1,
    timestampSeconds: 2.0,
    fileName: "frame_0001_00-00-02-000.png",
    filePath: "C:\\Users\\PrivateUser\\AppData\\Local\\Temp\\extraiframe\\f1.png",
    thumbnailPath:
      "C:\\Users\\PrivateUser\\AppData\\Local\\Temp\\extraiframe\\t1.jpg",
    width: 1920,
    height: 1080,
    source: "smart",
    discarded: false,
    important: true,
    description: "Tela inicial do checkout",
    notes: "Botão ativo",
  },
  {
    id: "f2",
    videoId: "v1",
    sequenceNumber: 2,
    timestampSeconds: 10.0,
    fileName: "frame_0002_00-00-10-000.png",
    filePath: "C:\\Users\\PrivateUser\\AppData\\Local\\Temp\\extraiframe\\f2.png",
    thumbnailPath:
      "C:\\Users\\PrivateUser\\AppData\\Local\\Temp\\extraiframe\\t2.jpg",
    width: 1920,
    height: 1080,
    source: "manual",
    discarded: false,
    important: false,
    description: "Toast de erro",
    notes: "",
  },
];

describe("AI Context templates and live preview builders", () => {
  it("provides all 9 templates in both pt-BR and en-US", () => {
    expect(CONTEXT_TEMPLATE_IDS).toHaveLength(9);
    for (const id of CONTEXT_TEMPLATE_IDS) {
      const pt = getContextTemplate(id, "pt-BR");
      const en = getContextTemplate(id, "en-US");
      if (id === "custom") {
        expect(pt.objective).toBe("");
        expect(en.objective).toBe("");
      } else {
        expect(pt.objective.length).toBeGreaterThan(10);
        expect(pt.instructions.length).toBeGreaterThan(10);
        expect(en.objective.length).toBeGreaterThan(10);
        expect(en.instructions.length).toBeGreaterThan(10);
        expect(pt.objective).not.toBe(en.objective);
      }
    }
  });

  it("never leaks host absolute paths in Markdown, instructions, or JSON previews", () => {
    const input = {
      language: "pt-BR" as const,
      templateId: "bugReport",
      title: "Erro no Checkout",
      objective: "Identificar falha no envio do formulário",
      generalDescription: "Fluxo gravado em ambiente local",
      instructions: "Liste passos de reprodução",
      additionalInfo: "Chrome 130",
      video: VIDEO,
      frames: FRAMES,
      resolution: "p720" as const,
      outputFormat: "webp" as const,
      quality: 85,
    };

    const md = buildContextMarkdownPreview(input);
    const txt = buildInstructionsTextPreview(input);
    const json = buildManifestJsonPreview(input);

    for (const content of [md, txt, json]) {
      expect(content).not.toContain("PrivateUser");
      expect(content).not.toContain("C:\\Users");
      expect(content).not.toContain("AppData");
    }

    expect(md).toContain("frames/frame_001_00-00-02.webp");
    expect(md).toContain("[IMPORTANTE]");
    expect(md).toContain("1280×720");

    expect(txt).toContain("01. frame_001_00-00-02.webp");
    const parsed = JSON.parse(json) as {
      generator: string;
      frames: { relativePath: string; width: number; height: number }[];
    };
    expect(parsed.generator).toBe("ExtraiFrame");
    expect(parsed.frames[0]?.relativePath).toBe("frames/frame_001_00-00-02.webp");
    expect(parsed.frames[0]?.width).toBe(1280);
    expect(parsed.frames[0]?.height).toBe(720);
  });

  it("computes proportional even export dimensions without upscaling and estimates package size", () => {
    expect(computeExportDimensions(1920, 1080, "p720")).toEqual({
      width: 1280,
      height: 720,
    });
    expect(computeExportDimensions(640, 360, "p1080")).toEqual({
      width: 640,
      height: 360,
    });

    const pngBytes = estimateContextPackageBytes(FRAMES, "p1080", "png", 90);
    const webpBytes = estimateContextPackageBytes(FRAMES, "p720", "webp", 80);
    expect(pngBytes).toBeGreaterThan(webpBytes);
    expect(webpBytes).toBeGreaterThan(8 * 1024);
  });
});
