"""Rename formulators without changing argument order or moving binders.

This is a migration of the published manuscripts. The templates below have
one [] for each argument in the original order, including the first variable
in a comprehension. Logical words, user-defined binders and titles stay put.
"""
import re
from functools import lru_cache
from pathlib import Path
import json

TITLES = {'Basic_Logic':'Principles','Basic_Theory_of_Sets':'Sets'}
def aliases(text):
    return re.sub(r'\b(Basic_Logic|Basic_Theory_[oO]f_Sets)\b',lambda m:TITLES[m[1].replace('_Of_','_of_')],text)

@lru_cache(20)
def symbols(table):
    rename={}
    for key,val in table:
        name=key.replace('[]','')
        if key==val:continue
        if not name.isidentifier() or key!=name+'[]'*key.count('[]') or key.count('[]')!=val.count('[]'):
            raise ValueError((key,val))
        if name in rename:raise ValueError('Duplicate source formulator '+name)
        rename[name]=val
    return rename, re.compile(r'(?<!\w)('+'|'.join(map(re.escape,sorted(rename,key=len,reverse=True)))+r')(?!\w)') if rename else None

def bracket_end(s,index):
    # The input is a checked ADA expression or a mathematical passage in a
    # comment. Quoted English text outside expressions is never reparsed.
    depth=1
    for i in range(index+1,len(s)):
        if s[i]==s[index]:depth+=1
        if s[i]==(']' if s[index]=='[' else ')'):
            depth-=1
            if not depth:return i
    return -1

def arguments(text):
    start=0
    stack=[]
    for i,c in enumerate(text):
        if c in '([{⟨':stack.append(c)
        elif c in ')]}⟩' and stack:stack.pop()
        elif c==',' and not stack:
            yield text[start:i].strip()
            start=i+1
    yield text[start:].strip()

def fill(token,args,raw):
    pieces=token.split('[]')
    acc=[pieces[0]]
    for i,v in enumerate(args,1):
        if raw:acc.extend(('[',v,']'))
        else:
            acc.append(',' if i>1 and not pieces[i-1] else '(')
            acc.append(v)
            if i==len(args) or pieces[i]:acc.append(')')
        acc.append(pieces[i])
    return ''.join(acc)

def apply(text,lookup,raw=False):
    names,rx=lookup
    if not rx:return text
    offset=0
    output=[]
    while match:=rx.search(text,offset):
        name=match[1]
        token=names[name]
        arity=token.count('[]')
        end=match.end()
        args=[]
        literal=raw or text[end:end+1]=='['
        if arity:
            if literal:
                while len(args)<arity and text[end:end+1]=='[':
                    close=bracket_end(text,end)
                    if close<0:break
                    args.append(text[end+1:close])
                    end=close+1
            elif text[end:end+1]=='(':
                close=bracket_end(text,end)
                if close>0:
                    args=list(arguments(text[end+1:close]))
                    end=close+1
            if len(args)!=arity:
                output.append(text[offset:match.end()])
                offset=match.end()
                continue
        output.append(text[offset:match.start()])
        written=fill(token,[apply(arg,lookup,literal)for arg in args],literal)
        if arity and not literal and re.search('[∧∨⇔⇒≠]',text) and (
                re.search(r'[∧∨⇔⇒≠]\s*$',text[:match.start()]) or re.match(r'\s*[∧∨⇔⇒≠]',text[end:])):
            written='('+written+')'
        output.append(written)
        offset=end
    output.append(text[offset:])
    return ''.join(output)

def rewrite_line(line,mapping):
    lookup=symbols(tuple(mapping.items()))
    line=aliases(line)
    # Keep the predicate inside a comprehension when it gains several
    # infix operators. The editor hides the argument delimiters in print.
    if 'Rect[][][]' in mapping:
        line=re.sub(r'\{(\w+)∈([^{}|]+)\|([^{}|]+)\}',r'{(\1)∈(\2)|(\3)}',line)
    if line.lstrip().startswith('#'):
        # These two introductions precede the declarations. Their
        # templates are only in scope from the following paragraph on.
        line=line.replace('The predicate {{N(x)}} restricts',r'The predicate $x\in\mathbb N$ restricts')
        line=line.replace('Thus {{Mul(a,b)}} consists of',r'Thus $a\cdot b$ consists of')
        if 'Plug[][][][][]' in mapping:
            for old,new in (
                ('Nil is empty and Cat concatenates.', 'ε denotes the empty word and a centred dot denotes concatenation.'),
                ('Split separates c', 'The splitting rule separates c'),
                ('Use Nil for a literal tree up to renaming, and Imp for citation.', 'Use the empty word for a literal tree up to renaming, and the colon for citation.'),
                ('In Plug(v,c,k,y,t),', 'When substituting in k,'),
                ('ArgumentIn(s,g,a,t) says that the word a returns t with s fixed and g given. Argument(a) takes the opening context to be empty.', 'With s fixed and g given, the argument word a returns t. An argument without a specified context starts in the empty context.'),
            ):
                line=line.replace(old,new)
        if 'LF[][][][]' in mapping:
            line=line.replace('The labels LF, RF, LM and RM follow Goswami, Janelidze and Manuell.', 'Goswami, Janelidze and Manuell denote the two Frobenius laws and the two modular laws by LF, RF, LM and RM, respectively.')
        # In comments only the expressions enclosed in double braces are
        # code. A set comprehension can end immediately before the braces.
        return re.sub(r'\{\{(.*?\}*)\}\}(?!\})',lambda m:'{{'+apply(m[1],lookup)+'}}',line)
    if line.startswith(('Theory ','// ')):return line
    # A result title such as “One” need not denote an operation.
    head=re.match(r'^((?:Formulators|Theorem(?:-Definition)?|Axiom(?:-Definition)?|Lemma|Proposition|Corollary|Notation) .*?\.\s+)',line)
    cut=head.end() if head else 0
    return line[:cut]+apply(line[cut:],lookup)

def rewrite_replay(value,mapping):
    lookup=symbols(tuple(mapping.items()))
    def rec(v):
        if isinstance(v,str):return apply(aliases(v),lookup,True)
        if isinstance(v,list):return [rec(i)for i in v]
        if isinstance(v,dict):return {k:rec(i)for k,i in v.items()}
        return v
    return rec(value)

def vocabulary():
    return json.loads(Path(__file__).with_name('vocabulary.json').read_text())

def relabel(text,removed):
    """Shift a local theorem label or a label on one of its proof steps."""
    if not removed:return text
    chapters={}
    for stamp in removed:
        root,item=stamp.split('.')
        chapters.setdefault(root,[]).append(int(item))
    def replace(m):
        chapter=m[1]
        if chapter not in chapters:return m[0]
        position=int(m[2])
        if position in chapters[chapter]:
            raise ValueError('Reference to a removed claim '+m[0]+' in '+text[:110])
        return chapter+'.'+str(position-sum(1 for item in chapters[chapter] if item<position))
    return re.sub(r'(?<![\w.])(\d+)\.(\d+)(?!\d)',replace,text)
