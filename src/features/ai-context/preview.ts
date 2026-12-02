import type {
  OutputImageFormat,
  ResolutionPreset,
  VideoMetadata,
} from "@/engine";
import type { SupportedLanguage } from "@/i18n";
import { formatFileSize, formatTimestamp } from "@/lib/format";
import type { SessionFrame } from "@/stores/session-context";

export interface ContextPreviewInput {
  language: SupportedLanguage;
  templateId: string;
  title: string;
  objective: string;
  generalDescription: string;
  instructions: string;
  additionalInfo: string;
  video: VideoMetadata;
  frames: SessionFrame[];
  resolution: ResolutionPreset;
  outputFormat: OutputImageFormat;
  quality: number;
}

function formatTsSlug(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const total = Math.round(safe);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, "0")}-${String(m).padStart(2, "0")}-${String(s).padStart(2, "0")}`;
}

export function computeExportDimensions(
  width: number,
  height: number,
  resolution: ResolutionPreset
): { width: number; height: number } {
  const maxHeightMap: Record<ResolutionPreset, number | null> = {
    original: null,
    p1080: 1080,
    p720: 720,
    p480: 480,
  };
  const maxH = maxHeightMap[resolution];
  if (!maxH || height <= 0 || height <= maxH) {
    return { width, height };
  }
  const scaledW = Math.floor((width * maxH) / height);
  return { width: Math.max(2, scaledW & ~1), height: maxH };
}

export function estimateContextPackageBytes(
  frames: SessionFrame[],
  resolution: ResolutionPreset,
  outputFormat: OutputImageFormat,
  quality: number
): number {
  const qNorm = Math.max(1, Math.min(100, quality)) / 100;
  const bytesPerPixel =
    outputFormat === "png"
      ? 0.45
      : outputFormat === "jpg"
        ? 0.04 + qNorm * 0.16
        : 0.03 + qNorm * 0.11;

  let total = 8 * 1024; // README + contexto.md + instrucoes.txt + manifesto.json
  for (const f of frames) {
    const dims = computeExportDimensions(f.width, f.height, resolution);
    total += Math.round(dims.width * dims.height * bytesPerPixel);
  }
  return total;
}

export function buildContextMarkdownPreview(
  input: ContextPreviewInput
): string {
  const en = input.language === "en-US";
  const title =
    input.title.trim() || (en ? "AI Visual Context" : "Contexto Visual para IA");
  const lines: string[] = [`# ${title}`, ""];

  if (input.objective.trim()) {
    lines.push(en ? "## Analysis Objective" : "## Objetivo da Análise", "");
    lines.push(input.objective.trim(), "");
  }

  lines.push(
    en ? "## Source Video Information" : "## Informações do Vídeo",
    ""
  );
  if (en) {
    lines.push(
      `- **File**: \`${input.video.fileName}\``,
      `- **Duration**: \`${formatTimestamp(input.video.durationSeconds)}\``,
      `- **Resolution**: \`${input.video.width}x${input.video.height}\``,
      `- **FPS**: \`${input.video.fps.toFixed(2)}\``,
      `- **Codec**: \`${input.video.codec}\``,
      `- **Format**: \`${input.video.extension.toUpperCase()}\``,
      `- **Original Size**: \`${formatFileSize(input.video.fileSizeBytes)}\``,
      `- **Selected Frames**: \`${input.frames.length}\``,
      ""
    );
  } else {
    lines.push(
      `- **Arquivo**: \`${input.video.fileName}\``,
      `- **Duração**: \`${formatTimestamp(input.video.durationSeconds)}\``,
      `- **Resolução**: \`${input.video.width}x${input.video.height}\``,
      `- **FPS**: \`${input.video.fps.toFixed(2)}\``,
      `- **Codec**: \`${input.video.codec}\``,
      `- **Formato**: \`${input.video.extension.toUpperCase()}\``,
      `- **Tamanho original**: \`${formatFileSize(input.video.fileSizeBytes)}\``,
      `- **Frames selecionados**: \`${input.frames.length}\``,
      ""
    );
  }

  if (input.generalDescription.trim()) {
    lines.push(en ? "## General Description" : "## Descrição Geral", "");
    lines.push(input.generalDescription.trim(), "");
  }

  if (input.instructions.trim()) {
    lines.push(
      en
        ? "## Instructions for the AI"
        : "## Instruções para a Inteligência Artificial",
      ""
    );
    lines.push(input.instructions.trim(), "");
  }

  if (input.additionalInfo.trim()) {
    lines.push(en ? "## Additional Context" : "## Informações Complementares", "");
    lines.push(input.additionalInfo.trim(), "");
  }

  lines.push(
    en ? "## Chronological Frame Sequence" : "## Sequência Cronológica de Frames",
    ""
  );

  input.frames.forEach((frame, i) => {
    const idx = i + 1;
    const fileName = `frame_${String(idx).padStart(3, "0")}_${formatTsSlug(frame.timestampSeconds)}.${input.outputFormat}`;
    const relPath = `frames/${fileName}`;
    const ts = formatTimestamp(frame.timestampSeconds);
    const star = frame.important
      ? en
        ? " [IMPORTANT]"
        : " [IMPORTANTE]"
      : "";
    const dims = computeExportDimensions(
      frame.width,
      frame.height,
      input.resolution
    );

    lines.push(`### Frame ${String(idx).padStart(3, "0")} — \`${ts}\`${star}`, "");
    lines.push(`![Frame ${String(idx).padStart(3, "0")} (${ts})](${relPath})`, "");
    if (frame.description.trim()) {
      lines.push(
        `${en ? "- **Description**:" : "- **Descrição**:"} ${frame.description.trim()}`
      );
    }
    if (frame.notes.trim()) {
      lines.push(
        `${en ? "- **Notes**:" : "- **Observações**:"} ${frame.notes.trim()}`
      );
    }
    lines.push(
      `- **${en ? "File" : "Arquivo"}**: \`${relPath}\` (${dims.width}×${dims.height})`,
      ""
    );
  });

  return lines.join("\n");
}

