import type { ProcessingEngine } from "@/engine/ProcessingEngine";
import { TauriProcessingEngine } from "@/engine/TauriProcessingEngine";

export type { ProcessingEngine } from "@/engine/ProcessingEngine";
export * from "@/engine/types";
export { getRuntimeKind, isTauriRuntime } from "@/engine/environment";

export const processingEngine: ProcessingEngine = new TauriProcessingEngine();
