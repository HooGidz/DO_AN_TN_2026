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

## Qdrant skincare retrieval

Install the service requirements and configure these environment variables in
either `.env` file:

- `QDRANT_URL`: Qdrant server URL.
- `QDRANT_API_KEY`: optional API key for authenticated Qdrant deployments.
- `QDRANT_COLLECTION`: existing collection containing skincare/product vectors.
- `QDRANT_EMBEDDING_MODEL`: optional FastEmbed model; defaults to
  `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (384 dimensions,
  multilingual).
- `QDRANT_TIMEOUT_SECONDS`: optional request timeout; defaults to `5`.

The collection must use vectors produced by the configured embedding model and
its dimension. Store product fields such as `name`, `description`, and
`ingredients` in each point's payload for useful generated responses.
`PRODUCT.SEARCH` and `SKINCARE.ADVICE` query Qdrant first; if Qdrant is
unconfigured, unavailable, or returns no points, the existing backend catalog
search remains the fallback.

Intent keyword maps are maintained separately in
`agents/vi_intents.json` and `agents/en_intents.json`.
