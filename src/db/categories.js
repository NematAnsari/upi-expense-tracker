import { LOANS_CATEGORY } from '../constants/categories.js';
import { isBuiltInCategory } from '../domain/manageCategories.js';
import { validateCategoryName } from '../domain/validation.js';

/**
 * All categories in their display order. `lastUsedAt` is when an expense in
 * that category was last entered (null if never), used to show recent ones first.
 * `isHidden` ones are left out of the pickers (see pickableCategories);
 * `isDefault` and `sortOrder` tell which default a renamed category was.
 */
export async function listCategories(db) {
  return db.getAllAsync(
    `SELECT c.id, c.name, c.is_hidden AS isHidden, c.is_default AS isDefault, c.sort_order AS sortOrder,
       MAX(t.created_at) AS lastUsedAt
     FROM categories c
     LEFT JOIN transactions t ON t.category_id = c.id
     GROUP BY c.id, c.name
     ORDER BY c.sort_order, c.name`,
  );
}

/**
 * Categories for More > Categories & templates, with what uses each one:
 * entries, templates, repeating (entries) and shops (accounts). Loans is left
 * out: it is set by the app and never managed by hand.
 */
export async function listCategoriesToManage(db) {
  return db.getAllAsync(
    `SELECT c.id, c.name, c.is_hidden AS isHidden, c.is_default AS isDefault, c.sort_order AS sortOrder,
       (SELECT COUNT(*) FROM transactions t WHERE t.category_id = c.id) AS entries,
       (SELECT COUNT(*) FROM templates tp WHERE tp.category_id = c.id) AS templates,
       (SELECT COUNT(*) FROM repeating_entries r WHERE r.category_id = c.id) AS repeating,
       (SELECT COUNT(*) FROM shop_accounts s WHERE s.category_id = c.id) AS shops
     FROM categories c
     WHERE c.name <> ?
     ORDER BY c.sort_order, c.name`,
    [LOANS_CATEGORY],
  );
}

/** Adds a custom category at the end of the list. Returns { id, name, lastUsedAt }. */
export async function createCategory(db, rawName) {
  const { name, error } = validateCategoryName(rawName);
  if (error) {
    throw new Error(error);
  }

  const existing = await db.getFirstAsync('SELECT id FROM categories WHERE name = ?', [name]);
  if (existing) {
    throw new Error(`A category called "${name}" already exists.`);
  }

  const result = await db.runAsync(
    `INSERT INTO categories (name, is_default, sort_order, created_at)
     VALUES (?, 0, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM categories), ?)`,
    [name, Date.now()],
  );
  return { id: result.lastInsertRowId, name, lastUsedAt: null };
}

/** The category to change, refused when it is gone or built in (Income, Uncategorized, Loans). */
async function getChangeableCategory(db, id) {
  const category = await db.getFirstAsync('SELECT id, name FROM categories WHERE id = ?', [id]);
  if (!category) {
    throw new Error('This category was deleted.');
  }
  if (isBuiltInCategory(category.name)) {
    throw new Error(`${category.name} is a built-in category and cannot be changed.`);
  }
  return category;
}

/** Renames a category. The new name is cleaned and must not match another one, ignoring case. */
export async function renameCategory(db, id, rawName) {
  const { name, error } = validateCategoryName(rawName);
  if (error) {
    throw new Error(error);
  }
  await getChangeableCategory(db, id);
  // The name column ignores case, so "food" finds "Food".
  const clash = await db.getFirstAsync('SELECT id FROM categories WHERE name = ? AND id <> ?', [name, id]);
  if (clash) {
    throw new Error(`A category called "${name}" already exists.`);
  }
  await db.runAsync('UPDATE categories SET name = ? WHERE id = ?', [name, id]);
  return { id, name };
}

/** Hides a category from the pickers, or shows it again. Its entries keep it either way. */
export async function setCategoryHidden(db, id, hidden) {
  await getChangeableCategory(db, id);
  await db.runAsync('UPDATE categories SET is_hidden = ? WHERE id = ?', [hidden ? 1 : 0, id]);
}

/**
 * Moves everything that points at one category to another, then deletes the
 * first, all in one transaction: entries, templates, budgets, repeating
 * entries, shop accounts and remembered names. If both have a budget, the
 * target's limit is kept.
 */
export async function mergeCategory(db, fromId, intoId) {
  if (fromId === intoId) {
    throw new Error('Choose a different category.');
  }
  await getChangeableCategory(db, fromId);
  const into = await db.getFirstAsync('SELECT id, name FROM categories WHERE id = ?', [intoId]);
  if (!into || into.name.toLowerCase() === LOANS_CATEGORY.toLowerCase()) {
    throw new Error('Choose another category to move them to.');
  }
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync('UPDATE transactions SET category_id = ? WHERE category_id = ?', [intoId, fromId]);
    await txn.runAsync('UPDATE templates SET category_id = ? WHERE category_id = ?', [intoId, fromId]);
    // budgets.category_id is unique, so the moved limit is dropped when the target has its own.
    await txn.runAsync(
      'DELETE FROM budgets WHERE category_id = ? AND EXISTS (SELECT 1 FROM budgets WHERE category_id = ?)',
      [fromId, intoId],
    );
    await txn.runAsync('UPDATE budgets SET category_id = ? WHERE category_id = ?', [intoId, fromId]);
    await txn.runAsync('UPDATE repeating_entries SET category_id = ? WHERE category_id = ?', [intoId, fromId]);
    await txn.runAsync('UPDATE shop_accounts SET category_id = ? WHERE category_id = ?', [intoId, fromId]);
    await txn.runAsync('UPDATE name_memory SET category_id = ? WHERE category_id = ?', [intoId, fromId]);
    await txn.runAsync('DELETE FROM categories WHERE id = ?', [fromId]);
  });
}

/**
 * Deletes a category nothing uses. One with entries, templates, repeating
 * entries or shop accounts must be merged into another first (mergeCategory).
 */
export async function deleteCategory(db, id) {
  await getChangeableCategory(db, id);
  await db.withExclusiveTransactionAsync(async (txn) => {
    const used = await txn.getFirstAsync(
      `SELECT
         EXISTS (SELECT 1 FROM transactions WHERE category_id = ?)
         OR EXISTS (SELECT 1 FROM templates WHERE category_id = ?)
         OR EXISTS (SELECT 1 FROM repeating_entries WHERE category_id = ?)
         OR EXISTS (SELECT 1 FROM shop_accounts WHERE category_id = ?) AS used`,
      [id, id, id, id],
    );
    if (used.used) {
      throw new Error('This category is in use. Move what uses it to another category first.');
    }
    // Its budget goes with it; a remembered name simply forgets the category.
    await txn.runAsync('DELETE FROM budgets WHERE category_id = ?', [id]);
    await txn.runAsync('UPDATE name_memory SET category_id = NULL WHERE category_id = ?', [id]);
    await txn.runAsync('DELETE FROM categories WHERE id = ?', [id]);
  });
}
