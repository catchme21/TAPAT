import { boolean, date, integer, jsonb, numeric, pgEnum, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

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
