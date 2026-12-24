\restrict dbmate

-- Dumped from database version 16.14 (Debian 16.14-1.pgdg13+1)
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: kt_account_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kt_account_links (
    identity text NOT NULL,
    user_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: kt_app_state; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kt_app_state (
    key text NOT NULL,
    value jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: kt_bills; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kt_bills (
    id text NOT NULL,
    owner_id text,
    data jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: kt_deleted_bills; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kt_deleted_bills (
    id text NOT NULL,
    deleted_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: kt_feedback; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kt_feedback (
    id bigint NOT NULL,
    user_id text NOT NULL,
    bill_id text,
    source text NOT NULL,
    stars smallint,
    tip_satang integer,
    comment text,
    app_version text,
    platform text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT kt_feedback_comment_check CHECK ((length(comment) <= 1000)),
    CONSTRAINT kt_feedback_source_check CHECK ((source = ANY (ARRAY['tip-sheet'::text, 'me'::text]))),
    CONSTRAINT kt_feedback_stars_check CHECK (((stars >= 1) AND (stars <= 5))),
    CONSTRAINT kt_feedback_tip_satang_check CHECK ((tip_satang >= 0)),
    CONSTRAINT kt_feedback_tip_sheet_has_bill CHECK (((source <> 'tip-sheet'::text) OR (bill_id IS NOT NULL)))
);


--
-- Name: kt_feedback_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.kt_feedback_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: kt_feedback_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.kt_feedback_id_seq OWNED BY public.kt_feedback.id;


--
-- Name: kt_invites; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kt_invites (
    code text NOT NULL,
    bill_id text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT kt_invites_code_check CHECK ((code ~ '^[A-HJKMNP-Z2-9]{6}$'::text))
);


--
-- Name: kt_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kt_profiles (
    user_id text NOT NULL,
    provider text NOT NULL,
    name text,
    picture text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT kt_profiles_provider_check CHECK ((provider = ANY (ARRAY['line'::text, 'google'::text, 'apple'::text])))
);


--
-- Name: kt_user_names; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kt_user_names (
    user_id text NOT NULL,
    name text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT kt_user_names_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40)))
);


--
-- Name: kt_vision_usage; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.kt_vision_usage (
    month text NOT NULL,
    count integer DEFAULT 0 NOT NULL,
    CONSTRAINT kt_vision_usage_count_check CHECK ((count >= 0)),
    CONSTRAINT kt_vision_usage_month_check CHECK ((month ~ '^\d{4}-\d{2}$'::text))
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    version character varying NOT NULL
);


--
-- Name: kt_feedback id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kt_feedback ALTER COLUMN id SET DEFAULT nextval('public.kt_feedback_id_seq'::regclass);


--
-- Name: kt_account_links kt_account_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kt_account_links
    ADD CONSTRAINT kt_account_links_pkey PRIMARY KEY (identity);


--
-- Name: kt_app_state kt_app_state_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kt_app_state
    ADD CONSTRAINT kt_app_state_pkey PRIMARY KEY (key);


--
-- Name: kt_bills kt_bills_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kt_bills
    ADD CONSTRAINT kt_bills_pkey PRIMARY KEY (id);


--
-- Name: kt_deleted_bills kt_deleted_bills_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kt_deleted_bills
    ADD CONSTRAINT kt_deleted_bills_pkey PRIMARY KEY (id);


--
-- Name: kt_feedback kt_feedback_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kt_feedback
    ADD CONSTRAINT kt_feedback_pkey PRIMARY KEY (id);


--
-- Name: kt_invites kt_invites_bill_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kt_invites
    ADD CONSTRAINT kt_invites_bill_id_key UNIQUE (bill_id);


--
-- Name: kt_invites kt_invites_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kt_invites
    ADD CONSTRAINT kt_invites_pkey PRIMARY KEY (code);


--
-- Name: kt_profiles kt_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kt_profiles
    ADD CONSTRAINT kt_profiles_pkey PRIMARY KEY (user_id);


--
-- Name: kt_user_names kt_user_names_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kt_user_names
    ADD CONSTRAINT kt_user_names_pkey PRIMARY KEY (user_id);


--
-- Name: kt_vision_usage kt_vision_usage_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.kt_vision_usage
    ADD CONSTRAINT kt_vision_usage_pkey PRIMARY KEY (month);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: kt_account_links_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX kt_account_links_user ON public.kt_account_links USING btree (user_id);


--
-- Name: kt_bills_members; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX kt_bills_members ON public.kt_bills USING gin (((data -> 'members'::text)));


--
-- Name: kt_bills_owner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX kt_bills_owner ON public.kt_bills USING btree (owner_id);


--
-- Name: kt_feedback_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX kt_feedback_created ON public.kt_feedback USING btree (created_at);


--
-- Name: kt_feedback_one_per_bill; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX kt_feedback_one_per_bill ON public.kt_feedback USING btree (user_id, bill_id) WHERE (bill_id IS NOT NULL);


--
-- PostgreSQL database dump complete
--

\unrestrict dbmate


--
-- Dbmate schema migrations
--

INSERT INTO public.schema_migrations (version) VALUES
    ('20261224000001'),
    ('20261224000002');
