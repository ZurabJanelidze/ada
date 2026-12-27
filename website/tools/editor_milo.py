"""Hosted editor only. The editor loads inference code, never training code."""
import json
from pathlib import Path

from build_reader import once

TOOLS = Path(__file__).resolve().parent


def build_predictor(labels):
    code = (TOOLS / 'milo.js').read_text(encoding='utf-8')
    return '// Generated from tools/milo.js and the strategy catalogue.\n' + once(
        code, '/* STRATEGY LABELS */[]', json.dumps(list(labels), ensure_ascii=True))


def milo_adviser(html, code):
    # The worker factory also runs on the page when workers are unavailable.
    marker = 'function createADAEngine(emit){'
    html = once(html, marker, code + '\n' + marker + '\n let miloRevision=null,rankMilo=null,rankTheorems=null;')
    marker = "     py.globals.set('_request',JSON.stringify(m));"
    html = once(html, marker, """     const {miloModel,...packet}=m;
     if(miloModel&&(m.seconds>0||m.createTheorem>0)){
       if(miloRevision!==miloModel.trainedAt){
         rankMilo=adaMilo.predictor(miloModel.rows);
         rankTheorems=miloModel.theorems?adaMilo.theoremPredictor(miloModel.theorems):null;
         miloRevision=miloModel.trainedAt
       }
       packet.miloRevision=miloRevision;
       packet.miloTheorems=!!rankTheorems;
       let advice;
       function suggest(line,items){
         if(typeof m.id!=='number'&&!/^(together|parallel)-/.test(m.id))return;
         if(advice?.line!==line)advice={kind:'milo',id:m.id,line,picks:[],theorems:[]};
         advice={...advice,...items};
         emit(advice)
       }
       if(rankTheorems)py.globals.set('_milo_theorems',(line,number,candidates)=>{
         try{
           const refs=rankTheorems(line,JSON.parse(candidates));
           if(refs.length)suggest(number,{theorems:refs.slice(0,3)});
           return JSON.stringify(refs)
         }catch{return '[]'}
       });
       py.globals.set('_milo_advice',(line,number)=>{
         try{
           const picks=rankMilo(adaMilo.shape(line));
           if(picks.length)suggest(number,{picks:picks.slice(0,3)});
           return JSON.stringify(picks)
         }catch{return '[]'}
       })
     }
     py.globals.set('_request',JSON.stringify(packet));""")
    marker = "        cache.search_engine=data.get('searchEngine') if data.get('searchEngine') in ('anna','cole','lisa','jake','iris','tess') else 'leo'"
    html = once(html, marker, marker + """
        cache.milo_revision=data.get('miloRevision')
        cache.milo_advice=_milo_advice if cache.milo_revision else None
        cache.milo_theorems=_milo_theorems if cache.milo_revision and data.get('miloTheorems') else None""")
    marker = "getattr(self,'search_engine','leo')!=getattr(self,'previous_engine','leo')):"
    html = once(html, marker, """getattr(self,'milo_revision',None)!=getattr(self,'previous_milo',None) or
                        """ + marker)
    marker = "            self.previous_engine=getattr(self,'search_engine','leo')"
    html = once(html, marker, marker + "\n            self.previous_milo=getattr(self,'milo_revision',None)")
    marker = "const limit=$('#limit'),insertToggle=$('#insertSteps');"
    storage = (TOOLS.parent / 'public/assets/milo-storage.js').read_text(encoding='utf-8')
    html = once(html, marker, storage + '\n' + (TOOLS / 'editor_milo.js').read_text(encoding='utf-8') + '\n' + marker)
    marker = "   if(m.kind==='search'){searchEvent(m);return}"
    html = once(html, marker, marker + "\n   if(m.kind==='milo'){showMiloAdvice(m);return}")
    marker = '<div id="banner"></div>'
    html = once(html, marker, marker + '\n       <details id="miloOutput" hidden><summary></summary><div></div></details>')
    html = once(html, '</head>', """<style data-editor-only>
#miloOutput{margin:6px 2px 10px;font-size:13px;line-height:1.45;color:var(--sub);overflow-wrap:anywhere}
#miloOutput summary{cursor:pointer;color:var(--teal);font-weight:600}
#miloOutput h4{margin:7px 0 0;font:inherit;font-weight:600}
#miloOutput ol{margin:2px 0;padding-left:24px}
</style>\n</head>""")
    marker = 'function edited(update){'
    html = once(html, marker, marker + "\n if(!applying)$('#miloOutput').hidden=true;")
    marker = 'function load(data,existing=false){'
    html = once(html, marker, marker + "\n $('#miloOutput').hidden=true;")
    marker = ' searching={started,id:m.id,line:m.line};'
    html = once(html, marker, marker + "\n if(task)$('#miloOutput').hidden=true;")
    marker = '   searchEngine:selectedSearchEngine(),targets,index:0,inserted:0};'
    html = once(html, marker, '   miloModel:currentMilo(),\n' + marker)
    marker = '       boolean:b.boolean,searchEngine:job.engine,seconds,watchSearch:true,batchPartial:true,'
    html = once(html, marker, marker + "\n       ...(b.miloModel?{miloModel:b.miloModel}:{}),")
    marker = '   if(task.single)scopeOneProof(task,message);'
    html = once(html, marker, marker + """
   if(message.seconds>0&&(!task.batch||!task.batch.writing)){
     const model=task.batch?task.batch.miloModel:currentMilo();
     if(model)message.miloModel=model
   }""")
    marker = ' <h3>Proof search</h3>'
    return once(html, marker, marker + """
 <p>To guide Leo, Anna, Cole, Lisa, Jake or Iris, open <a href="/milo" target="_blank" rel="noopener">Train Milo</a> from The Lab. Milo learns which earlier theorems were cited in proofs of similar statements. He also learns which strategies the engines used together. Training uses the latest fully checked public editions. If you have an older model, choose <b>Retrain Milo</b>. When signed in, you can use your account model on any device. Guest models stay in the browser that trained them. Turn on <b>Proof → Milo suggestions</b> in the editor. Milo can then give priority to theorems available at the current step, including inherited theorems. Tess plans simultaneous rewrites independently. See <b>Proof output</b> for suggestions and <b>Proof strategies</b> for the methods that succeeded. Explicit directions take precedence.</p>""")
