import {snapshotRef} from '../domain/catalogue.js';

const pages = ['home','dashboard','library','notebook','import','prompt','settings'];

export function parseRoute(hash) {
  const [page,id] = hash.slice(1).split('/');
  return {page, id};
}

export function resolveRoute(hash, store) {
  const route = parseRoute(hash);
  if (pages.includes(route.page)) return {page:route.page};
  if (route.page === 'prepare' && snapshotRef(route.id)) return route;
  if (route.page === 'detail' && store.exam(route.id)) return route;
  const attempt = store.attempt(route.id);
  if (route.page === 'exam' && attempt) {
    return attempt.finishedAt === null ? route : {page:'results', id:route.id, redirect:true};
  }
  if (route.page === 'results' && attempt?.finishedAt != null) return route;
  return {page:'home'};
}

export function routeHash({page,id}) {
  return '#' + (id ? page + '/' + id : page);
}
