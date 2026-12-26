-- migrate:up

-- How friends transfer to a user: PromptPay, or the text inside the QR from their bank app.
-- Only someone with one of these can be chosen as the payer of a bill. People in the same bill see the payer's.
CREATE TABLE kt_pay_channels (
  user_id     text PRIMARY KEY,
  via         text NOT NULL CHECK (via IN ('promptpay', 'qr')),
  promptpay   text CHECK (promptpay ~ '^[0-9]{10}$|^[0-9]{13}$|^[0-9]{15}$'),
  qr_data     text CHECK (length(qr_data) <= 1024),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT kt_pay_channels_has_one CHECK ((via = 'promptpay' AND promptpay IS NOT NULL) OR (via = 'qr' AND qr_data IS NOT NULL))
);

-- migrate:down

DROP TABLE kt_pay_channels;
