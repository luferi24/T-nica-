// Acciones compartidas entre módulos: menú «…», agregar a apartados.
import { h, ic, actionSheet, sheet, row, promptDialog, toast } from '../ui.js';
import { collections } from '../store.js';

export function addToCollection(item) {
  const list = collections.list();
  const s = sheet({ title: 'Agregar a un apartado', size: 'medium' });
  const rows = [
    row({ icon: 'folderPlus', title: 'Nuevo apartado…', onClick: async () => {
      s.close(); const name = await promptDialog('Nuevo apartado', '', 'Ej. Repertorio del domingo');
      if (name) { const c = collections.create(name.trim()); collections.addItem(c.id, item); toast(`Agregado a «${c.name}»`, { icon: 'folder' }); }
    } }),
    ...list.map(c => row({ icon: 'folder', title: c.name, subtitle: c.items.length + ' elementos', onClick: () => { collections.addItem(c.id, item); s.close(); toast(`Agregado a «${c.name}»`, { icon: 'folder' }); } })),
  ];
  s.setContent(h('div.list', { style: 'margin-top:6px' }, rows));
}

/** Botón «…» para la barra de navegación. getItem() devuelve {title, subtitle, route, params, kind}. */
export function moreButton(getItem, extra = []) {
  return h('button.nav-btn', { type: 'button', 'aria-label': 'Más opciones', onclick: () => {
    const it = getItem();
    actionSheet({ title: it.title, actions: [
      ...extra.map(e => (typeof e === 'function' ? e() : e)).filter(Boolean),
      { label: 'Agregar a un apartado', icon: 'folderPlus', onClick: () => addToCollection(it) },
    ] });
  } }, ic('more'));
}
