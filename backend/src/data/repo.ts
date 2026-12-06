import { createHash } from "node:crypto";
import type {
  Category,
  CategorySpend,
  MonthSummary,
  Receipt,
  ReceiptItem,
  ReceiptStatus,
  ReceiptSummary,
  ReceiptUpdate,
} from "../../../shared/types";
import type { Db, Queryable } from "../lib/db";
import type { ExtractedReceipt } from "../receipts/extraction";

/**
 * All data access goes through this module. Every user-facing function takes the
 * signed-in user's id and filters on it: Aurora DSQL has no row-level security, so this
 * is the one place that enforces "users only see their own data".
 */

export const DEFAULT_CATEGORIES: Array<{ name: string; color: string }> = [
  { name: "Groceries", color: "#16a34a" },
  { name: "Dining", color: "#ea580c" },
  { name: "Transport", color: "#2563eb" },
  { name: "Shopping", color: "#9333ea" },
  { name: "Household", color: "#0891b2" },
  { name: "Health", color: "#dc2626" },
  { name: "Entertainment", color: "#db2777" },
  { name: "Other", color: "#64748b" },
];

/** Stable UUID for a user's default category, so concurrent seeding cannot create duplicates. */
export function defaultCategoryId(userId: string, name: string): string {
  const h = createHash("sha256").update(`default-category:${userId}:${name}`).digest("hex");
  // Shape it like a version-4 UUID (version and variant bits set).
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

interface CategoryRow {
  id: string;
  name: string;
  color: string;
  monthly_limit_cents: number | null;
}

interface ReceiptRow {
  id: string;
  user_id: string;
  status: ReceiptStatus;
  image_key: string;
  merchant: string | null;
  purchase_date: string | null;
  total_cents: number | null;
  tax_cents: number | null;
  currency: string;
  category_id: string | null;
  notes: string | null;
  error: string | null;
  created_at: Date;
}

interface ItemRow {
  id: string;
  description: string;
  quantity: number | null;
  amount_cents: number;
}

const toCategory = (r: CategoryRow): Category => ({
  id: r.id,
  name: r.name,
  color: r.color,
  monthlyLimitCents: r.monthly_limit_cents,
});

const toSummary = (r: ReceiptRow): ReceiptSummary => ({
  id: r.id,
  status: r.status,
  merchant: r.merchant,
  purchaseDate: r.purchase_date,
  totalCents: r.total_cents,
  currency: r.currency,
  categoryId: r.category_id,
  createdAt: r.created_at.toISOString(),
});

const toItem = (r: ItemRow): ReceiptItem => ({
  id: r.id,
  description: r.description,
  quantity: r.quantity,
  amountCents: r.amount_cents,
});

/** Returns [first day of month, first day of next month] for a YYYY-MM string. */
export function monthRange(month: string): [string, string] {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) throw new Error("month must be YYYY-MM");
  const year = Number(m[1]);
  const mon = Number(m[2]);
  if (mon < 1 || mon > 12) throw new Error("month must be YYYY-MM");
  const next = mon === 12 ? `${year + 1}-01` : `${year}-${String(mon + 1).padStart(2, "0")}`;
  return [`${month}-01`, `${next}-01`];
}

export class Repo {
  constructor(private readonly db: Db) {}

  // ---- users ----

  async upsertUser(user: { id: string; email: string | null; name: string | null }): Promise<void> {
    await this.db.query(
      `INSERT INTO users (id, email, name) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name, updated_at = now()`,
      [user.id, user.email, user.name],
    );
  }

  // ---- categories (and their monthly budgets) ----

  async listCategories(userId: string): Promise<Category[]> {
    let rows = await this.db.query<CategoryRow>(
      `SELECT id, name, color, monthly_limit_cents FROM categories WHERE user_id = $1 ORDER BY name`,
      [userId],
    );
    if (rows.length === 0) {
      // The dashboard fires several requests at once on a first visit, so this can run
      // concurrently. Fixed ids plus ON CONFLICT make the second run a no-op instead of
      // inserting a duplicate set of categories.
      await this.db.tx(async (q) => {
        for (const c of DEFAULT_CATEGORIES) {
          await q.query(
            `INSERT INTO categories (user_id, id, name, color) VALUES ($1, $2, $3, $4)
             ON CONFLICT (user_id, id) DO NOTHING`,
            [userId, defaultCategoryId(userId, c.name), c.name, c.color],
          );
        }
      });
      rows = await this.db.query<CategoryRow>(
        `SELECT id, name, color, monthly_limit_cents FROM categories WHERE user_id = $1 ORDER BY name`,
        [userId],
      );
    }
    return rows.map(toCategory);
  }

