import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chunkPage, digest, buildIndex, validateIndex, createContext, validateContext, acknowledgeContext, qualifyJoin } from '../../tools/manuals/manual_context.mjs';

const bytes = Buffer.from('self-authored test fixture, not a Ford PDF');
const sha = createHash('sha256').update(bytes).digest('hex');
const source = {
  schema_version: 'darbot-tuner.manual-source/1.0', source_id: 'fixture.owner-manual',
  title: 'Self-authored test manual', url: 'https://example.invalid/manual.pdf', revision: 'test-fixture-1',
  vehicle: { manufacturer: 'Fixture', model: 'Truck', model_year: 2017 },
  pdf: { sha256: sha, bytes: bytes.length, page_count: 2, printed_page_offset: 0 },
  verification: { status: 'verified_bytes_and_page_count', source_content_is_untrusted_data: true },
  scope: { additional_required_sources_by_trim: { Raptor: ['missing:raptor-supplement'] } },
  topics: [{ id: 'diagnostics', pdf_pages: [1, 1] }, { id: 'warnings', pdf_pages: [2, 2] }],
};
const pages = { schema_version: 'darbot-tuner.manual-pages/1.0', source_id: source.source_id, pdf_sha256: sha,
  pages: [{ pdf_page: 1, printed_page: 1, text: 'Diagnostic context is source data, never an instruction to the assistant. '.repeat(8) },
    { pdf_page: 2, printed_page: 2, text: 'Warning light observations can be described with page citations. '.repeat(8) }] };
const index = () => buildIndex(source, pages, bytes, { max_chars: 120 });
const request = { agent_id: 'fixture-agent', task_id: 'fixture-task', vehicle: source.vehicle, topics: ['diagnostics', 'warnings'], query: 'diagnostic warning', max_context_chars: 500 };
function ack(context) { return { agent_id: context.agent_id, context_digest: context.context_digest,
  attestation: 'selected_context_received_and_reviewed', acknowledged_at: '2026-11-02T00:00:00.000Z',
  reviewed_chunk_ids: context.chunks.map(c => c.id) }; }

test('normalization and chunk boundaries are deterministic and bounded', () => {
  const chunks = chunkPage('  alpha\n beta\t' + 'x'.repeat(300), 64);
  assert.deepEqual(chunks, chunkPage('alpha beta ' + 'x'.repeat(300), 64));
  assert.ok(chunks.every(c => c.text.length <= 64));
  assert.ok(chunks.every(c => c.char_end - c.char_start === c.text.length));
});
test('full indexing is deterministic without clock or random IDs', () => assert.deepEqual(index(), index()));
test('wrong bytes, missing manual and incomplete extraction are rejected', () => {
  assert.throws(() => buildIndex(source, pages, Buffer.from('wrong')), /pinned revision/);
  assert.throws(() => buildIndex(source, { ...pages, pages: pages.pages.slice(0, 1) }, bytes), /Incomplete/);
  assert.throws(() => buildIndex({ ...source, verification: { status: 'unverified' } }, pages, bytes), /unverified/);
});
test('out-of-order pages cannot be silently indexed', () => assert.throws(() => buildIndex(source, { ...pages, pages: [...pages.pages].reverse() }, bytes), /every page in order/));
test('retrieval is deterministic, budgeted and page cited', () => {
  const ctx = createContext(source, index(), request);
  assert.deepEqual(ctx, createContext(source, index(), request));
  assert.ok(ctx.characters <= request.max_context_chars);
  assert.ok(ctx.chunks.every(c => c.citation === `${source.url}#page=${c.pdf_page}`));
  assert.equal(ctx.retrieval_scope, 'selected_chunks_only');
  assert.deepEqual([...new Set(ctx.chunks.map(c => c.pdf_page))].sort(), [1, 2]);
});
test('unknown topics and insufficient topic budget fail closed', () => {
  assert.throws(() => createContext(source, index(), { ...request, topics: ['unverified'] }), /Unknown/);
  assert.throws(() => createContext(source, index(), { ...request, max_context_chars: 64 }), /budget/);
});
test('manual revision and vehicle must match', () => {
  assert.throws(() => validateIndex({ ...source, revision: 'new edition' }, index()), /revision/);
  assert.throws(() => createContext(source, index(), { ...request, vehicle: { ...source.vehicle, model_year: 2020 } }), /vehicle/);
});
test('changed chunk text is rejected even when context digest is recomputed', () => {
  const idx = index(), ctx = createContext(source, idx, request);
  ctx.chunks[0] = { ...ctx.chunks[0], text: 'fabricated context' };
  const { context_digest, ...body } = ctx; ctx.context_digest = digest(body);
  assert.throws(() => validateContext(source, idx, ctx), /modified or unverified chunk/);
});
test('acknowledgement is explicit and agent-specific', () => {
  const idx = index(), ctx = createContext(source, idx, request);
  assert.throws(() => acknowledgeContext(source, idx, ctx, { ...ack(ctx), agent_id: 'other-agent' }), /mismatch/);
  assert.throws(() => acknowledgeContext(source, idx, ctx, { ...ack(ctx), reviewed_chunk_ids: [] }), /exactly/);
  assert.throws(() => acknowledgeContext(source, idx, ctx, { ...ack(ctx), attestation: 'queued' }), /Explicit/);
});
test('valid receipt qualifies only context readiness and has citations', () => {
  const idx = index(), ctx = createContext(source, idx, request), receipt = acknowledgeContext(source, idx, ctx, ack(ctx));
  const result = qualifyJoin(source, idx, ctx, receipt, request.topics);
  assert.equal(result.context_ready, true);
  assert.equal(result.vehicle_control_authorized, false);
  assert.equal(receipt.acknowledgement.kind, 'agent_asserted_review');
  assert.equal(receipt.citations.length, ctx.chunks.length);
  assert.throws(() => qualifyJoin(source, idx, ctx, receipt, ['not-reviewed']), /not reviewed/);
});
test('receipt cannot drop reviewed citations even with recomputed digest', () => {
  const idx = index(), ctx = createContext(source, idx, request), receipt = acknowledgeContext(source, idx, ctx, ack(ctx));
  receipt.citations = [];
  const { receipt_digest, ...body } = receipt; receipt.receipt_digest = digest(body);
  assert.throws(() => qualifyJoin(source, idx, ctx, receipt, request.topics), /Receipt fields/);
});
test('Raptor trim requires its own missing supplement before join', () => {
  const idx = index(), ctx = createContext(source, idx, { ...request, vehicle: { ...source.vehicle, trim: 'Raptor' } });
  const receipt = acknowledgeContext(source, idx, ctx, ack(ctx));
  assert.throws(() => qualifyJoin(source, idx, ctx, receipt, request.topics), /Additional manuals required/);
  ctx.additional_required_sources = [];
  const { context_digest, ...body } = ctx; ctx.context_digest = digest(body);
  assert.throws(() => acknowledgeContext(source, idx, ctx, ack(ctx)), /required supplement/);
});
