CREATE TABLE "app_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lamp_ratings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lamp_id" uuid NOT NULL,
	"user_id" bigint,
	"stars" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lamp_ratings_stars_check" CHECK (stars >= 1 AND stars <= 5)
);
--> statement-breakpoint
CREATE TABLE "lamps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" bigint NOT NULL,
	"name" text NOT NULL,
	"params" jsonb NOT NULL,
	"visibility" text DEFAULT 'public' NOT NULL,
	"hidden_at" timestamp with time zone,
	"remix_of" uuid,
	"remix_of_name" text,
	"legacy_id" text,
	"preview_file" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lamps_name_check" CHECK (length(name) >= 1 AND length(name) <= 80),
	CONSTRAINT "lamps_visibility_check" CHECK (visibility IN ('public', 'private'))
);
--> statement-breakpoint
ALTER TABLE "lamp_ratings" ADD CONSTRAINT "lamp_ratings_lamp_id_fkey" FOREIGN KEY ("lamp_id") REFERENCES "public"."lamps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lamp_ratings" ADD CONSTRAINT "lamp_ratings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lamps" ADD CONSTRAINT "lamps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lamps" ADD CONSTRAINT "lamps_remix_of_fkey" FOREIGN KEY ("remix_of") REFERENCES "public"."lamps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lamp_ratings_lamp_user_key" ON "lamp_ratings" USING btree ("lamp_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lamps_legacy_id_key" ON "lamps" USING btree ("legacy_id");--> statement-breakpoint
CREATE INDEX "lamps_user" ON "lamps" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "lamps_gallery" ON "lamps" USING btree ("visibility","created_at");--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_admin" boolean DEFAULT false NOT NULL;
