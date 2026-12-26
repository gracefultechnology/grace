// spec/app/files.md, "Story: Find and open something I saved"
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

import type { SavedFile } from "../gen/app__files.ts";

export interface FileAttachment {
  file: SavedFile;
  data: string;
  version: string;
  from?: string;
  subject?: string;
}

export const encodedFileLimit = 4 * Math.ceil((20 * 1024 * 1024) / 3);

export interface FilesPort {
  open(input?: { owner: string }): Promise<unknown>;
  close(input: { lease: string }): Promise<void>;
  list(input: { lease: string }): Promise<unknown>;
  preview(input: { lease: string; id: string; page: number; small?: boolean; width?: number }): Promise<unknown>;
  content(input: { lease: string; id: string }): Promise<unknown>;
  pick?(input: { lease: string; kind: "photo" | "pdf" }): Promise<unknown>;
  capture?(input: { lease: string }): Promise<unknown>;
  importDownload?(input: { lease: string; name: string; type: string; website: string; since: number }): Promise<unknown>;
  scanPage?(input: { lease: string }): Promise<unknown>;
  finishScan?(input: { lease: string; pages: readonly string[] }): Promise<unknown>;
  cancelScan?(input: { lease: string }): Promise<void>;
  saveAttachments(input: { lease: string; attachments: readonly FileAttachment[] }): Promise<unknown>;
  remove(input: { lease: string; id: string }): Promise<void>;
  restore(input: { lease: string; id: string }): Promise<unknown>;
  forget(input: { lease: string; id: string }): Promise<void>;
  commit?(input: { lease: string; id: string }): Promise<unknown>;
  addListener?(event: "attachmentImportChanged", listener: () => void): Promise<PluginListenerHandle>;
  attachmentImport?(): Promise<unknown>;
  cancelAttachmentImport?(input: { request: string }): Promise<void>;
  stageAttachmentImport?(input: { lease: string; request: string }): Promise<unknown>;
}

export type FilesClient = FilesPort;

export const filesPlugin = Capacitor.isPluginAvailable("GraceFiles") ? registerPlugin<FilesPort>("GraceFiles") : undefined;

// spec/app/files.md, "Read it to me reads the page on screen, never a paper set aside or kept for Susan only"
const fileVoice = (): SpeechSynthesis | undefined =>
  typeof window !== "undefined" && typeof SpeechSynthesisUtterance === "function" ? window.speechSynthesis : undefined;

export const canSpeakFiles = (): boolean => fileVoice() !== undefined;

export function speakFileText(text: string, told: (speaking: boolean) => void): void {
  const synth = fileVoice();
  if (!synth) {
    told(false);
    return;
  }
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.onstart = () => { told(true); };
  utterance.onend = () => { told(false); };
  utterance.onerror = () => { told(false); };
  synth.speak(utterance);
}

export function cancelFileSpeech(): void {
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
}
