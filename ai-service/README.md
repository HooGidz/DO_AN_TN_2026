# AI service database and Qdrant setup

## PostgreSQL

The service reads PostgreSQL settings from the repository root `.env`, then
overrides them with values in `ai-service/.env`. Configure `DATABASE_URL` or
`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`.

Apply `sql/001_chatbot_responses_composite_key.sql` to migrate
`public.tbl_chatbotresponses` to the `(intent_key, language_code)` primary key.
Run the integration check from this directory after applying the schema:

```powershell
python scripts/test_postgres_integration.py
```

The script creates temporary context, template, and analytics rows, verifies
them, then removes those rows.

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

Intent keyword maps are maintained separately in
`agents/vi_intents.json` and `agents/en_intents.json`.
