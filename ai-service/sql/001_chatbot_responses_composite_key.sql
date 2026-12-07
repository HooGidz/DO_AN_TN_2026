CREATE TABLE IF NOT EXISTS public.tbl_chatbotresponses (
    intent_key TEXT NOT NULL,
    language_code VARCHAR(5) NOT NULL DEFAULT 'vi',
    template_text TEXT NOT NULL,
    CONSTRAINT tbl_chatbotresponses_pkey
        PRIMARY KEY (intent_key, language_code)
);

DO $$
DECLARE
    current_pk_name TEXT;
    current_pk_columns TEXT[];
BEGIN
    SELECT
        constraint_info.conname,
        ARRAY(
            SELECT attribute_info.attname
            FROM unnest(constraint_info.conkey) WITH ORDINALITY AS key_column(attnum, ordinal)
            JOIN pg_attribute AS attribute_info
              ON attribute_info.attrelid = constraint_info.conrelid
             AND attribute_info.attnum = key_column.attnum
            ORDER BY key_column.ordinal
        )
    INTO current_pk_name, current_pk_columns
    FROM pg_constraint AS constraint_info
    WHERE constraint_info.conrelid = 'public.tbl_chatbotresponses'::regclass
      AND constraint_info.contype = 'p';

    IF current_pk_columns IS DISTINCT FROM ARRAY['intent_key', 'language_code']::TEXT[] THEN
        IF current_pk_name IS NOT NULL THEN
            EXECUTE format(
                'ALTER TABLE public.tbl_chatbotresponses DROP CONSTRAINT %I',
                current_pk_name
            );
        END IF;

        ALTER TABLE public.tbl_chatbotresponses
            ADD CONSTRAINT tbl_chatbotresponses_pkey
            PRIMARY KEY (intent_key, language_code);
    END IF;
END
$$;
