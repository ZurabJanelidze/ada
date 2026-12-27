(() => {
  'use strict';
  const el = key => document.getElementById('milo'+key);
  const number = new Intl.NumberFormat('en-GB');
  const percent = new Intl.NumberFormat('en-GB',{style:'percent',maximumFractionDigits:1});
  const count = (n, one, many=one+'s') => number.format(n)+' '+(n===1 ? one : many);
  const trained = new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short'});
  const train = el('Train'), cancel = el('Cancel'), clear = el('Clear'), remove = el('Remove');
  let controller = null;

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
    el('Saved').textContent = 'Trained in this browser on '+trained.format(new Date(model.trainedAt))+'.'+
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

  if (!window.adaMilo || !window.adaMiloTrain) {
    notice('Could not load Milo. Please reload this page.',true);
    return;
  }
  train.addEventListener('click',async () => {
    if (controller) return;
    controller = new AbortController();
    const {signal} = controller;
    train.hidden = clear.hidden = true;
    cancel.hidden = cancel.disabled = el('Training').hidden = false;
    el('Progress').removeAttribute('value');
    el('Counts').textContent = '';
    notice('Reading the public catalogue…');
    cancel.focus({preventScroll:true});
    try {
      const saved = await window.adaMiloTrain.train(progress,signal);
      show(saved);
      const advice = saved.theorems?.edges
        ? (saved.proofs ? 'theorems and strategies' : 'theorems') : 'strategies';
      notice('Training complete. Milo is ready to suggest '+advice+'.');
    } catch (error) {
      show(window.adaMilo.load());
      if (signal.aborted) notice('Training cancelled.');
      else notice(error.message || 'Training could not finish. Please try again.',true);
    } finally {
      controller = null;
      cancel.hidden = el('Training').hidden = true;
      train.hidden = false;
      if (document.activeElement===cancel || document.activeElement===document.body) train.focus({preventScroll:true});
    }
  });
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
    if (remove.returnValue!=='remove') return;
    try {
      window.adaMilo.clear();
      show(null);
      notice('Model removed from this browser.');
      train.focus({preventScroll:true});
    } catch (error) {
      notice(error.message || 'The model could not be removed.',true);
    }
  });
  window.addEventListener('storage',event => {
    if (controller || (event.key!==null && event.key!==window.adaMilo.key)) return;
    if (remove.open) remove.close('keep');
    show(window.adaMilo.load());
    notice('Milo’s model changed in another tab.');
  });
  show(window.adaMilo.load());
  train.disabled = false;
})();