  async createCategory(
    userId: string,
    input: { name: string; color: string; monthlyLimitCents: number | null },
  ): Promise<Category> {
    const [row] = await this.db.query<CategoryRow>(
      `INSERT INTO categories (user_id, name, color, monthly_limit_cents) VALUES ($1, $2, $3, $4)
       RETURNING id, name, color, monthly_limit_cents`,
      [userId, input.name, input.color, input.monthlyLimitCents],
    );
    return toCategory(row!);
  }

  async updateCategory(
    userId: string,
    id: string,
    input: { name?: string; color?: string; monthlyLimitCents?: number | null },
  ): Promise<Category | null> {
    const [row] = await this.db.query<CategoryRow>(
      `UPDATE categories SET
         name = COALESCE($3, name),
         color = COALESCE($4, color),
         monthly_limit_cents = CASE WHEN $5::boolean THEN $6::bigint ELSE monthly_limit_cents END
       WHERE user_id = $1 AND id = $2
       RETURNING id, name, color, monthly_limit_cents`,
      [
        userId,
        id,
        input.name ?? null,
        input.color ?? null,
        input.monthlyLimitCents !== undefined,
        input.monthlyLimitCents ?? null,
      ],
    );
    return row ? toCategory(row) : null;
  }

  async deleteCategory(userId: string, id: string): Promise<boolean> {
    return this.db.tx(async (q) => {
      // No foreign keys in DSQL: un-assign receipts explicitly.
      await q.query(`UPDATE receipts SET category_id = NULL, updated_at = now() WHERE user_id = $1 AND category_id = $2`, [
        userId,
        id,
      ]);
      const rows = await q.query(`DELETE FROM categories WHERE user_id = $1 AND id = $2 RETURNING id`, [userId, id]);
      return rows.length > 0;
    });
  }

  async categoryExists(userId: string, id: string): Promise<boolean> {
    const rows = await this.db.query(`SELECT 1 FROM categories WHERE user_id = $1 AND id = $2`, [userId, id]);
    return rows.length > 0;
  }

  // ---- receipts ----

  async createReceipt(userId: string, input: { id: string; imageKey: string; contentType: string }): Promise<void> {
    await this.db.query(
      `INSERT INTO receipts (user_id, id, status, image_key, content_type) VALUES ($1, $2, 'PENDING', $3, $4)`,
      [userId, input.id, input.imageKey, input.contentType],
    );
  }

  async listReceipts(userId: string, opts: { month?: string; limit: number }): Promise<ReceiptSummary[]> {
    const params: unknown[] = [userId, opts.limit];
    let where = "user_id = $1";
    if (opts.month) {
      const [start, end] = monthRange(opts.month);
      params.push(start, end);
      where += " AND purchase_date >= $3 AND purchase_date < $4";
    }
    const rows = await this.db.query<ReceiptRow>(
      `SELECT * FROM receipts WHERE ${where}
       ORDER BY COALESCE(purchase_date, created_at::date) DESC, created_at DESC LIMIT $2`,
      params,
    );
    return rows.map(toSummary);
  }

  async getReceipt(userId: string, id: string): Promise<(Omit<Receipt, "imageUrl"> & { imageKey: string }) | null> {
    const [row] = await this.db.query<ReceiptRow>(`SELECT * FROM receipts WHERE user_id = $1 AND id = $2`, [
      userId,
      id,
    ]);
    if (!row) return null;
    const items = await this.db.query<ItemRow>(
      `SELECT id, description, quantity, amount_cents FROM receipt_items
       WHERE user_id = $1 AND receipt_id = $2 ORDER BY position`,
      [userId, id],
    );
    return {
      ...toSummary(row),
      taxCents: row.tax_cents,
      notes: row.notes,
      error: row.error,
      items: items.map(toItem),
      imageKey: row.image_key,
    };
  }

  async updateReceipt(userId: string, id: string, update: ReceiptUpdate): Promise<boolean> {
    return this.db.tx(async (q) => {
      const has = (k: keyof ReceiptUpdate) => update[k] !== undefined;
      const rows = await q.query(
        `UPDATE receipts SET
           merchant      = CASE WHEN $3::boolean  THEN $4  ELSE merchant END,
           purchase_date = CASE WHEN $5::boolean  THEN $6::date ELSE purchase_date END,
           total_cents   = CASE WHEN $7::boolean  THEN $8::bigint ELSE total_cents END,
           tax_cents     = CASE WHEN $9::boolean  THEN $10::bigint ELSE tax_cents END,
           currency      = CASE WHEN $11::boolean THEN $12 ELSE currency END,
           category_id   = CASE WHEN $13::boolean THEN $14::uuid ELSE category_id END,
           notes         = CASE WHEN $15::boolean THEN $16 ELSE notes END,
           updated_at    = now()
         WHERE user_id = $1 AND id = $2 RETURNING id`,
        [
          userId,
          id,
          has("merchant"),
          update.merchant ?? null,
          has("purchaseDate"),
          update.purchaseDate ?? null,
          has("totalCents"),
          update.totalCents ?? null,
          has("taxCents"),
          update.taxCents ?? null,
          has("currency"),
          update.currency ?? "USD",
          has("categoryId"),
          update.categoryId ?? null,
          has("notes"),
          update.notes ?? null,
        ],
      );
      if (rows.length === 0) return false;
      if (update.items) await replaceItems(q, userId, id, update.items);
      return true;
    });
  }

