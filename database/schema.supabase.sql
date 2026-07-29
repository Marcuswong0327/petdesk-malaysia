-- PetDesk Malaysia — Supabase (PostgreSQL) schema
-- Schema-on-write for consistency; indexes for OLTP read paths.
--
-- Apply in Supabase Dashboard → SQL Editor (run schema, then seed),
-- or: psql "$DATABASE_URL" -f database/schema.supabase.sql

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL DEFAULT 'Pet Parent',
  email         TEXT,
  cell_phone    TEXT,
  avatar_url    TEXT,
  push_enabled  BOOLEAN NOT NULL DEFAULT TRUE,
  email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sms_enabled   BOOLEAN NOT NULL DEFAULT TRUE,
  onboarding_done BOOLEAN NOT NULL DEFAULT FALSE,
  push_prompted BOOLEAN NOT NULL DEFAULT FALSE,
  med_prompt_dismissed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pets (
  id                  SERIAL PRIMARY KEY,
  user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                TEXT NOT NULL,
  nickname            TEXT,
  species             TEXT NOT NULL DEFAULT 'Dog',
  breed               TEXT,
  sex                 TEXT,
  birthdate           DATE,
  weight              TEXT,
  insurance_provider  TEXT,
  policy_number       TEXT,
  food                TEXT,
  microchip           TEXT,
  rabies_tag          TEXT,
  notes               TEXT,
  img                 TEXT,
  color               TEXT DEFAULT '#c4b5fd',
  active              BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pets_user ON pets(user_id);

CREATE TABLE IF NOT EXISTS todos (
  id              SERIAL PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pet_id          INTEGER REFERENCES pets(id) ON DELETE SET NULL,
  reminder_type   TEXT NOT NULL DEFAULT 'Book Appointment',
  name            TEXT NOT NULL,
  color           TEXT NOT NULL DEFAULT '#ec4899',
  due_date        DATE,
  due_time        TEXT,
  remind_me       TEXT,
  repeating       BOOLEAN NOT NULL DEFAULT FALSE,
  notes           TEXT,
  photo_path      TEXT,
  sync_calendar   BOOLEAN NOT NULL DEFAULT FALSE,
  done            BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_todos_user_done ON todos(user_id, done);
CREATE INDEX IF NOT EXISTS idx_todos_due ON todos(due_date);

CREATE TABLE IF NOT EXISTS providers (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('veterinarian', 'boarder', 'groomer', 'other')),
  address     TEXT,
  phone       TEXT,
  lat         DOUBLE PRECISION,
  lng         DOUBLE PRECISION,
  image_url   TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_providers_type ON providers(type);
CREATE INDEX IF NOT EXISTS idx_providers_geo ON providers(lat, lng);

CREATE TABLE IF NOT EXISTS user_providers (
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, provider_id)
);

CREATE TABLE IF NOT EXISTS appointments (
  id           SERIAL PRIMARY KEY,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pet_id       INTEGER REFERENCES pets(id) ON DELETE SET NULL,
  provider_id  INTEGER REFERENCES providers(id) ON DELETE SET NULL,
  title        TEXT NOT NULL,
  starts_at    TIMESTAMPTZ NOT NULL,
  status       TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'past', 'cancelled')),
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_appt_user_status ON appointments(user_id, status, starts_at);

CREATE TABLE IF NOT EXISTS messages (
  id           SERIAL PRIMARY KEY,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider_id  INTEGER REFERENCES providers(id) ON DELETE SET NULL,
  subject      TEXT NOT NULL,
  body         TEXT NOT NULL,
  is_read      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id, is_read);

CREATE TABLE IF NOT EXISTS medical_records (
  id         SERIAL PRIMARY KEY,
  pet_id     INTEGER NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  type       TEXT NOT NULL,
  size       TEXT NOT NULL,
  date       TEXT NOT NULL,
  icon       TEXT NOT NULL,
  file_path  TEXT
);

CREATE TABLE IF NOT EXISTS inbox_items (
  id          SERIAL PRIMARY KEY,
  pet         TEXT NOT NULL,
  owner       TEXT NOT NULL,
  time        TEXT NOT NULL,
  symptoms    TEXT NOT NULL,
  urgent      BOOLEAN NOT NULL DEFAULT FALSE,
  breed       TEXT,
  age         TEXT,
  full_report TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'declined'))
);

CREATE TABLE IF NOT EXISTS clinic_documents (
  id         SERIAL PRIMARY KEY,
  inbox_id   INTEGER NOT NULL REFERENCES inbox_items(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  size       TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent')),
  file_path  TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
