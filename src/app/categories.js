// More > Categories & templates. A switch on top: Categories | Templates.
//   Categories: tap one for Rename, Hide from the pickers, Merge into another
//   category or Delete. Income and Uncategorized are built in and only show a note.
//   Templates: tap one to rename it, change its amount or category, or delete it.

import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { ErrorState, LoadingState } from '../components/basics/ScreenStates';
import { SegmentedControl } from '../components/basics/SegmentedControl';
import { CategoryManageList } from '../components/sections/CategoryManageList';
import { CategoryMenuSheet } from '../components/sections/CategoryMenuSheet';
import { TemplateManageList } from '../components/sections/TemplateManageList';
import { TemplateMenuSheet } from '../components/sections/TemplateMenuSheet';
import { colors, fontSize, spacing } from '../constants/theme';
import {
  createCategory,
  deleteCategory,
  listCategories,
  listCategoriesToManage,
  mergeCategory,
  renameCategory,
  setCategoryHidden,
} from '../db/categories';
import { deleteTemplate, listTemplates, updateTemplate } from '../db/templates';
import { moveQuestion } from '../domain/manageCategories';
import { pickableCategories } from '../domain/transactionForm';
import { useFocusQuery } from '../hooks/useFocusQuery';
import { askChoice, showError, showMessage } from '../utils/notify';

const TABS = [
  { value: 'categories', label: 'Categories' },
  { value: 'templates', label: 'Templates' },
];

export default function CategoriesScreen() {
  const db = useSQLiteContext();
  const loader = useCallback(async () => {
    const [manage, all, templates] = await Promise.all([
      listCategoriesToManage(db),
      listCategories(db),
      listTemplates(db),
    ]);
    return { manage, all, templates };
  }, [db]);
  const { data, error, reload } = useFocusQuery(loader);
  const [tab, setTab] = useState('categories');
  // The id of the category or template whose sheet is open.
  const [openCategoryId, setOpenCategoryId] = useState(null);
  const [openTemplateId, setOpenTemplateId] = useState(null);

  if (error) {
    return <ErrorState onRetry={reload} />;
  }
  if (!data) {
    return <LoadingState />;
  }

  // Looked up on every load, so the sheet shows fresh counts and names.
  const openCategory = data.manage.find((category) => category.id === openCategoryId) ?? null;
  const openTemplate = data.templates.find((template) => template.id === openTemplateId) ?? null;
  const closeCategory = () => setOpenCategoryId(null);

  async function rename(name) {
    const renamed = await renameCategory(db, openCategory.id, name);
    closeCategory();
    reload();
    showMessage(`Renamed to ${renamed.name}`);
  }

  async function setHidden(hidden) {
    try {
      await setCategoryHidden(db, openCategory.id, hidden);
      closeCategory();
      reload();
      showMessage(
        hidden ? `${openCategory.name} is hidden from the pickers` : `${openCategory.name} is back in the pickers`,
      );
    } catch (hideError) {
      showError('Could not change the category', hideError);
    }
  }

  async function moveInto(target) {
    const from = openCategory;
    const choice = await askChoice('Move and delete?', moveQuestion(from.name, target.name, from), [
      { text: 'Cancel', value: null, style: 'cancel' },
      { text: 'Move and delete', value: 'move', style: 'destructive' },
    ]);
    if (choice !== 'move') {
      return;
    }
    try {
      await mergeCategory(db, from.id, target.id);
      closeCategory();
      reload();
      showMessage(`${from.name} merged into ${target.name}`);
    } catch (mergeError) {
      showError('Could not merge the category', mergeError);
    }
  }

  async function deleteUnused() {
    const category = openCategory;
    const choice = await askChoice('Delete this category?', `${category.name} is not used, so nothing else changes.`, [
      { text: 'Cancel', value: null, style: 'cancel' },
      { text: 'Delete', value: 'delete', style: 'destructive' },
    ]);
    if (choice !== 'delete') {
      return;
    }
    try {
      await deleteCategory(db, category.id);
      closeCategory();
      reload();
      showMessage(`${category.name} deleted`);
    } catch (deleteError) {
      showError('Could not delete the category', deleteError);
    }
  }

  // Changes only what is given and keeps the rest of the template.
  async function saveTemplateChanges(changes) {
    const template = openTemplate;
    await updateTemplate(db, template.id, {
      name: template.name,
      amountPaise: template.amountPaise,
      categoryId: template.categoryId,
      ...changes,
    });
    setOpenTemplateId(null);
    reload();
    showMessage('Template saved');
  }

  async function removeTemplate() {
    const template = openTemplate;
    const choice = await askChoice(
      'Delete template?',
      `"${template.name}" will be removed. Your saved transactions are not affected.`,
      [
        { text: 'Cancel', value: null, style: 'cancel' },
        { text: 'Delete', value: 'delete', style: 'destructive' },
      ],
    );
    if (choice !== 'delete') {
      return;
    }
    try {
      await deleteTemplate(db, template.id);
      setOpenTemplateId(null);
      reload();
      showMessage('Template deleted');
    } catch (deleteError) {
      showError('Could not delete the template', deleteError);
    }
  }

  async function addCategory(name) {
    const category = await createCategory(db, name);
    reload();
    return category;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <SegmentedControl options={TABS} value={tab} onChange={setTab} />

      {tab === 'categories' ? (
        <>
          <Text style={styles.muted}>
            Add a category, or tap one to rename, hide, merge or delete it. Hidden ones stay on their entries.
          </Text>
          <CategoryManageList
            categories={data.manage}
            onOpen={(category) => setOpenCategoryId(category.id)}
            onAdd={addCategory}
          />
        </>
      ) : (
        <TemplateManageList templates={data.templates} onOpen={(template) => setOpenTemplateId(template.id)} />
      )}

      {openCategory ? (
        <CategoryMenuSheet
          key={openCategory.id}
          category={openCategory}
          targets={pickableCategories(data.all).filter((category) => category.id !== openCategory.id)}
          onClose={closeCategory}
          onRename={rename}
          onSetHidden={setHidden}
          onMove={moveInto}
          onDelete={deleteUnused}
        />
      ) : null}
      {openTemplate ? (
        <TemplateMenuSheet
          key={openTemplate.id}
          template={openTemplate}
          categories={pickableCategories(data.all, [openTemplate.categoryId])}
          onClose={() => setOpenTemplateId(null)}
          onSave={saveTemplateChanges}
          onDelete={removeTemplate}
          onCreateCategory={addCategory}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl },
  muted: { fontSize: fontSize.sm, color: colors.textMuted },
});
