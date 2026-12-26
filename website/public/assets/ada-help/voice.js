'use strict';
globalThis.AdaVoice = (() => {
  // Rows run from least to most certain. Rotate separately at each level.
  const phrases = [
    ['I’m really not sure. Could you mean','This is a long shot. Are you asking','I may be way off. Did you mean','I’m struggling to place that. Is it','I have very little to go on. Could it be','I can’t quite tell. Were you asking','My first guess could be wrong. Is it','I might be missing the point. Is the question','I don’t quite follow. Could you be asking','I’m unsure where to start. Do you mean'],
    ['I’m only guessing. Is this your question','My best guess for now is','I’m unsure, but you might mean','One possibility is that you’re asking','I wonder if you might mean','This is a tentative guess. Did you mean','I may have misunderstood. Is it','There are a few possibilities. Could this be it','I’m not sure I caught that. Are you asking','Here’s a guess. Does this sound right'],
    ['I might be off, but are you asking','You might be wondering','I wonder whether you mean','I’m a little lost. Could it be','My tentative reading is','Perhaps you’re asking','A possible reading of your question is','I may need a hint. Do you mean','I’m not certain yet. Are you asking','Could the question be'],
    ['I suspect you may be asking','Maybe you want to know','I’m leaning towards this question','You could be asking','Is this close to what you mean','I think you might mean','My guess is that you’re wondering','Perhaps what you have in mind is','I’d tentatively put it this way','I may be close. Are you asking'],
    ['I think you’re getting at','My guess is that you mean','If I’m following you, you’re asking','Is this what you have in mind','It seems you may want to know','I think this might be your question','I’d read your question as','It sounds as though you might mean','Am I right in thinking you’re asking','This looks close to your question'],
    ['I think you want to know','I think you’re asking','It sounds like you mean','If I understand you, you’re asking','I think the question is','I take your question to be','I think you’re curious about this','I think you have this in mind','I’d say you’re asking','I hear your question as'],
    ['It sounds like you want to know','It seems you’re asking','I think I see what you mean','As I understand it, you’re asking','It looks like your question is','I think I’ve got the gist','You seem to be wondering','I believe you want to know','What I’m hearing is','I’d put your question this way'],
    ['I’m fairly sure you’re asking','I believe your question is','I’m pretty sure you mean','I’m reading your question as','It sounds to me like you’re asking','I think I’ve got your question','I’m fairly confident you mean','I think I understand what you’re asking','The question I hear is','I believe this is what you mean'],
    ['I’m confident you’re asking','I’m quite sure you mean','I understand your question to be','I’m pretty certain you’re asking','I’m confident this is your question','I see what you want to know','I’m quite sure you’re wondering','I understand what you mean','I’m confident you want to know','I see what you’re asking'],
    ['Okay so you want to know','Got it. You’re asking','You want to know','I see. Your question is','Right, you’re asking','I understand. You want to know','Okay, your question is','I’ve got it. You mean','You’re wondering','I see what you mean. You’re asking']
  ];
  const next = new Uint8Array(10);
  function say(score) {
    const level = Math.max(0, Math.min(9, Math.floor(score*10)));
    const text = phrases[level][next[level]];
    next[level]=(next[level]+1)%10;
    return text+':';
  }
  return {say,phrases};
})();
