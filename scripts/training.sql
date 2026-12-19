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