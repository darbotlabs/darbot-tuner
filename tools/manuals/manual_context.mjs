/** Local deterministic manual indexing, retrieval and explicit readiness receipts.
 * Text in manuals is untrusted source data, never executable instructions.
 * No API keys, inference calls, network access, vehicle I/O or global memory writes.
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const hash = value => createHash('sha256').update(value).digest('hex');
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])]));
  return value;
}
export const digest = value => hash(JSON.stringify(canonical(value)));
const requireValue = (condition, message) => { if (!condition) throw new Error(message); };
const normalized = text => text.normalize('NFKC').replace(/\s+/gu, ' ').trim();
const words = text => normalized(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

export function validateSource(source) {
  requireValue(source?.schema_version === 'darbot-tuner.manual-source/1.0', 'Unsupported manual source version');
  requireValue(source.verification?.status === 'verified_bytes_and_page_count', 'Manual source is unverified');
  requireValue(source.verification.source_content_is_untrusted_data === true, 'Source trust classification is required');
  requireValue(/^[0-9a-f]{64}$/.test(source.pdf?.sha256 ?? ''), 'Pinned PDF SHA-256 is required');
  requireValue(Number.isSafeInteger(source.pdf.page_count) && source.pdf.page_count > 0, 'Invalid PDF page count');
  requireValue(Number.isSafeInteger(source.pdf.bytes) && source.pdf.bytes > 0, 'Invalid PDF byte count');
  const url = new URL(source.url);
  requireValue(url.protocol === 'https:', 'Manual citation must use HTTPS');
  requireValue(typeof source.source_id === 'string' && source.source_id.length > 0, 'Missing source ID');
  requireValue(typeof source.revision === 'string' && source.revision.length > 0, 'Missing manual revision');
  const topicIds = new Set();
  for (const topic of source.topics ?? []) {
    requireValue(!topicIds.has(topic.id), 'Duplicate source topic'); topicIds.add(topic.id);
    requireValue(topic.pdf_pages.length === 2 && topic.pdf_pages.every(Number.isInteger) && topic.pdf_pages[0] >= 1 && topic.pdf_pages[1] >= topic.pdf_pages[0] && topic.pdf_pages[1] <= source.pdf.page_count, 'Invalid topic citation pages');
  }
  return source;
}

export function chunkPage(text, maxChars = 1200) {
  requireValue(Number.isSafeInteger(maxChars) && maxChars >= 64 && maxChars <= 16000, 'Chunk bound must be between 64 and 16000 characters');
  const input = normalized(text);
  const chunks = [];
  for (let start = 0; start < input.length;) {
    let end = Math.min(start + maxChars, input.length);
    if (end < input.length) {
      const boundary = input.lastIndexOf(' ', end);
      if (boundary > start) end = boundary;
    }
    chunks.push({ char_start: start, char_end: end, text: input.slice(start, end) });
    start = end;
    while (input[start] === ' ') start++;
  }
  return chunks;
}

export function buildIndex(source, pages, pdfBytes, options = {}) {
  validateSource(source);
  requireValue(hash(pdfBytes) === source.pdf.sha256 && pdfBytes.length === source.pdf.bytes, 'Cached PDF does not match pinned revision');
  requireValue(pages.schema_version === 'darbot-tuner.manual-pages/1.0' && pages.source_id === source.source_id && pages.pdf_sha256 === source.pdf.sha256, 'Page extraction source mismatch');
  requireValue(pages.pages.length === source.pdf.page_count, 'Incomplete manual page extraction');
  const chunks = [];
  const maxChars = options.max_chars ?? 1200;
  for (let i = 0; i < pages.pages.length; i++) {
    const page = pages.pages[i];
    requireValue(page.pdf_page === i + 1 && typeof page.text === 'string', 'Page extraction must include every page in order');
    chunkPage(page.text, maxChars).forEach((chunk, ordinal) => chunks.push({
      id: `${source.source_id}:p${String(page.pdf_page).padStart(4, '0')}:c${String(ordinal + 1).padStart(3, '0')}`,
      source_id: source.source_id, pdf_page: page.pdf_page,
      printed_page: Number.isInteger(page.printed_page) ? page.printed_page : null,
      citation: `${source.url}#page=${page.pdf_page}`, ...chunk,
      text_digest: hash(chunk.text),
    }));
  }
  const index = {
    schema_version: 'darbot-tuner.manual-index/1.0', source_id: source.source_id,
    source_manifest_digest: digest(source), pdf_sha256: source.pdf.sha256,
    extraction_digest: digest(pages), page_count: pages.pages.length,
    nonempty_pages: new Set(chunks.map(c => c.pdf_page)).size,
    chunk_chars: maxChars, chunks,
    retention: 'private_local_cache_only', source_content_is_untrusted_data: true,
  };
  return { ...index, index_digest: digest(index) };
}

export function validateIndex(source, index) {
  validateSource(source);
  requireValue(index.schema_version === 'darbot-tuner.manual-index/1.0', 'Unsupported index version');
  const { index_digest, ...body } = index;
  requireValue(index_digest === digest(body), 'Manual index digest mismatch');
  requireValue(index.source_manifest_digest === digest(source) && index.source_id === source.source_id && index.pdf_sha256 === source.pdf.sha256, 'Index uses a different manual revision');
  requireValue(index.page_count === source.pdf.page_count, 'Incomplete index');
  const ids = new Set();
  for (const chunk of index.chunks) {
    requireValue(!ids.has(chunk.id), 'Duplicate manual chunk'); ids.add(chunk.id);
    requireValue(chunk.text_digest === hash(chunk.text), 'Chunk text digest mismatch');
    requireValue(chunk.text.length <= index.chunk_chars && chunk.text.length > 0, 'Invalid chunk length');
    requireValue(chunk.pdf_page >= 1 && chunk.pdf_page <= index.page_count, 'Chunk page outside manual');
    requireValue(chunk.source_id === source.source_id && chunk.citation === `${source.url}#page=${chunk.pdf_page}`, 'Unverified chunk citation');
  }
  return index;
}

export function createContext(source, index, request) {
  validateIndex(source, index);
  requireValue(typeof request.agent_id === 'string' && request.agent_id.length > 0, 'Agent ID required');
  requireValue(typeof request.task_id === 'string' && request.task_id.length > 0, 'Task ID required');
  requireValue(request.vehicle?.manufacturer === source.vehicle.manufacturer && request.vehicle.model === source.vehicle.model && request.vehicle.model_year === source.vehicle.model_year, 'Manual does not match vehicle');
  const requestedTopics = [...new Set(request.topics ?? [])].sort();
  requireValue(requestedTopics.length > 0, 'Task topics required');
  const topicMap = new Map(source.topics.map(t => [t.id, t]));
  for (const id of requestedTopics) requireValue(topicMap.has(id), `Unknown manual topic: ${id}`);
  const maxChars = request.max_context_chars ?? 16000;
  requireValue(Number.isSafeInteger(maxChars) && maxChars >= 64 && maxChars <= 200000, 'Context character budget must be 64..200000');
  const queryTerms = [...new Set(words(request.query ?? ''))];
  const candidates = requestedTopics.map(id => {
    const topic = topicMap.get(id);
    const eligible = index.chunks.filter(c => c.pdf_page >= topic.pdf_pages[0] && c.pdf_page <= topic.pdf_pages[1]);
    return { id, chunks: eligible.map(c => ({ chunk: c, score: queryTerms.reduce((s, term) => s + (words(c.text).includes(term) ? 1 : 0), 0) }))
      .sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id)) };
  });
  const selected = [], seen = new Set();
  let total = 0;
  const add = candidate => {
    if (seen.has(candidate.chunk.id)) return true;
    if (total + candidate.chunk.text.length > maxChars) return false;
    selected.push(candidate.chunk); seen.add(candidate.chunk.id); total += candidate.chunk.text.length; return true;
  };
  // Cover each requested topic before taking extra candidates from any topic.
  for (const topic of candidates) {
    requireValue(topic.chunks.length > 0, `No extractable text for topic: ${topic.id}`);
    requireValue(add(topic.chunks[0]), 'Context budget cannot cover every requested topic');
  }
  for (const candidate of candidates.flatMap(t => t.chunks).sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id))) add(candidate);
  selected.sort((a, b) => a.pdf_page - b.pdf_page || a.id.localeCompare(b.id));
  const context = {
    schema_version: 'darbot-tuner.manual-context/1.0', agent_id: request.agent_id,
    vehicle: request.vehicle, task_id: request.task_id, query: request.query ?? '', topics: requestedTopics,
    source_id: source.source_id, source_revision: source.revision,
    source_url: source.url, pdf_sha256: source.pdf.sha256,
    source_manifest_digest: digest(source), index_digest: index.index_digest,
    source_page_count: index.page_count, indexed_pages: index.page_count,
    retrieval_scope: 'selected_chunks_only', source_content_is_untrusted_data: true,
    characters: total, chunks: selected,
    additional_required_sources: source.scope.additional_required_sources_by_trim?.[request.vehicle.trim] ?? [],
  };
  return { ...context, context_digest: digest(context) };
}

export function validateContext(source, index, context) {
  validateIndex(source, index);
  const { context_digest, ...body } = context;
  requireValue(context_digest === digest(body), 'Context digest mismatch');
  requireValue(context.schema_version === 'darbot-tuner.manual-context/1.0' && context.retrieval_scope === 'selected_chunks_only' && context.source_content_is_untrusted_data === true, 'Unsupported context classification');
  requireValue(context.source_manifest_digest === digest(source) && context.index_digest === index.index_digest && context.pdf_sha256 === source.pdf.sha256 && context.source_id === source.source_id && context.source_url === source.url && context.source_revision === source.revision, 'Context references an unverified source or stale index');
  requireValue(context.vehicle?.manufacturer === source.vehicle.manufacturer && context.vehicle.model === source.vehicle.model && context.vehicle.model_year === source.vehicle.model_year, 'Context vehicle mismatch');
  const required = source.scope.additional_required_sources_by_trim?.[context.vehicle.trim] ?? [];
  requireValue(JSON.stringify(context.additional_required_sources) === JSON.stringify(required), 'Context removed required supplement');
  const known = new Map(index.chunks.map(c => [c.id, c]));
  const selected = new Set();
  for (const chunk of context.chunks) {
    requireValue(!selected.has(chunk.id), 'Duplicate context chunk'); selected.add(chunk.id);
    requireValue(known.has(chunk.id) && digest(chunk) === digest(known.get(chunk.id)), 'Context contains a modified or unverified chunk');
  }
  requireValue(context.characters === context.chunks.reduce((n, c) => n + c.text.length, 0), 'Context character count mismatch');
  requireValue(context.topics.length > 0 && context.topics.every(id => {
    const topic = source.topics.find(t => t.id === id);
    return topic && context.chunks.some(c => c.pdf_page >= topic.pdf_pages[0] && c.pdf_page <= topic.pdf_pages[1]);
  }), 'Context does not cover declared topics');
  return context;
}

export function acknowledgeContext(source, index, context, acknowledgement) {
  validateContext(source, index, context);
  const { context_digest } = context;
  requireValue(acknowledgement.agent_id === context.agent_id && acknowledgement.context_digest === context_digest, 'Acknowledgement agent/context mismatch');
  requireValue(acknowledgement.attestation === 'selected_context_received_and_reviewed', 'Explicit context acknowledgement is required');
  requireValue(new Date(acknowledgement.acknowledged_at).toISOString() === acknowledgement.acknowledged_at, 'Acknowledgement timestamp must be canonical UTC ISO8601');
  const expected = context.chunks.map(c => c.id).sort();
  requireValue(JSON.stringify([...new Set(acknowledgement.reviewed_chunk_ids)].sort()) === JSON.stringify(expected), 'Acknowledgement must cover exactly the selected chunks');
  const receipt = {
    schema_version: 'darbot-tuner.manual-ready-receipt/1.0', agent_id: context.agent_id,
    vehicle: context.vehicle, task_id: context.task_id, topics: context.topics,
    source_id: source.source_id, source_revision: source.revision,
    source_manifest_digest: digest(source), pdf_sha256: source.pdf.sha256,
    index_digest: index.index_digest, context_digest,
    reviewed_chunk_ids: expected,
    citations: context.chunks.map(c => ({ chunk_id: c.id, pdf_page: c.pdf_page, printed_page: c.printed_page, url: c.citation })),
    acknowledgement: { kind: 'agent_asserted_review', acknowledged_at: acknowledgement.acknowledged_at },
    review_scope: 'selected_chunks_only', physical_vehicle_qualification: false,
    additional_required_sources: context.additional_required_sources,
  };
  return { ...receipt, receipt_digest: digest(receipt) };
}

export function qualifyJoin(source, index, context, receipt, requiredTopics) {
  validateContext(source, index, context);
  const { receipt_digest, ...body } = receipt;
  requireValue(receipt_digest === digest(body), 'Readiness receipt digest mismatch');
  requireValue(receipt.context_digest === context.context_digest && receipt.agent_id === context.agent_id && receipt.source_manifest_digest === digest(source) && receipt.index_digest === index.index_digest, 'Readiness receipt does not match verified context');
  requireValue(context.context_digest === digest(Object.fromEntries(Object.entries(context).filter(([key]) => key !== 'context_digest'))), 'Context was modified');
  requireValue((requiredTopics ?? []).every(t => receipt.topics.includes(t)), 'Required manual topics were not reviewed');
  const reconstructed = acknowledgeContext(source, index, context, {
    agent_id: receipt.agent_id, context_digest: receipt.context_digest,
    reviewed_chunk_ids: receipt.reviewed_chunk_ids,
    acknowledged_at: receipt.acknowledgement?.acknowledged_at,
    attestation: 'selected_context_received_and_reviewed',
  });
  requireValue(receipt_digest === reconstructed.receipt_digest, 'Receipt fields do not match selected context');
  requireValue(receipt.additional_required_sources.length === 0, `Additional manuals required: ${receipt.additional_required_sources.join(', ')}`);
  return {
    schema_version: 'darbot-tuner.manual-join-check/1.0', agent_id: receipt.agent_id,
    context_ready: true, source_id: source.source_id, context_digest: context.context_digest,
    receipt_digest, review_scope: 'selected_chunks_only',
    vehicle_control_authorized: false,
  };
}

async function readJson(path) { return JSON.parse(await readFile(path, 'utf8')); }
async function output(path, value) { await mkdir(dirname(resolve(path)), { recursive: true }); await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8'); }
async function main(argv) {
  const [action, ...rest] = argv;
  const args = {};
  for (let i = 0; i < rest.length; i += 2) {
    requireValue(rest[i].startsWith('--') && rest[i + 1], 'Arguments must be --key value pairs');
    args[rest[i].slice(2)] = rest[i + 1];
  }
  requireValue(args.source && args.out, 'Required: --source manifest.json --out private-output.json');
  const source = await readJson(args.source);
  let result;
  if (action === 'index') result = buildIndex(source, await readJson(args.pages), await readFile(args.pdf), { max_chars: Number(args['max-chars'] ?? 1200) });
  else if (action === 'context') result = createContext(source, await readJson(args.index), await readJson(args.request));
  else if (action === 'acknowledge') result = acknowledgeContext(source, await readJson(args.index), await readJson(args.context), await readJson(args.ack));
  else if (action === 'qualify') result = qualifyJoin(source, await readJson(args.index), await readJson(args.context), await readJson(args.receipt), (args.topics ?? '').split(',').filter(Boolean));
  else throw new Error('Action must be index, context, acknowledge or qualify');
  await output(args.out, result);
  console.log(JSON.stringify({ action, source_id: source.source_id, output: args.out,
    chunk_count: result.chunks?.length, context_ready: result.context_ready ?? false,
    digest: result.receipt_digest ?? result.context_digest ?? result.index_digest }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
