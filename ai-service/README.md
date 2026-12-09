# AI service database and Qdrant setup

## PostgreSQL

The service reads PostgreSQL settings from the repository root `.env`, then
overrides them with values in `ai-service/.env`. Configure `DATABASE_URL` or
`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`.

The confirmed schema keeps `public.tbl_chatbotresponses.intent_key` as its
primary key. Do not run
`sql/001_chatbot_responses_composite_key.sql` as part of this setup: it changes
that key to `(intent_key, language_code)` and is outside the approved schema.
Run the integration check only against a dedicated test database explicitly
configured through `CHATBOT_TEST_DATABASE_URL`:

```powershell
python scripts/test_postgres_integration.py
```

The script validates its target before connecting, creates temporary context,
template, and analytics rows, verifies them, then removes those rows. Without
the explicit test URL, it makes no connection attempt.

## Chat request security and limits

`POST /api/chatbot/chat` requires a valid Bearer JWT for an active account.
Express derives the user identity from that account record and forwards it to
FastAPI with `X-Chatbot-Internal-Secret`; identity fields in the request body
are not trusted. Keep the internal secret in runtime environment configuration
only. Express authenticates before parsing the chatbot JSON body, and both
services enforce a 100 KiB request-body limit and a 10,000-character message
limit. Client session IDs are limited to 200 characters.

The Express proxy times out after 15 seconds and aborts its upstream request
when the client disconnects. PostgreSQL connection acquisition is bounded
(8 seconds in Express; 5 seconds in the AI service); the AI-service query
timeout remains 15 seconds. AI-service shutdown closes the PostgreSQL pool and
Qdrant client, and per-request Groq clients are closed after use.

Run PostgreSQL integration tests only with `CHATBOT_TEST_DATABASE_URL` pointed
at a dedicated test database named `g32_test_<name>`. The harness does not fall
back to `.env`; without that explicit URL, live integration is waived.

## Vietnamese skincare knowledge and Qdrant

The curated corpus is in `knowledge_base/documents/seed_documents.json`.
Documents are source-checked summaries, not clinician-reviewed medical
guidance. The loader accepts `source_verified` documents only in `local` and
`test`; `production` accepts only `clinically_reviewed` documents. Each source
must use HTTPS and an allowlisted medical/dermatology domain.

Install the exact new Qdrant/embedding dependencies listed in
`requirements.txt` using the project's normal dependency workflow; the
targeted install command is:

```powershell
python -m pip install qdrant-client==1.20.0 fastembed==0.9.1
```

Do not overwrite an existing `.env`; merge the local values from
`.env.example` manually and configure:

- `QDRANT_ENVIRONMENT`: `local`, `test`, or `production`; required.
- `QDRANT_URL`: explicit Qdrant HTTP(S) URL; required. Local collection
  creation is restricted to loopback URLs.
- `QDRANT_API_KEY`: optional for authenticated Qdrant deployments.
- `QDRANT_COLLECTION`: dedicated skincare collection; required.
- `QDRANT_EMBEDDING_MODEL`: FastEmbed model used for both indexing and query.
  The current model is multilingual MiniLM with 384 dimensions and a 128-token
  input limit; the chunker is intentionally conservative.
- `QDRANT_TIMEOUT_SECONDS`: request timeout, default `5`.
- `QDRANT_MIN_RELEVANCE_SCORE`: provisional cosine-score floor, default `0.45`.
  This value is not calibrated; evaluate it with labeled Vietnamese queries
  before production.

Validate and preview the documents without connecting to Qdrant:

```powershell
python -m tools.knowledge_ingestion
```

Ingest to an already-existing collection only after explicitly configuring a
verified local/test environment:

```powershell
python -m tools.knowledge_ingestion --apply
```

Create a missing collection only on loopback local/test Qdrant, with explicit
confirmation:

```powershell
python -m tools.knowledge_ingestion --apply --create-local-collection
```

Production ingestion is disabled unless `--confirm-production-write` is
explicitly supplied, the collection already exists, and every document has
`clinically_reviewed` status. This project has not performed that production
verification.

The ingestion pipeline validates UTF-8 content, required metadata, review
status and trusted sources; cleans and sentence-aware chunks documents; embeds
documents using FastEmbed's `embed()`; and performs deterministic Qdrant
upserts. Query retrieval uses `query_embed()`, checks the collection's 384-D
cosine configuration, filters Vietnamese active reviewed points, and rejects
missing content or unverified sources. Existing points are not deleted:
superseded trailing chunks of an updated document are marked inactive.

Only skincare intents use `search_skincare_knowledge`. Product, price, stock,
service and order data remain sourced from the existing business backend.
When retrieval fails or yields no sufficiently relevant, sourced documents,
the chatbot does not ask Groq to invent skincare advice.

Product search keeps using the backend's `GET /api/products` contract. Category,
brand and skin-type values are resolved against backend filter options before
being sent; price bounds are also checked against returned product prices.
Ingredient, concern and function criteria are matched only against product
fields returned by the backend and complete pagination. Exclusion requests are
clarified rather than treated as verified because the catalog does not declare
those fields complete. Product search, product detail and recommendations
remain separate actions.

## Response generation

Product, service, order, and FAQ responses use validated backend data or the
existing verified FAQ templates; they do not ask Groq to create those facts.
Product comparisons display only fields returned by the backend and mark
missing fields rather than ranking product quality.

Skincare synthesis uses only retrieved chunks that meet the configured
relevance threshold, have an allowed review status, and carry a valid source
from the trusted HTTPS domain allowlist. Citations are deduplicated and come
only from that metadata. If evidence is invalid or unavailable, the response
uses a deterministic fallback without calling Groq.

Groq requests have an 8-second timeout and automatic retries disabled.
Greeting replies are deterministic, and generic conversation prompts do not
include stored chat history; known contact, address, and order identifiers are
redacted from prompts. No backend, Qdrant, or Groq live integration is implied
by unit-test results.

Intent keyword maps are maintained separately in
`agents/vi_intents.json` and `agents/en_intents.json`.

## G9 offline evaluation

Run the deterministic chatbot evaluation from `ai-service` without enabling
live integrations:

```powershell
$env:PYTHON_DOTENV_DISABLED = "1"
$env:GROQ_API_KEY = ""
python -m unittest discover -s . -p "test_*.py"
python -m evaluation.run_g9_evaluation
```

The evaluator uses only the checked-in intent taxonomy, skincare corpus
metadata, and explicitly synthetic product fixtures. It does not call Groq,
PostgreSQL, Qdrant, or the business backend. Its search metrics do not
represent the live HOOGI catalog, and it cannot measure Qdrant retrieval or
Express/FastAPI end-to-end behavior. Keep the legacy live diagnostic and
pipeline scripts disabled unless using an explicitly approved test environment.
