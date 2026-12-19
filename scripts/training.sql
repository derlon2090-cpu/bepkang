CREATE TABLE IF NOT EXISTS reference_examples (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 competition text NOT NULL, category text NOT NULL,
 puzzle_pattern_description text NOT NULL, solving_strategy text NOT NULL,
 image_url text, thumbnail_base64 text, verified_steps_json jsonb NOT NULL,
 archetype varchar(64), structural_signature text, trap_warning text,
 image_hash varchar(64) UNIQUE, embedding jsonb,
 source_type varchar(32) NOT NULL DEFAULT 'OWNER_VERIFIED',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reference_examples_competition_idx ON reference_examples (competition);
CREATE INDEX IF NOT EXISTS reference_examples_category_idx ON reference_examples (category);
CREATE TABLE IF NOT EXISTS training_runs (
 day text PRIMARY KEY, status text NOT NULL, attempts integer NOT NULL DEFAULT 0,
 input_tokens integer NOT NULL DEFAULT 0, output_tokens integer NOT NULL DEFAULT 0,
 cost_micros integer NOT NULL DEFAULT 0, report jsonb NOT NULL DEFAULT '{}',
 benchmark integer, revision text
);
CREATE TABLE IF NOT EXISTS training_examples (
 hash text PRIMARY KEY, difficulty text NOT NULL CHECK(difficulty IN ('easy','medium','hard')),
 archetype text NOT NULL, task jsonb NOT NULL, solution jsonb NOT NULL,
 method text NOT NULL CHECK(method IN ('verified','reference','consensus')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS needs_review (
 hash text PRIMARY KEY, task jsonb NOT NULL, reason text NOT NULL,
 failures integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now(),
 resolved boolean NOT NULL DEFAULT false
);
