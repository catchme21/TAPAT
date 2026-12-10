import { boolean, date, integer, jsonb, numeric, pgEnum, pgTable, serial, text, timestamp, unique, customType } from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", [
  "student",
  "instructor",
  "officer",
  "admin_dean",
  "system_admin",
]);

export const userStatus = pgEnum("user_status", ["active", "inactive"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  studentId: text("student_id").notNull().unique(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull().unique(),
  role: userRole("role").notNull(),
  passwordHash: text("password_hash").notNull(),
  passwordChangedAt: timestamp("password_changed_at").defaultNow().notNull(),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  status: userStatus("status").notNull().default("active"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  actorId: integer("actor_id").references(() => users.id),
  action: text("action").notNull(),
  targetType: text("target_type"),
  targetId: text("target_id"),
  success: boolean("success").notNull().default(true),
  details: jsonb("details"),
  ip: text("ip"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const projectStatus = pgEnum("project_status", ["under_review", "ongoing", "completed", "rejected"]);
export const semester = pgEnum("semester", ["1st", "2nd"]);

export interface Deliverable {
  id: string;
  label: string;
  done: boolean;
  signoff: boolean;
}

export const safAllocations = pgTable("saf_allocations", {
  id: serial("id").primaryKey(),
  schoolYear: text("school_year").notNull().unique(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  updatedBy: integer("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  semester: semester("semester").notNull(),
  schoolYear: text("school_year").notNull(),
  proposedBudget: numeric("proposed_budget", { precision: 12, scale: 2 }).notNull(),
  approvedBudget: numeric("approved_budget", { precision: 12, scale: 2 }),
  status: projectStatus("status").notNull().default("under_review"),
  remarks: text("remarks"),
  deliverables: jsonb("deliverables").$type<Deliverable[]>().notNull().default([]),
  createdBy: integer("created_by").notNull().references(() => users.id),
  reviewedBy: integer("reviewed_by").references(() => users.id),
  reviewedAt: timestamp("reviewed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id),
  description: text("description").notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  expenseDate: date("expense_date").notNull().defaultNow(),
  recordedBy: integer("recorded_by").notNull().references(() => users.id),
  voidedAt: timestamp("voided_at"),
  voidReason: text("void_reason"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const penaltyStatus = pgEnum("penalty_status", ["unsettled", "settled", "excused", "cancelled"]);
export const submissionType = pgEnum("submission_type", ["suggestion", "concern", "appeal"]);
export const submissionStatus = pgEnum("submission_status", ["under_review", "accepted", "declined"]);

export const penalties = pgTable("penalties", {
  id: serial("id").primaryKey(),
  studentUserId: integer("student_user_id").notNull().references(() => users.id),
  projectId: integer("project_id").references(() => projects.id),
  eventName: text("event_name").notNull(),
  eventDate: date("event_date").notNull(),
  sanction: text("sanction").notNull(),
  status: penaltyStatus("status").notNull().default("unsettled"),
  note: text("note"),
  issuedBy: integer("issued_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const submissions = pgTable("submissions", {
  id: serial("id").primaryKey(),
  type: submissionType("type").notNull(),
  title: text("title").notNull(),
  details: text("details").notNull(),
  penaltyId: integer("penalty_id").references(() => penalties.id),
  submittedBy: integer("submitted_by").notNull().references(() => users.id),
  status: submissionStatus("status").notNull().default("under_review"),
  response: text("response"),
  reviewedBy: integer("reviewed_by").references(() => users.id),
  reviewedAt: timestamp("reviewed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const announcementKind = pgEnum("announcement_kind", ["event", "memo"]);

export const announcements = pgTable("announcements", {
  id: serial("id").primaryKey(),
  kind: announcementKind("kind").notNull().default("event"),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  eventDate: date("event_date").notNull(),
  endDate: date("end_date"),
  publishedBy: integer("published_by").notNull().references(() => users.id),
  archivedAt: timestamp("archived_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const submissionFiles = pgTable("submission_files", {
  id: serial("id").primaryKey(),
  submissionId: integer("submission_id").notNull().references(() => submissions.id),
  storedName: text("stored_name").notNull().unique(),
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const aiChunks = pgTable("ai_chunks", {
  id: serial("id").primaryKey(),
  sourceKey: text("source_key").notNull().unique(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  contentHash: text("content_hash").notNull(),
  embedModel: text("embed_model").notNull(),
  embedding: jsonb("embedding").$type<number[]>().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const aiQueryLogs = pgTable("ai_query_logs", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  question: text("question").notNull(),
  answer: text("answer"),
  sources: jsonb("sources").$type<{ key: string; title: string }[]>().notNull().default([]),
  success: boolean("success").notNull(),
  errorCode: text("error_code"),
  latencyMs: integer("latency_ms").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  link: text("link"),
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const attendanceSheets = pgTable("attendance_sheets", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id),
  storedName: text("stored_name").notNull().unique(),
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  uploadedBy: integer("uploaded_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const safDueStatus = pgEnum("saf_due_status", ["unpaid", "paid", "cancelled"]);

export const schoolYears = pgTable("school_years", {
  id: serial("id").primaryKey(),
  label: text("label").notNull().unique(),
  feePerStudent: numeric("fee_per_student", { precision: 12, scale: 2 }).notNull().default("0"),
  fee1st: numeric("fee_1st", { precision: 12, scale: 2 }).notNull().default("0"),
  fee2nd: numeric("fee_2nd", { precision: 12, scale: 2 }).notNull().default("0"),
  createdBy: integer("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const safDues = pgTable(
  "saf_dues",
  {
    id: serial("id").primaryKey(),
    schoolYear: text("school_year").notNull(),
    semester: semester("semester").notNull().default("1st"),
    studentUserId: integer("student_user_id").notNull().references(() => users.id),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    status: safDueStatus("status").notNull().default("unpaid"),
    manual: boolean("manual").notNull().default(false),
    note: text("note"),
    paidAt: timestamp("paid_at"),
    settledBy: integer("settled_by").references(() => users.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [unique("saf_dues_year_sem_student").on(t.schoolYear, t.semester, t.studentUserId)],
);

export const safAdjustments = pgTable("saf_adjustments", {
  id: serial("id").primaryKey(),
  schoolYear: text("school_year").notNull(),
  delta: numeric("delta", { precision: 14, scale: 2 }).notNull(),
  reason: text("reason").notNull(),
  recordedBy: integer("recorded_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const attendanceRecords = pgTable(
  "attendance_records",
  {
    id: serial("id").primaryKey(),
    projectId: integer("project_id").notNull().references(() => projects.id),
    studentUserId: integer("student_user_id").notNull().references(() => users.id),
    eventDate: date("event_date").notNull(),
    recordedBy: integer("recorded_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [unique("attendance_project_student_date").on(t.projectId, t.studentUserId, t.eventDate)],
);


const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

// A copy of every uploaded file, so a host that wipes its disk (like Render's free plan) loses nothing.
export const storedFiles = pgTable("stored_files", {
  id: serial("id").primaryKey(),
  storedName: text("stored_name").notNull().unique(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
