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
    html = once(html, marker, code + '\n' + marker + '\n let miloRevision=null,rankMilo=null;')
    marker = "     py.globals.set('_request',JSON.stringify(m));"
    html = once(html, marker, """     const {miloModel,...packet}=m;
     if(miloModel&&(m.seconds>0||m.createTheorem>0)){
       if(miloRevision!==miloModel.trainedAt){
         rankMilo=adaMilo.predictor(miloModel.rows);
         miloRevision=miloModel.trainedAt
       }
       packet.miloRevision=miloRevision;
       py.globals.set('_milo_advice',(line,number)=>{
         try{
           const picks=rankMilo(adaMilo.shape(line));
           if(picks.length&&typeof m.id==='number')
             emit({kind:'milo',id:m.id,line:number,picks:picks.slice(0,3)});
           return JSON.stringify(picks)
         }catch{return '[]'}
       })
     }
     py.globals.set('_request',JSON.stringify(packet));""")
    marker = "        cache.search_engine=data.get('searchEngine') if data.get('searchEngine') in ('anna','cole','lisa','jake','iris','tess') else 'leo'"
    html = once(html, marker, marker + """
        cache.milo_revision=data.get('miloRevision')
        cache.milo_advice=_milo_advice if cache.milo_revision else None""")
    marker = "getattr(self,'search_engine','leo')!=getattr(self,'previous_engine','leo')):"
    html = once(html, marker, """getattr(self,'milo_revision',None)!=getattr(self,'previous_milo',None) or
                        """ + marker)
    marker = "            self.previous_engine=getattr(self,'search_engine','leo')"
    html = once(html, marker, marker + "\n            self.previous_milo=getattr(self,'milo_revision',None)")
    marker = "const limit=$('#limit'),insertToggle=$('#insertSteps');"
    html = once(html, marker, (TOOLS / 'editor_milo.js').read_text(encoding='utf-8') + '\n' + marker)
    marker = "   if(m.kind==='search'){searchEvent(m);return}"
    html = once(html, marker, marker + "\n   if(m.kind==='milo'){showMiloAdvice(m);return}")
    marker = '<div id="banner"></div>'
    html = once(html, marker, marker + '\n       <details id="miloOutput" hidden><summary></summary><ol></ol></details>')
    html = once(html, '</head>', """<style data-editor-only>
#miloOutput{margin:6px 2px 10px;font-size:13px;line-height:1.45;color:var(--sub);overflow-wrap:anywhere}
#miloOutput summary{cursor:pointer;color:var(--teal);font-weight:600}
#miloOutput ol{margin:4px 0;padding-left:24px}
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
 <p>To guide Leo, Anna, Cole, Lisa, Jake or Iris, open <a href="/milo" target="_blank" rel="noopener">Train Milo</a> from The Lab. Training uses strategy records from the latest checked public editions. In this browser, turn on <b>Proof → Milo suggestions</b>. Milo ranks strategies by the shape of each goal and suggests combinations. Tess plans simultaneous rewrites independently. See <b>Proof output</b> for suggestions and <b>Proof strategies</b> for the methods that succeeded. Explicit directions take precedence.</p>""")
