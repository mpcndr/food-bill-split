-- migrate:up

-- A saved bill. The whole bill is one JSON document (shared/src Bill); owner_id is copied out for lookups.
CREATE TABLE kt_bills (
  id          text PRIMARY KEY,
  owner_id    text,
  data        jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX kt_bills_owner ON kt_bills (owner_id);
CREATE INDEX kt_bills_members ON kt_bills USING gin ((data -> 'members'));

-- Nickname of a user (device or account).
CREATE TABLE kt_user_names (
  user_id     text PRIMARY KEY,
  name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- 6-letter invite code. One code per bill.
CREATE TABLE kt_invites (
  code        text PRIMARY KEY CHECK (code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  bill_id     text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Sign-in identity ("line:<sub>", "google:<sub>", "apple:<sub>") -> user id.
CREATE TABLE kt_account_links (
  identity    text PRIMARY KEY,
  user_id     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX kt_account_links_user ON kt_account_links (user_id);

-- How a user signed in last.
CREATE TABLE kt_profiles (
  user_id     text PRIMARY KEY,
  provider    text NOT NULL CHECK (provider IN ('line', 'google', 'apple')),
  name        text,
  picture     text,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Small shared documents. 'ocr_memory': corrected names and prices that OCR learned.
CREATE TABLE kt_app_state (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Google Vision calls per month ('YYYY-MM', Bangkok time), to stay inside the free tier.
CREATE TABLE kt_vision_usage (
  month       text PRIMARY KEY CHECK (month ~ '^\d{4}-\d{2}$'),
  count       integer NOT NULL DEFAULT 0 CHECK (count >= 0)
);

-- Stars and comments for นังหนู. Money in satang.
CREATE TABLE kt_feedback (
  id          bigserial PRIMARY KEY,
  user_id     text NOT NULL,
  bill_id     text,
  source      text NOT NULL CHECK (source IN ('tip-sheet', 'me')),
  stars       smallint CHECK (stars BETWEEN 1 AND 5),
  tip_satang  integer CHECK (tip_satang >= 0),
  comment     text CHECK (length(comment) <= 1000),
  app_version text,
  platform    text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT kt_feedback_tip_sheet_has_bill CHECK (source <> 'tip-sheet' OR bill_id IS NOT NULL)
);
-- One rating per person per bill: rating the same bill again updates it.
CREATE UNIQUE INDEX kt_feedback_one_per_bill ON kt_feedback (user_id, bill_id) WHERE bill_id IS NOT NULL;
CREATE INDEX kt_feedback_created ON kt_feedback (created_at);

-- migrate:down

DROP TABLE kt_feedback;
DROP TABLE kt_vision_usage;
DROP TABLE kt_app_state;
DROP TABLE kt_profiles;
DROP TABLE kt_account_links;
DROP TABLE kt_invites;
DROP TABLE kt_user_names;
DROP TABLE kt_bills;
