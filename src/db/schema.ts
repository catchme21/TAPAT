import { pgTable, pgEnum, serial, text, timestamp } from "drizzle-orm/pg-core";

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
  status: userStatus("status").notNull().default("active"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});