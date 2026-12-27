(() => {
  'use strict';
  const el = key => document.getElementById('milo'+key);
  const number = new Intl.NumberFormat('en-GB');
  const percent = new Intl.NumberFormat('en-GB',{style:'percent',maximumFractionDigits:1});
  const count = (n, one, many=one+'s') => number.format(n)+' '+(n===1 ? one : many);
  const trained = new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short'});
  const train = el('Train'), cancel = el('Cancel'), clear = el('Clear'), remove = el('Remove');
  const storage = window.adaMiloStorage, retry = el('Retry');
  let controller = null, snapshot = null, pending = null, sequence = 0, changed = false;

  function notice(text, error=false) {
    el('Notice').toggleAttribute('data-error',error);
    el('Notice').textContent = text;
  }

  function combinations(model) {
    el('Paired').textContent = model.proofs
      ? 'Milo found '+count(model.strategies,'main strategy','main strategies')+' in '+count(model.proofs,'generated proof')+
        '. '+(model.paired ? count(model.paired,'proof')+' used a combination of strategies.' : 'Each proof has a single recorded strategy.')
      : 'No eligible proofs had a recorded strategy. Milo can still suggest theorems.';
    const table = el('Pairs'), rows = table.tBodies[0];
    el('Combinations').hidden = !model.pairs.length;
    rows.replaceChildren();
    for (const pair of model.pairs) {
      const row = rows.insertRow(), names = row.insertCell();
      for (const name of [pair.first, pair.second]) {
        const part = document.createElement('span');
        part.textContent = name;
        names.append(part);
      }
      row.insertCell().textContent = number.format(pair.count);
    }
  }

  function evaluation(prefix, available, test, match) {
    const scores = el(prefix+'Scores'), caption = el(prefix+'Validation');
    caption.hidden = !available;
    scores.hidden = !test?.size;
    caption.textContent = scores.hidden
      ? 'Testing requires eligible proofs from at least two theories.'
      : match;
    if (scores.hidden) return;
    for (const [index, hits] of [test.hits,test.baseline].entries()) {
      const line = scores.children[index], meter = line.querySelector('meter');
      line.querySelector('strong').textContent = number.format(hits)+' / '+number.format(test.size)+
        ' ('+percent.format(hits/test.size)+')';
      meter.max = test.size;
      meter.value = hits;
    }
  }

  function show(model) {
    el('Example').hidden = !!model;
    el('Upgrade').hidden = !model || !!model.theorems;
    el('Stats').hidden = el('Report').hidden = el('Saved').hidden = clear.hidden = !model;
    train.textContent = model ? 'Retrain Milo' : 'Train Milo';
    if (!model) return;
    el('Saved').textContent = 'Trained on '+trained.format(new Date(model.trainedAt))+'.'+
      (model.skipped ? ' Milo skipped '+count(model.skipped,'edition')+' without eligible proofs.' : '')+
      (model.failed ? ' Milo could not read '+count(model.failed,'edition')+'.' : '');
    const graph = model.theorems;
    el('Editions').textContent = number.format(model.editions);
    el('Citations').textContent = number.format(graph?.edges || 0);
    el('Proofs').textContent = number.format(model.proofs);
    el('Theorems').textContent = graph?.edges
      ? 'Milo grouped the cited theorems by the structure of their statements. He found '+
        count(graph.rows.length,'pattern')+' in '+count(graph.proofs,'proof')+' from '+
        count(graph.editions,'theory','theories')+'. Each proof counts once per pattern.'
      : 'Theorem suggestions require direct citations to earlier local or inherited theorems. Handwritten proofs count too.';
    evaluation('Theorem',graph?.edges,graph?.validation,
      'Both lists use only patterns available for the goal. A match means that a suggested pattern fits at least one theorem cited directly in the proof.');
    combinations(model);
    evaluation('',model.proofs,model.validation,
      'A match means that the list includes the main strategy recorded for that proof.');
  }

  function progress({done,total,title,proofs,dependencies,skipped,failed}) {
    if (!controller || controller.signal.aborted) return;
    const bar = el('Progress');
    if (total) {
      bar.max = total;
      bar.value = done;
    }
    el('Counts').textContent = [number.format(done)+' of '+count(total,'theory','theories'),
      count(dependencies || 0,'citation'),count(proofs,'strategy record'),skipped ? number.format(skipped)+' skipped' : '',
      failed ? number.format(failed)+' unreadable' : ''].filter(Boolean).join(' · ');
    notice(title || 'Training Milo…');
  }

  if (!window.adaMilo || !window.adaMiloTrain || !storage) {
    el('Location').hidden = true;
    notice('Could not load Milo. Please reload this page.',true);
    return;
  }

  function display(state) {
    snapshot = state;
    const account = !!state.owner;
    el('SignIn').hidden = account;
    el('Location').textContent = account
      ? 'Your ADA account stores the model. Sign in on any device to use it.'
      : 'Your model stays in this browser. Sign in before training to use it on other devices.';
    el('RemoveScope').textContent = account
      ? 'This removes Milo’s model from your account on all devices. Your theories and proofs will stay intact.'
      : 'This removes Milo’s model from this browser. Your theories and proofs will stay intact.';
    show(state.model);
    clear.hidden = !state.model && !state.revision;
  }

  function problem(error, label) {
    retry.hidden = false;
    retry.textContent = label;
    notice(error.message || 'Milo could not access your model. Please try again.', true);
  }

  async function refresh(warning='') {
    if (controller) { changed = true; return }
    const ticket = ++sequence;
    if (remove.open) remove.close('keep');
    pending = snapshot = null;
    train.disabled = true;
    clear.hidden = retry.hidden = el('SignIn').hidden = true;
    show(null);
    el('Location').textContent = 'Checking where to save your model…';
    notice(warning, !!warning);
    try {
      const state = await storage.load();
      if (ticket !== sequence) return;
      display(state);
      train.disabled = false;
    } catch (error) {
      if (ticket !== sequence) return;
      el('Location').textContent = 'Your saved model is unavailable.';
      problem(error, 'Retry loading');
    }
  }

  // Keep the original account and revision throughout training. Never
  // overwrite a newer model or silently retry into a different account.
  async function run(action) {
    if (controller || !snapshot) return;
    ++sequence;
    controller = new AbortController();
    const {signal} = controller;
    let warning = '';
    train.hidden = clear.hidden = retry.hidden = true;
    try {
      if (action === 'remove') {
        notice('Removing the model…');
        display(await storage.remove(snapshot));
        notice(snapshot.owner ? 'Model removed from your ADA account.' : 'Model removed from this browser.');
        return;
      }
      if (action === 'train') {
        pending = null;
        cancel.hidden = cancel.disabled = el('Training').hidden = false;
        el('Progress').removeAttribute('value');
        el('Counts').textContent = '';
        notice('Reading the public catalogue…');
        cancel.focus({preventScroll:true});
        pending = await window.adaMiloTrain.fitCatalogue(progress,signal);
        signal.throwIfAborted();
        if (changed) {
          warning = 'Your session or saved model changed during training. Milo did not save this result.';
          return;
        }
      }
      cancel.hidden = el('Training').hidden = true;
      notice(snapshot.owner ? 'Saving to your ADA account…' : 'Saving in this browser…');
      const saved = await storage.save(snapshot,pending,signal);
      display(saved);
      pending = null;
      const advice = saved.model.theorems?.edges
        ? (saved.model.proofs ? 'theorems and strategies' : 'theorems') : 'strategies';
      notice('Model saved '+(saved.owner ? 'to your ADA account' : 'in this browser')+
        '. Milo is ready to suggest '+advice+'.');
    } catch (error) {
      display(snapshot);
      if (signal.aborted) {
        pending = null;
        notice('Training cancelled.');
      } else if ([401,403,409].includes(error.status)) {
        pending = null;
        changed = true;
        warning = 'Your account or saved model changed. Milo has reloaded the current settings. Please try again.';
      } else if (pending) {
        problem(error, 'Retry saving');
      } else {
        notice(error.message || 'The operation could not finish. Please try again.',true);
      }
    } finally {
      controller = null;
      cancel.hidden = el('Training').hidden = true;
      train.hidden = false;
      if (changed) {
        changed = false;
        await refresh(warning);
      }
      if (document.activeElement===cancel || document.activeElement===document.body) train.focus({preventScroll:true});
    }
  }
  train.addEventListener('click',()=>run('train'));
  retry.addEventListener('click',()=>pending ? run('save') : refresh());
  cancel.addEventListener('click',() => {
    cancel.disabled = true;
    notice('Cancelling training…');
    controller?.abort();
  });
  clear.addEventListener('click',() => {
    remove.returnValue = '';
    remove.showModal();
  });
  remove.addEventListener('close',() => {
    if (remove.returnValue==='remove') {
      pending = null;
      run('remove');
    }
  });
  storage.subscribe(()=>refresh());
  window.addEventListener('pageshow',event=>{ if (event.persisted) refresh() });
  refresh();
})();
