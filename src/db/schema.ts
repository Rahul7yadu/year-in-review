import {
  pgTable,
  text,
  boolean,
  timestamp,
  uuid,
  jsonb,
  integer,
  index,
} from "drizzle-orm/pg-core";
import type {
  EvidenceCitation,
  InsightCategory,
  ConfidenceLevel,
  PlanTheme,
  QuarterlyCommitment,
  StoryChapter,
} from "@/lib/types";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Every per-user query filters on user_id; Postgres does not index foreign keys itself.
// plans and stories are covered by their unique user_id constraint.
export const records = pgTable("records", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  date: text("date").notNull().default("Undated"),
  source: text("source").notNull(),
  text: text("text").notNull(),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  isPrivate: boolean("is_private").notNull().default(false),
  /** Model-scored, -2 (draining) to 2 (energizing). Null until analyzed. */
  energy: integer("energy"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("records_user_id_date_idx").on(t.userId, t.date)]);

export const insights = pgTable("insights", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  category: text("category").$type<InsightCategory>().notNull(),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  confidence: text("confidence").$type<ConfidenceLevel>().notNull(),
  evidence: jsonb("evidence").$type<EvidenceCitation[]>().notNull().default([]),
  evidenceNote: text("evidence_note").notNull(),
  revisionNote: text("revision_note"),
  isPrivate: boolean("is_private").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("insights_user_id_created_at_idx").on(t.userId, t.createdAt)]);

export const chatMessages = pgTable("chat_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  role: text("role").$type<"user" | "assistant">().notNull(),
  content: text("content").notNull(),
  citations: jsonb("citations").$type<EvidenceCitation[]>().notNull().default([]),
  evidenceNote: text("evidence_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("chat_messages_user_id_created_at_idx").on(t.userId, t.createdAt)]);

export const plans = pgTable("plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  themes: jsonb("themes").$type<PlanTheme[]>().notNull().default([]),
  commitments: jsonb("commitments").$type<QuarterlyCommitment[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const stories = pgTable("stories", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  headline: text("headline").notNull(),
  subtitle: text("subtitle").notNull(),
  chapters: jsonb("chapters").$type<StoryChapter[]>().notNull().default([]),
  turningPoints: jsonb("turning_points").$type<string[]>().notNull().default([]),
  lessonsLearned: jsonb("lessons_learned").$type<string[]>().notNull().default([]),
  outlook: text("outlook").notNull(),
  /** Set only while the story is published at /s/[token]. */
  shareToken: text("share_token").unique(),
  excludedPrivateRecords: integer("excluded_private_records").notNull().default(0),
  excludedPrivateInsights: integer("excluded_private_insights").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
