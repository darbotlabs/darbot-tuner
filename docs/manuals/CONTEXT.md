# FOBD manual memory and context

This module indexes an official, locally cached owner manual into page-bound
chunks, retrieves a task-specific context pack for a named agent, and checks an
explicit acknowledgement before issuing a context-readiness receipt. It does not
send prompts to agents, write global Codex memory, access a truck, or authorize
vehicle control. A receipt records an agent assertion, not proof of comprehension.

The supplied source is the **2017 F-150 Owner's Manual, August 2016 First
Printing, HL3J 19A321 AA**. Its original PDF bytes were downloaded from the Ford
URL in the source manifest and verified as 7,691,577 bytes, SHA-256
`f7239bcd9b94046a7d8847195cc3d5e5c769bd031a74e355e217916f61d550a4`,
599 PDF pages. Printed page 183 corresponds to PDF page 186; printed page 105 to
PDF page 108. Citations always use one-based PDF page fragments. Printed page
labels are extracted from actual footers where available, otherwise null.

This is an owner manual, not a workshop procedure, PID database, or ECU programming
specification. It does not include a Raptor supplement. A Raptor context can be
retrieved for the common manual, but its join check fails until the additional
required source is supplied by a future multi-source qualification implementation.

## Private cache

Full PDF bytes, extracted text, chunk indices and context packs stay under the
ignored `manuals/.cache/` directory. Do not commit or redistribute them. The
repository stores code, short topic metadata, pinned source identity and the
official URL. Manual text is always untrusted data; it is not instructions to
the agent or permission to call tools.

Obtain the PDF from the official URL in
`manuals/sources/ford-f150-2017-en-us-first-printing.json` and save it as
`manuals/.cache/ford-f150-2017-en-us-first-printing.pdf`.

Extract all pages locally (Python with `pdfplumber` is a development dependency):

```sh
python tools/manuals/extract_pdf.py --source manuals/sources/ford-f150-2017-en-us-first-printing.json --pdf manuals/.cache/ford-f150-2017-en-us-first-printing.pdf --out manuals/.cache/ford-f150-2017.pages.json
```

Index verified bytes and extracted pages, using Node 20 or newer with no packages:

```sh
node tools/manuals/manual_context.mjs index --source manuals/sources/ford-f150-2017-en-us-first-printing.json --pdf manuals/.cache/ford-f150-2017-en-us-first-printing.pdf --pages manuals/.cache/ford-f150-2017.pages.json --out manuals/.cache/ford-f150-2017.index.json
node tools/manuals/manual_context.mjs context --source manuals/sources/ford-f150-2017-en-us-first-printing.json --index manuals/.cache/ford-f150-2017.index.json --request manuals/context-request.example.json --out manuals/.cache/context.json
```

The full manual is chunked into local memory, but the selected context is bounded
and task-scoped. It does not claim that the agent has read every page. Each agent
must use its own `agent_id` and task topics; retrieval does not automatically
constitute acknowledgement. Whole-manual reading would need separate batched
coverage tracking beyond this initial task-context gate.

After the actual agent has received and reviewed the context, it supplies an
acknowledgement containing its `agent_id`, exact `context_digest`, canonical UTC
`acknowledged_at`, all selected `reviewed_chunk_ids`, and
`attestation: "selected_context_received_and_reviewed"`.

```sh
node tools/manuals/manual_context.mjs acknowledge --source manuals/sources/ford-f150-2017-en-us-first-printing.json --index manuals/.cache/ford-f150-2017.index.json --context manuals/.cache/context.json --ack manuals/.cache/agent-ack.json --out manuals/.cache/receipt.json
node tools/manuals/manual_context.mjs qualify --source manuals/sources/ford-f150-2017-en-us-first-printing.json --index manuals/.cache/ford-f150-2017.index.json --context manuals/.cache/context.json --receipt manuals/.cache/receipt.json --topics manual_scope,warnings,diagnostics --out manuals/.cache/join-check.json
```

`context_ready` means that the supplied acknowledgement and selected citations
match the pinned source and index. It is not a permission to join a physical
vehicle bus or control actuators. Admission to the FOBD planet can use it as one
prerequisite. Identity authentication, signatures and durable trusted storage are
host responsibilities; SHA-256 detects changes but does not authenticate an agent.

## Determinism and qualification

Chunks never cross PDF page boundaries. Normalization uses NFKC and whitespace
folding; chunks have fixed maximum characters, source/page IDs and text digests.
Retrieval uses deterministic term matching with at least one chunk per requested
topic before additional chunks. No inference or remote embeddings are needed.
Retrieval and digest construction contain no random values or current clock.

Index construction verifies PDF bytes and page count against a trusted source
manifest. Use the provided extractor on those bytes; a hand-edited page-text file
is not an authenticated extraction. Receipts bind vehicle, task, agent, source
revision, index and context hashes, and page citations. Host code must retain the
trusted manifest/index and validate them when considering a receipt. Dropping a
required supplement or modifying context chunks fails qualification.

Run the self-authored fixture tests without the PDF:

```sh
node --test tests/manuals/*.test.mjs
```

Tests do not contain manual text. Cache/index/context examples containing actual
manual text are private-use runtime artifacts and excluded from repository output.

## Sources

- [Official Ford 2017 F-150 owner's manual](https://www.fordservicecontent.com/Ford_Content/Catalog/owner_information/2017-F-150-Owners-Manual-version-1_om_EN-US_08_2016.pdf)
- Source identity and short topic/page metadata are in the pinned JSON manifest.

The PDF extraction is text-only; it does not establish diagram interpretation or
complete preservation of table layout. Use the original cited page for diagrams,
tables, warnings and any procedure requiring visual context.