export function buildInstructionsTextPreview(
  input: ContextPreviewInput
): string {
  const en = input.language === "en-US";
  const title =
    input.title.trim() || (en ? "AI Visual Context" : "Contexto Visual para IA");
  const lines: string[] = [
    title,
    "=".repeat(Math.max(12, Math.min(72, title.length))),
    "",
  ];

  if (input.objective.trim()) {
    lines.push(en ? "OBJECTIVE:" : "OBJETIVO:", input.objective.trim(), "");
  }
  if (input.generalDescription.trim()) {
    lines.push(
      en ? "CONTEXT:" : "CONTEXTO GERAL:",
      input.generalDescription.trim(),
      ""
    );
  }
  if (input.instructions.trim()) {
    lines.push(
      en ? "INSTRUCTIONS:" : "INSTRUÇÕES PARA A IA:",
      input.instructions.trim(),
      ""
    );
  }
  if (input.additionalInfo.trim()) {
    lines.push(
      en ? "ADDITIONAL INFORMATION:" : "INFORMAÇÕES COMPLEMENTARES:",
      input.additionalInfo.trim(),
      ""
    );
  }

  lines.push(
    en
      ? "ATTACHED FRAMES (CHRONOLOGICAL ORDER):"
      : "FRAMES ANEXADOS (ORDEM CRONOLÓGICA):"
  );

  input.frames.forEach((frame, i) => {
    const idx = i + 1;
    const fileName = `frame_${String(idx).padStart(3, "0")}_${formatTsSlug(frame.timestampSeconds)}.${input.outputFormat}`;
    const ts = formatTimestamp(frame.timestampSeconds);
    const marker = frame.important
      ? en
        ? " [IMPORTANT]"
        : " [IMPORTANTE]"
      : "";
    let line = `${String(idx).padStart(2, "0")}. ${fileName} (${ts})${marker}`;
    if (frame.description.trim()) {
      line += ` — ${frame.description.trim()}`;
    }
    if (frame.notes.trim()) {
      line += ` | ${frame.notes.trim()}`;
    }
    lines.push(line);
  });

  return lines.join("\n");
}

export function buildManifestJsonPreview(input: ContextPreviewInput): string {
  const manifest = {
    schemaVersion: "1.0",
    generator: "ExtraiFrame",
    language: input.language,
    templateId: input.templateId,
    title: input.title.trim(),
    objective: input.objective.trim(),
    generalDescription: input.generalDescription.trim(),
    instructions: input.instructions.trim(),
    additionalInfo: input.additionalInfo.trim(),
    video: {
      fileName: input.video.fileName,
      extension: input.video.extension,
      fileSizeBytes: input.video.fileSizeBytes,
      durationSeconds: input.video.durationSeconds,
      durationFormatted: formatTimestamp(input.video.durationSeconds),
      width: input.video.width,
      height: input.video.height,
      fps: input.video.fps,
      codec: input.video.codec,
      formatName: input.video.formatName,
    },
    exportSettings: {
      resolution: input.resolution,
      outputFormat: input.outputFormat,
      quality: input.quality,
      totalFrames: input.frames.length,
    },
    frames: input.frames.map((frame, i) => {
      const idx = i + 1;
      const fileName = `frame_${String(idx).padStart(3, "0")}_${formatTsSlug(frame.timestampSeconds)}.${input.outputFormat}`;
      const dims = computeExportDimensions(
        frame.width,
        frame.height,
        input.resolution
      );
      return {
        index: idx,
        fileName,
        relativePath: `frames/${fileName}`,
        timestampSeconds: Math.round(frame.timestampSeconds * 1000) / 1000,
        timestampFormatted: formatTimestamp(frame.timestampSeconds),
        width: dims.width,
        height: dims.height,
        source: frame.source,
        important: frame.important,
        description: frame.description.trim(),
        notes: frame.notes.trim(),
        ...(frame.changeReason ? { changeReason: frame.changeReason } : {}),
      };
    }),
  };

  return JSON.stringify(manifest, null, 2);
}
