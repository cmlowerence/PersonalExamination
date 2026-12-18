import {STORAGE, freshDB, validateDB} from '../domain/backup.js';

const databaseName = 'personal-exam';
const collections = ['exams','attempts'];
const changedElsewhere = 'Data changed in another tab. Your latest action was not saved.';

const requestResult = request => new Promise((resolve,reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

function transactionResult(transaction) {
  return new Promise((resolve,reject) => {
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error || Error('Storage transaction aborted.'));
  });
}

function openDatabase() {
  const request = indexedDB.open(databaseName,1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('settings');
    for (const name of collections) request.result.createObjectStore(name,{keyPath:'id'});
  };
  return requestResult(request);
}

function writeRecords(records, before, after) {
  const remaining = new Map(before.map(record => [record.id,record]));
  for (const record of after) {
    const previous = remaining.get(record.id);
    if (!previous || JSON.stringify(record) !== JSON.stringify(previous)) records.put(record);
    remaining.delete(record.id);
  }
  for (const id of remaining.keys()) records.delete(id);
}

function librarySettings(data, revision) {
  return {revision,theme:data.theme,order:Object.fromEntries(collections.map(name => [name,data[name].map(record => record.id)]))};
}

export async function readLocalTheme() {
  const connection = await openDatabase();
  try {
    const tx = connection.transaction('settings');
    const saved = await requestResult(tx.objectStore('settings').get('library'));
    return saved?.theme ?? JSON.parse(localStorage.getItem(STORAGE) || '{}').theme;
  } finally { connection.close(); }
}

function replaceData(transaction, data) {
  for (const name of collections) {
    const records = transaction.objectStore(name);
    records.clear();
    for (const record of data[name]) records.put(record);
  }
}

export async function openLocalStore() {
  let connection, revision, recovery = null, migrating = false;
  let data = freshDB();
  let error = '';
  let pending = Promise.resolve();
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(databaseName) : null;

  function serial(work) {
    const result = pending.then(work);
    pending = result.catch(() => {});
    return result;
  }

  function load({initialize = false, validate = false} = {}) {
    const tx = initialize
      ? connection.transaction(['settings',...collections],'readwrite',{durability:'strict'})
      : connection.transaction(['settings',...collections]);
    const done = transactionResult(tx);
    const settings = tx.objectStore('settings');
    let next, nextRevision, loadError;
    const request = settings.get('library');
    request.onsuccess = () => {
      try {
        const saved = request.result;
        if (!saved) {
          if (!initialize) throw Error('Local library could not be found.');
          try { recovery = localStorage.getItem(STORAGE); }
          catch { /* IndexedDB can still work when LocalStorage is unavailable. */ }
          migrating = recovery !== null;
          next = migrating ? validateDB(JSON.parse(recovery)) : freshDB();
          nextRevision = 0;
          replaceData(tx,next);
          settings.put(librarySettings(next,nextRevision),'library');
          return;
        }
        if (!validate && saved.revision === revision) return;
        nextRevision = saved.revision;
        next = {...freshDB(),theme:saved.theme};
        for (const name of collections) {
          const get = tx.objectStore(name).getAll();
          get.onsuccess = () => {
            const order = saved.order?.[name];
            const byId = new Map(get.result.map(record => [record.id,record]));
            next[name] = order ? order.map(id => byId.get(id)) : get.result;
          };
        }
      } catch (cause) {
        loadError = cause;
        tx.abort();
      }
    };
    return done.catch(cause => { throw loadError || cause; }).then(() => {
      if (!next) return false;
      if (validate && !migrating) recovery = JSON.stringify(next);
      data = validate ? validateDB(next) : next;
      revision = nextRevision;
      return true;
    });
  }

  function update(change, fields = collections) {
    return serial(async () => {
      if (error) throw Error(error);
      const next = {...data};
      for (const name of fields) next[name] = structuredClone(data[name]);
      change(next);
      const tx = connection.transaction(['settings',...fields],'readwrite');
      const done = transactionResult(tx);
      const settings = tx.objectStore('settings');
      const request = settings.get('library');
      let conflict = false;
      request.onsuccess = () => {
        if (request.result?.revision !== revision) {
          conflict = true;
          tx.abort();
          return;
        }
        for (const name of fields) writeRecords(tx.objectStore(name),data[name],next[name]);
        settings.put(librarySettings(next,revision + 1),'library');
      };
      try { await done; }
      catch (cause) {
        if (conflict) throw Error(changedElsewhere);
        throw Error(`Local data could not be saved: ${cause.message}`);
      }
      data = next;
      revision++;
      channel?.postMessage(null);
    });
  }

  const store = {
    get data() { return data; },
    get recovery() { return error ? recovery : JSON.stringify(data); },
    get error() { return error; },
    exam: id => data.exams.find(exam => exam.id === id),
    attempt: id => data.attempts.find(attempt => attempt.id === id),
    reload: () => serial(() => connection ? load() : false),
    onChange(callback) { channel?.addEventListener('message',callback); },
    reportError(message) {
      recovery ??= JSON.stringify(data);
      error = message;
    },
    update,
    reset() {
      return serial(async () => {
        localStorage.removeItem(STORAGE);
        if (!connection) throw Error('Browser storage is unavailable.');
        const tx = connection.transaction(['settings',...collections],'readwrite');
        const done = transactionResult(tx);
        const settings = tx.objectStore('settings');
        const request = settings.get('library');
        request.onsuccess = () => {
          const empty = freshDB();
          replaceData(tx,empty);
          settings.put(librarySettings(empty,(request.result?.revision ?? -1) + 1),'library');
        };
        await done;
        channel?.postMessage(null);
      });
    }
  };

  try {
    connection = await openDatabase();
    connection.onversionchange = () => connection.close();
    await load({initialize:true,validate:true});
    if (migrating) {
      try { localStorage.removeItem(STORAGE); }
      catch { /* The committed IndexedDB library takes precedence on future opens. */ }
    }
    recovery = null;
  } catch (cause) {
    if (!recovery) {
      try { recovery = localStorage.getItem(STORAGE); } catch {}
    }
    error = `Local data could not be opened: ${cause.message}. Your original data has not been deleted.`;
  }
  return store;
}