  /** Deletes the receipt and its items; returns the image key so the caller can delete the file. */
  async deleteReceipt(userId: string, id: string): Promise<string | null> {
    return this.db.tx(async (q) => {
      const [row] = await q.query<{ image_key: string }>(
        `DELETE FROM receipts WHERE user_id = $1 AND id = $2 RETURNING image_key`,
        [userId, id],
      );
      if (!row) return null;
      await q.query(`DELETE FROM receipt_items WHERE user_id = $1 AND receipt_id = $2`, [userId, id]);
      return row.image_key;
    });
  }

  async monthSummary(userId: string, month: string): Promise<MonthSummary> {
    const [start, end] = monthRange(month);
    const categories = await this.listCategories(userId);
    const spend = await this.db.query<{ category_id: string | null; spent: number }>(
      `SELECT category_id, SUM(total_cents) AS spent FROM receipts
       WHERE user_id = $1 AND total_cents IS NOT NULL
         AND purchase_date >= $2 AND purchase_date < $3
       GROUP BY category_id`,
      [userId, start, end],
    );
    const byCategory = new Map(spend.map((s) => [s.category_id, Number(s.spent)]));
    const rows: CategorySpend[] = categories.map((c) => ({
      categoryId: c.id,
      name: c.name,
      color: c.color,
      spentCents: byCategory.get(c.id) ?? 0,
      monthlyLimitCents: c.monthlyLimitCents,
    }));
    const uncategorized = byCategory.get(null) ?? 0;
    if (uncategorized > 0) {
      rows.push({ categoryId: null, name: "Uncategorized", color: "#94a3b8", spentCents: uncategorized, monthlyLimitCents: null });
    }
    return {
      month,
      totalSpentCents: rows.reduce((sum, r) => sum + r.spentCents, 0),
      categories: rows,
    };
  }

  // ---- receipt processing (called by the processor Lambda, keyed by the S3 object key) ----

  /** Moves PENDING/FAILED -> PROCESSING. Returns false if the receipt is missing or already handled. */
  async claimForProcessing(userId: string, id: string): Promise<boolean> {
    const rows = await this.db.query(
      `UPDATE receipts SET status = 'PROCESSING', error = NULL, updated_at = now()
       WHERE user_id = $1 AND id = $2 AND status IN ('PENDING', 'FAILED', 'PROCESSING') RETURNING id`,
      [userId, id],
    );
    return rows.length > 0;
  }

  async saveExtraction(userId: string, id: string, ex: ExtractedReceipt, categoryId: string | null, raw: string) {
    await this.db.tx(async (q) => {
      await q.query(
        `UPDATE receipts SET status = 'PROCESSED', merchant = $3, purchase_date = $4::date, total_cents = $5,
           tax_cents = $6, currency = $7, category_id = COALESCE(category_id, $8::uuid),
           raw_extraction = $9, error = NULL, updated_at = now()
         WHERE user_id = $1 AND id = $2`,
        [userId, id, ex.merchant, ex.purchaseDate, ex.totalCents, ex.taxCents, ex.currency, categoryId, raw],
      );
      await replaceItems(q, userId, id, ex.items);
    });
  }

  async markFailed(userId: string, id: string, message: string): Promise<void> {
    await this.db.query(
      `UPDATE receipts SET status = 'FAILED', error = $3, updated_at = now() WHERE user_id = $1 AND id = $2`,
      [userId, id, message.slice(0, 500)],
    );
  }
}

async function replaceItems(
  q: Queryable,
  userId: string,
  receiptId: string,
  items: Array<{ description: string; quantity: number | null; amountCents: number }>,
): Promise<void> {
  await q.query(`DELETE FROM receipt_items WHERE user_id = $1 AND receipt_id = $2`, [userId, receiptId]);
  // DSQL caps a transaction at 3,000 modified rows; receipts never come close, but stay well under.
  for (const [i, item] of items.slice(0, 500).entries()) {
    await q.query(
      `INSERT INTO receipt_items (user_id, receipt_id, position, description, quantity, amount_cents)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, receiptId, i, item.description, item.quantity, item.amountCents],
    );
  }
}
