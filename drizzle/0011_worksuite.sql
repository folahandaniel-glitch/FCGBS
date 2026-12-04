CREATE TABLE "ws_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"system" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ws_accounts_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "ws_budgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"year" integer NOT NULL,
	"account_id" uuid NOT NULL,
	"department_id" uuid,
	"amount_minor" bigint NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ws_counters" (
	"key" text PRIMARY KEY NOT NULL,
	"value" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ws_employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"staff_no" text NOT NULL,
	"position" text DEFAULT '' NOT NULL,
	"department_id" uuid,
	"manager_id" uuid,
	"employment_type" text DEFAULT 'full_time' NOT NULL,
	"hired_on" date,
	"exited_on" date,
	"grade_id" uuid,
	"basic_minor" bigint DEFAULT 0 NOT NULL,
	"allowances" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"bank" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"biodata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"qualifications" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"work_history" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"next_of_kin" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"emergency_contact" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ws_employees_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "ws_employees_staff_no_unique" UNIQUE("staff_no")
);
--> statement-breakpoint
CREATE TABLE "ws_journal_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"journal_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"debit_minor" bigint DEFAULT 0 NOT NULL,
	"credit_minor" bigint DEFAULT 0 NOT NULL,
	"description" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ws_journals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"no" text NOT NULL,
	"date" date NOT NULL,
	"memo" text NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"source_id" text,
	"status" text DEFAULT 'posted' NOT NULL,
	"reversal_of" uuid,
	"reversed_by" uuid,
	"posted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ws_journals_no_unique" UNIQUE("no")
);
--> statement-breakpoint
CREATE TABLE "ws_leave_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"days" integer NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ws_payroll_rule_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer NOT NULL,
	"name" text NOT NULL,
	"effective_from" date NOT NULL,
	"rules" jsonb NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ws_payroll_rule_sets_version_unique" UNIQUE("version")
);
--> statement-breakpoint
CREATE TABLE "ws_payroll_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"period" text NOT NULL,
	"rule_set_id" uuid NOT NULL,
	"status" text DEFAULT 'prepared' NOT NULL,
	"prepared_by" uuid,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"paid_by" uuid,
	"paid_at" timestamp with time zone,
	"total_gross_minor" bigint DEFAULT 0 NOT NULL,
	"total_net_minor" bigint DEFAULT 0 NOT NULL,
	"journal_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ws_payslips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"lines" jsonb NOT NULL,
	"gross_minor" bigint NOT NULL,
	"deductions_minor" bigint NOT NULL,
	"net_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ws_record_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"record_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"from_status" text,
	"to_status" text,
	"note" text DEFAULT '' NOT NULL,
	"actor_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ws_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity" text NOT NULL,
	"ref" text NOT NULL,
	"title" text NOT NULL,
	"status" text NOT NULL,
	"priority" text DEFAULT 'normal' NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"amount_minor" bigint,
	"due_date" date,
	"department_id" uuid,
	"assignee_id" uuid,
	"parent_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ws_salary_grades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"basic_minor" bigint NOT NULL,
	"allowances" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ws_salary_grades_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "ws_budgets" ADD CONSTRAINT "ws_budgets_account_id_ws_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ws_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_budgets" ADD CONSTRAINT "ws_budgets_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_employees" ADD CONSTRAINT "ws_employees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_employees" ADD CONSTRAINT "ws_employees_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_employees" ADD CONSTRAINT "ws_employees_manager_id_users_id_fk" FOREIGN KEY ("manager_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_journal_lines" ADD CONSTRAINT "ws_journal_lines_journal_id_ws_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."ws_journals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_journal_lines" ADD CONSTRAINT "ws_journal_lines_account_id_ws_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ws_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_leave_requests" ADD CONSTRAINT "ws_leave_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_leave_requests" ADD CONSTRAINT "ws_leave_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_payroll_runs" ADD CONSTRAINT "ws_payroll_runs_rule_set_id_ws_payroll_rule_sets_id_fk" FOREIGN KEY ("rule_set_id") REFERENCES "public"."ws_payroll_rule_sets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_payslips" ADD CONSTRAINT "ws_payslips_run_id_ws_payroll_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."ws_payroll_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_payslips" ADD CONSTRAINT "ws_payslips_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_record_events" ADD CONSTRAINT "ws_record_events_record_id_ws_records_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."ws_records"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_record_events" ADD CONSTRAINT "ws_record_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_records" ADD CONSTRAINT "ws_records_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_records" ADD CONSTRAINT "ws_records_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ws_records" ADD CONSTRAINT "ws_records_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ws_budgets_uq" ON "ws_budgets" USING btree ("year","account_id","department_id");--> statement-breakpoint
CREATE INDEX "ws_journal_lines_account_idx" ON "ws_journal_lines" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "ws_journal_lines_journal_idx" ON "ws_journal_lines" USING btree ("journal_id");--> statement-breakpoint
CREATE INDEX "ws_journals_date_idx" ON "ws_journals" USING btree ("date");--> statement-breakpoint
CREATE UNIQUE INDEX "ws_journals_source_uq" ON "ws_journals" USING btree ("source","source_id");--> statement-breakpoint
CREATE INDEX "ws_leave_user_idx" ON "ws_leave_requests" USING btree ("user_id","start_date");--> statement-breakpoint
CREATE UNIQUE INDEX "ws_payroll_runs_period_uq" ON "ws_payroll_runs" USING btree ("period");--> statement-breakpoint
CREATE UNIQUE INDEX "ws_payslips_run_user_uq" ON "ws_payslips" USING btree ("run_id","user_id");--> statement-breakpoint
CREATE INDEX "ws_record_events_record_idx" ON "ws_record_events" USING btree ("record_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ws_records_ref_uq" ON "ws_records" USING btree ("entity","ref");--> statement-breakpoint
CREATE INDEX "ws_records_entity_idx" ON "ws_records" USING btree ("entity","status","created_at");--> statement-breakpoint
CREATE INDEX "ws_records_parent_idx" ON "ws_records" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "ws_records_assignee_idx" ON "ws_records" USING btree ("assignee_id");