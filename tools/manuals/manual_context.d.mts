/** Typed public contracts for the dependency-free manual_context.mjs module. */
export type Sha256 = string;
export interface VehicleIdentity { manufacturer: string; model: string; model_year: number; trim?: string }
export interface SourceManifest {
  schema_version: 'darbot-tuner.manual-source/1.0'; source_id: string; title: string;
  url: string; revision: string; vehicle: VehicleIdentity;
  pdf: { sha256: Sha256; bytes: number; page_count: number; printed_page_offset: number };
  verification: { status: 'verified_bytes_and_page_count'; source_content_is_untrusted_data: true };
  scope: { additional_required_sources_by_trim: Record<string, string[]> };
  topics: Array<{ id: string; pdf_pages: [number, number]; title?: string; printed_pages?: [number, number] }>;
}
export interface ManualPages {
  schema_version: 'darbot-tuner.manual-pages/1.0'; source_id: string; pdf_sha256: Sha256;
  pages: Array<{ pdf_page: number; printed_page?: number | null; text: string }>;
}
export interface Chunk {
  id: string; source_id: string; pdf_page: number; printed_page: number | null;
  citation: string; char_start: number; char_end: number; text: string; text_digest: Sha256;
}
export interface ManualIndex {
  schema_version: 'darbot-tuner.manual-index/1.0'; source_id: string;
  source_manifest_digest: Sha256; pdf_sha256: Sha256; extraction_digest: Sha256;
  page_count: number; nonempty_pages: number; chunk_chars: number; chunks: Chunk[];
  retention: 'private_local_cache_only'; source_content_is_untrusted_data: true; index_digest: Sha256;
}
export interface ContextRequest {
  agent_id: string; task_id: string; vehicle: VehicleIdentity; topics: string[];
  query?: string; max_context_chars?: number;
}
export interface ManualContext {
  schema_version: 'darbot-tuner.manual-context/1.0'; agent_id: string; task_id: string;
  vehicle: VehicleIdentity; topics: string[]; query: string; source_id: string;
  source_revision: string; source_url: string; pdf_sha256: Sha256;
  source_manifest_digest: Sha256; index_digest: Sha256; source_page_count: number; indexed_pages: number;
  retrieval_scope: 'selected_chunks_only'; source_content_is_untrusted_data: true;
  characters: number; chunks: Chunk[]; additional_required_sources: string[]; context_digest: Sha256;
}
export interface ContextAcknowledgement {
  agent_id: string; context_digest: Sha256; reviewed_chunk_ids: string[];
  acknowledged_at: string; attestation: 'selected_context_received_and_reviewed';
}
export interface ManualReadyReceipt {
  schema_version: 'darbot-tuner.manual-ready-receipt/1.0'; agent_id: string;
  vehicle: VehicleIdentity; task_id: string; topics: string[]; source_id: string; source_revision: string;
  source_manifest_digest: Sha256; pdf_sha256: Sha256; index_digest: Sha256; context_digest: Sha256;
  reviewed_chunk_ids: string[];
  citations: Array<{ chunk_id: string; pdf_page: number; printed_page: number | null; url: string }>;
  acknowledgement: { kind: 'agent_asserted_review'; acknowledged_at: string };
  review_scope: 'selected_chunks_only'; physical_vehicle_qualification: false;
  additional_required_sources: string[]; receipt_digest: Sha256;
}
export interface JoinCheck {
  schema_version: 'darbot-tuner.manual-join-check/1.0'; agent_id: string;
  context_ready: true; source_id: string; context_digest: Sha256; receipt_digest: Sha256;
  review_scope: 'selected_chunks_only'; vehicle_control_authorized: false;
}
export function digest(value: unknown): Sha256;
export function validateSource(source: SourceManifest): SourceManifest;
export function chunkPage(text: string, maxChars?: number): Array<{ char_start: number; char_end: number; text: string }>;
export function buildIndex(source: SourceManifest, pages: ManualPages, pdfBytes: Uint8Array, options?: { max_chars?: number }): ManualIndex;
export function validateIndex(source: SourceManifest, index: ManualIndex): ManualIndex;
export function createContext(source: SourceManifest, index: ManualIndex, request: ContextRequest): ManualContext;
export function validateContext(source: SourceManifest, index: ManualIndex, context: ManualContext): ManualContext;
export function acknowledgeContext(source: SourceManifest, index: ManualIndex, context: ManualContext, acknowledgement: ContextAcknowledgement): ManualReadyReceipt;
export function qualifyJoin(source: SourceManifest, index: ManualIndex, context: ManualContext, receipt: ManualReadyReceipt, requiredTopics: string[]): JoinCheck;
