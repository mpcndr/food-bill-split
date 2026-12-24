-- migrate:up

-- Ids of deleted bills. A phone that still has a copy sends it again on start; without this it would come back
-- with that phone's user as the owner.
CREATE TABLE kt_deleted_bills (
  id          text PRIMARY KEY,
  deleted_at  timestamptz NOT NULL DEFAULT now()
);

-- migrate:down

DROP TABLE kt_deleted_bills;
