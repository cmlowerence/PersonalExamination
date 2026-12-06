import {element} from '../browser/dom.js';
import {confirmAction} from '../browser/components/feedback.js';
import {categoryLabel} from '../domain/catalogue.js';
import {clearValidationOnInput, requireField, resetValidatedForm} from './forms.js';
import {categoryRow, replaceOptions} from './views/workspace.js';

export function mountCategories({form, list, resetButton, catalogue, run, action, save}) {
  let edited = null;
  const {name, order, parentId} = form.elements;

  function fillParents() {
    const categories = catalogue.state?.categories ?? [];
    const parents = categories.filter(c => !c.parentId && c.id !== edited)
      .sort((a,b) => a.order - b.order || a.name.localeCompare(b.name));
    replaceOptions(parentId, [new Option('No parent (top-level)', ''), ...parents.map(c => new Option(c.name, c.id))]);
  }

  function reset() {
    edited = null;
    resetValidatedForm(form);
    fillParents();
    if (!catalogue.state) list.replaceChildren();
  }

  function edit(category) {
    edited = category.id;
    fillParents();
    name.value = category.name;
    parentId.value = category.parentId || '';
    order.value = category.order;
    name.focus();
  }

  async function remove(category) {
    if (!await confirmAction({
      title:'Delete category?', message:`Delete “${category.name}”? Only empty categories can be deleted.`,
      label:'Delete category', destructive:true
    })) return;
    await save({action:'deleteCategory', id:category.id});
    if (edited === category.id) reset();
    name.focus();
  }

  function render() {
    fillParents();
    const categories = catalogue.state.categories;
    const label = category => categoryLabel(categories, category);
    const sorted = [...categories].sort((a,b) => label(a).localeCompare(label(b)));
    const rows = sorted.map(category => categoryRow(category, label(category), [
      action('Edit', () => edit(category)),
      action('Delete', () => remove(category), 'danger')
    ]));
    list.replaceChildren(...(rows.length ? rows : [element('p','Create your first category above.','muted')]));
  }

  resetButton.addEventListener('click', () => run(() => {
    reset();
    name.focus();
  }, {source:resetButton}));
  form.addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      requireField(name, name.value.trim(), 'Enter a category name.');
      requireField(order, order.validity.valid, 'Enter a whole number from −10,000 to 10,000 for the sort order.');
      await save({action:'saveCategory', id:edited, name:name.value, parentId:parentId.value, order:order.valueAsNumber});
      reset();
    }, {source:event.submitter, title:'Couldn’t save the category'});
  });
  clearValidationOnInput(form);

  return {render, reset};
}
