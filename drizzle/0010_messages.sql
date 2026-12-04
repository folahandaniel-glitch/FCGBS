CREATE TABLE "community_suspensions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"until" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lifted_at" timestamp with time zone,
	"lifted_by" uuid
);
--> statement-breakpoint
CREATE TABLE "msg_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"key" text,
	"name" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"icon_file_id" uuid,
	"rule" jsonb DEFAULT '{"kind":"manual"}'::jsonb NOT NULL,
	"admins_only_post" boolean DEFAULT false NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"archived_by" uuid,
	"dm_key" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "msg_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"mime" text NOT NULL,
	"kind" text NOT NULL,
	"size" integer NOT NULL,
	"original_size" integer NOT NULL,
	"method" text DEFAULT '' NOT NULL,
	"sha256" text NOT NULL,
	"data" "bytea" NOT NULL,
	"duration_sec" integer,
	"uploaded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "msg_flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"conversation_id" uuid,
	"category" text NOT NULL,
	"matched" text DEFAULT '' NOT NULL,
	"excerpt" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "msg_members" (
	"conversation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text DEFAULT 'MEMBER' NOT NULL,
	"source" text DEFAULT 'MANUAL' NOT NULL,
	"removed" boolean DEFAULT false NOT NULL,
	"muted" boolean DEFAULT false NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_read_at" timestamp with time zone DEFAULT 'epoch' NOT NULL,
	"last_delivered_at" timestamp with time zone DEFAULT 'epoch' NOT NULL,
	CONSTRAINT "msg_members_conversation_id_user_id_pk" PRIMARY KEY("conversation_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "msg_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"sender_id" uuid,
	"body" text DEFAULT '' NOT NULL,
	"kind" text DEFAULT 'TEXT' NOT NULL,
	"file_id" uuid,
	"reply_to" uuid,
	"forwarded" boolean DEFAULT false NOT NULL,
	"mentions" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"deleted_by" uuid,
	"pinned_at" timestamp with time zone,
	"pinned_by" uuid,
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "msg_presence" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"last_seen" timestamp with time zone DEFAULT now() NOT NULL,
	"typing_in" uuid,
	"typing_until" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "msg_reactions" (
	"message_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"emoji" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "msg_reactions_message_id_user_id_pk" PRIMARY KEY("message_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "msg_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"message_id" uuid,
	"conversation_id" uuid,
	"reporter_id" uuid,
	"reason" text NOT NULL,
	"snapshot" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"handled_by" uuid,
	"handled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "community_suspensions" ADD CONSTRAINT "community_suspensions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_flags" ADD CONSTRAINT "msg_flags_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_members" ADD CONSTRAINT "msg_members_conversation_id_msg_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."msg_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_members" ADD CONSTRAINT "msg_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_messages" ADD CONSTRAINT "msg_messages_conversation_id_msg_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."msg_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_messages" ADD CONSTRAINT "msg_messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_messages" ADD CONSTRAINT "msg_messages_file_id_msg_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."msg_files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_presence" ADD CONSTRAINT "msg_presence_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_reactions" ADD CONSTRAINT "msg_reactions_message_id_msg_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."msg_messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_reactions" ADD CONSTRAINT "msg_reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_reports" ADD CONSTRAINT "msg_reports_message_id_msg_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."msg_messages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_reports" ADD CONSTRAINT "msg_reports_conversation_id_msg_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."msg_conversations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "msg_reports" ADD CONSTRAINT "msg_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "community_suspensions_user_idx" ON "community_suspensions" USING btree ("user_id","lifted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "msg_conv_key_uq" ON "msg_conversations" USING btree ("key") WHERE "msg_conversations"."key" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "msg_conv_dm_uq" ON "msg_conversations" USING btree ("dm_key") WHERE "msg_conversations"."dm_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "msg_flags_created_idx" ON "msg_flags" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "msg_members_user_idx" ON "msg_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "msg_messages_conv_idx" ON "msg_messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "msg_reports_status_idx" ON "msg_reports" USING btree ("status");