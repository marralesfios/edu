const macbox = document.getElementById("macbox") as HTMLElement;
class Scanner{
    private s: string;
    private n: number;
    constructor(s: string){
        this.s = s;
        this.n = 0;
    }
    peek(){
        return this.s[this.n] as string | undefined;
    }
    peek2(){
        return this.s[this.n+1] as string | undefined;
    }
    next(){
        return this.s[this.n++] as string | undefined;
    }
    scan(re: RegExp){
        re.lastIndex = this.n;
        const match = re.exec(this.s);
        if(match === null){
            return null;
        }else{
            this.n = re.lastIndex;
            return match[0];
        }
    }
    scan_peek_opt(re: RegExp): [string,string|undefined]{
        re.lastIndex = this.n;
        const match = re.exec(this.s);
        if(match === null){
            return ["",this.peek()];
        }else{
            return [match[0],this.s[re.lastIndex]];
        }
    }
    scanfor(re: RegExp){
        let s = "";
        let ch: string | undefined;
        while((ch = this.s[this.n]) !== undefined && re.test(ch)){
            this.n++;
            s += ch;
        }
        return s;
    }
    back_n(n: number){
        this.n -= n;
    }
    skip_n(n: number){
        this.n += n;
    }
    skip(){
        ++this.n;
    }
    next_n(n: number){
        const sub = this.s.substring(this.n,this.n+n);
        this.n += n;
        return sub;
    }
    scans(s: string){
        return this.s.indexOf(s,this.n) - this.n;
    }
    rdident_raw(){
        // "undefined" has no digits so this is fine
        if(/\d/.test(this.s[this.n])) return "";
        let s = "";
        let c: string;
        while(/\w|\p{XID_Continue}/v.test(c = this.s[this.n] ?? " ")){
            s += c;
            ++this.n;
        }
        return s;
    }
    rest(){
        const s = this.s.substring(this.n);
        this.n = this.s.length;
        return s;
    }
    get src(){
        return this.s;
    }
};
function rdspn(el: HTMLElement,text: string,...cls: string[]){
    if(text.length === 0) throw new Error("internal error");
    const spn = document.createElement("span");
    spn.classList.add(...cls);
    spn.textContent = text;
    el.append(rblnk());
    el.append(spn);
    return spn;
}
class Formatter{
    private src: Scanner;
    private el: HTMLElement;
    private errel: HTMLElement;
    private err_pending: boolean = false;
    constructor(src: string,el: HTMLElement,errel: HTMLElement){
        this.src = new Scanner(src);
        this.el = el;
        this.errel = errel;
    }
    skipwspc(){
        let ws = "";
        while(this.src.peek() === " "){
            ws += " ";
            this.src.skip();
        }
        if(ws.length > 0) this.add(ws);
    }
    rdident_raw(){
        return this.src.rdident_raw();
    }
    rdgarbage(){
        const rest = this.src.rest();
        if(rest.length > 0){
            this.err(rest,"trailing garbage");
        }else if(this.err_pending){
            this.spn(" ","err");
        }
    }
    add(t: string){
        if(t.length === 0) throw new Error("internal error");
        if(this.err_pending){
            this.err_pending = false;
            this.spn(t,"err");
        }else{
            this.el.append(t);
        }
    }
    peek(){
        return this.src.peek();
    }
    peek2(){
        return this.src.peek2();
    }
    back_n(n: number){
        this.src.back_n(n);
    }
    skip_n(n: number){
        this.src.skip_n(n);
    }
    scanfor(re: RegExp){
        return this.src.scanfor(re);
    }
    scan(re: RegExp){
        return this.src.scan(re);
    }
    skip(){
        this.src.skip();
    }
    spn(text: string,...cls: string[]){
        if(text.length === 0) throw new Error("internal error");
        const spn = document.createElement("span");
        spn.classList.add(...cls);
        if(this.err_pending){
            spn.classList.add("err");
            this.err_pending = false;
        }
        spn.textContent = text;
        this.el.append(spn);
        return spn;
    }
    spenter(cls: string){
        const spn = document.createElement("span");
        spn.classList.add(cls);
        this.el.append(spn);
        this.el = spn;
    }
    spleave(){
        this.el = this.el.parentElement!;
    }
    err(text: string,msg: string){
        if(text.length === 0) throw new Error("internal error");
        this.err_pending = false;
        this.adderr(msg);
        return this.spn(text,"err");
    }
    spnerr(cls: string,text: string,msg: string){
        if(text.length === 0) throw new Error("internal error");
        const spn = document.createElement("span");
        spn.classList.add(cls,"err");
        this.err_pending = false;
        spn.textContent = text;
        this.el.append(spn);
        this.adderr(msg);
    }
    errnext(msg: string){
        this.err_pending = true;
        this.adderr(msg);
    }
    adderr(msg: string){
        const el = document.createElement("span");
        el.textContent = msg;
        el.classList.add("errmsg");
        this.errel.append(el);
    }
    errall(msg: string){
        this.el.classList.add("err");
        this.adderr(msg);
    }
    get scanner(){
        return this.src;
    }
    get elt(){
        return this.el;
    }
};
type SourceToken = {type: "identifier" | "number" | "punctuator" | "miscellaneous" | "text-literal" | "blue",data: string} | {type: "paste",data: "##" | "%:%:"} | {type: "placemark",data: ""};
type Token = SourceToken | {type: "parameter" | "raw-parameter" | "stringize",data: number} | {type: "vaopt",vaind: number,data: Token[]};
function scan_pptok(s: Scanner): {token: SourceToken,error: string | null} | null{
    let [encoding_prefix,ch] = s.scan_peek_opt(/u8|u|U|L/y);
    if(ch === undefined) return null;
    if(ch === "'" || ch === "\""){
        s.skip_n(encoding_prefix.length);
        // character-literal | string-literal
        s.skip();
        let lit = "";
        let rel: number;
        while((rel = s.scans(ch)) > 0){
            lit += s.next_n(rel-1);
            const escchar = s.next()!;
            lit += escchar;
            if(escchar !== "\\"){
                break;
            }else{
                lit += ch;
                s.skip();
            }
        }
        if(rel < 0){
            return {token: {type: "text-literal",data: encoding_prefix + ch + lit + s.rest()},error: "Unterminated "+(ch=="'"?"character":"string")+" literal"};
        }else{
            s.skip();
            return {token: {type: "text-literal",data: encoding_prefix + ch + lit + ch},error: null};
        }
    }else{
        ch = s.peek()!;
        if(/[a-zA-Z_]|\p{XID_Start}/v.test(ch)){
            // identifier
            return {token: {"type": "identifier",data: s.rdident_raw()},error: null};
        }else if(/[.0-9]/.test(ch)){
            // pp-number
            s.skip();
            // digit | . digit
            let num = ch + s.scanfor(/[0-9]/);
            // (other)
            let lastch = "";
            while((ch = s.peek()) !== undefined){
                if(/\w|\p{XID_Continue}|\./v.test(ch)){
                    num += ch;
                }else if(ch === "'"){
                    const digit_or_nondigit = s.peek();
                    if(digit_or_nondigit === undefined || !/\w/.test(digit_or_nondigit)){
                        return {token: {type: "number",data: num},error: "A number cannot end in '"};
                    }
                    num += digit_or_nondigit;
                }else if((ch === "+" || ch === "-") && /[eEpP]/.test(lastch)){
                    num += ch;
                }else{
                    break;
                }
                lastch = ch;
                s.skip();
            }
            return {token: {type: "number",data: num},error: null};
        }else{
            const punct = s.scan(/#(?:#?)|<:|:>|<%|%>|%:(?:%:)?|->|\+\+|--|&&|\|\||!=|::|\.\.\.|(?:<<|>>|[+*/%&^|<>=-])=?|[[\](){}.~!?:;,]/y);
            if(punct !== null){
                if(punct === "##" || punct === "%:%:"){
                    return {token: {type: "paste",data: punct},error: null};
                }else{
                    return {token: {type: "punctuator",data: punct},error: null};
                }
            }else{
                s.skip();
                return {token: {type: "miscellaneous",data: ch},error: null};
            }
        }
    }
}
class MacroDefinition{
    private parv = new Map<string,number>();
    private pseq: {ind: number,vaopt: boolean}[] = [];
    private pc: number = 0;
    private vari: boolean = false;
    private func: boolean;
    private tokens: Token[];
    constructor(s: Formatter){
        if(this.func = (s.peek() === "(")){
            s.add(s.peek()!);
            s.skip();
            let ch: string | undefined;
            let trail: HTMLElement | null | undefined = undefined;
            ploop:
            while(true){
                s.skipwspc();
                switch(ch = s.peek()){
                    case undefined:
                        s.err(" ","Unexpected end of input when reading the macro parameter list");
                        break ploop;
                    case ",":
                        s.skip();
                        trail = s.err(",","Empty macro parameter is not allowed");
                        continue;
                    case ")":
                        if(trail != null){
                            trail.classList.add("err");
                            s.adderr("Trailing comma is not allowed");
                        }
                        s.add(")");
                        s.skip();
                        break ploop;
                    case ".":
                        if(trail === null){
                            s.errnext("Missing comma");
                        }
                        const ell = s.scanfor(/[.\w]/);
                        if(ell === "..."){
                            ++this.pc;
                            this.vari = true;
                            const elle = s.spn("...","mp");
                            s.skipwspc();
                            ch = s.peek();
                            if(ch === ","){
                                elle.classList.add("err");
                                s.adderr("ellipsis must be the last parameter");
                                trail = s.spn(ch);
                                s.skip();
                                continue;
                            }
                        }else{
                            s.err(ell,"ellipsis expected");
                        }
                        break;
                    default:
                        if(/[a-zA-Z_]/.test(ch)){
                            if(trail === null){
                                s.errnext("Missing comma");
                            }
                            const pn = s.rdident_raw();
                            const pnel = s.spn(pn,"mp");
                            if(this.parv.has(pn)){
                                pnel.classList.add("err");
                                s.adderr(`Duplicate parameter ${pn}`);
                            }else{
                                this.parv.set(pn,this.pc);
                            }
                            ++this.pc;
                            s.skipwspc();
                            ch = s.peek();
                            if(ch === ","){
                                trail = s.spn(ch);
                                s.skip();
                                continue;
                            }
                        }else{
                            s.err(ch,`Unexpected ${ch} when reading macro parameter`);
                            s.skip();
                            trail = undefined;
                            continue;
                        }
                }
                trail = null;
            }
        }else s.skipwspc();
        this.tokens = [];
        this.scan(this.tokens,s,false);
    }
    get is_func(){
        return this.func;
    }
    get replist(): Token[]{
        return this.tokens;
    }
    get parc(){
        return this.pc;
    }
    get resorder(){
        return this.pseq;
    }
    get isva(){
        return this.vari;
    }
    private scan(tokens: Token[],s: Formatter,nested: boolean){
        let paren: number = 0;
        tokproc:
        while(true){
            s.skipwspc();
            const pptok = scan_pptok(s.scanner);
            if(pptok === null) return false;
            if(pptok.error !== null) s.errnext(pptok.error);
            switch(pptok.token.type){
                case "identifier": {
                    const idt = pptok.token.data;
                    const par = this.parv.get(idt);
                    const israw = tokens.length !== 0 && tokens[tokens.length-1].type === "paste";
                    const partype = (israw ? "raw-parameter" : "parameter");
                    if(par !== undefined){
                        tokens.push({type: partype,data: par});
                        if(!israw) this.pseq.push({ind: par,vaopt: nested});
                        s.spn(idt,"mp");
                        continue tokproc;
                    }else if(idt === "__VA_ARGS__"){
                        if(this.vari){
                            s.spn(idt,"mp");
                            this.pseq.push({ind: this.pc-1,vaopt: nested});
                        }else{
                            s.spnerr("mp",idt,"__VA_ARGS__ in non-variadic macro");
                        }
                        tokens.push({type: partype,data: this.pc-1});
                        continue tokproc;
                    }else if(idt === "__VA_OPT__"){
                        s.spenter("mp");
                        if(!this.vari){
                            s.errnext("__VA_OPT__ in non-variadic macro");
                        }
                        if(nested){
                            s.errnext("__VA_OPT__ cannot be nested");
                        }
                        this.pseq.push({ind: this.pc-1,vaopt: nested});
                        s.add(idt);
                        s.skipwspc();
                        let ch = s.peek();
                        if(ch === "("){
                            s.add(ch);
                            s.skip();
                            const subseq: Token[] = [];
                            s.spenter("pp");
                            const closed = this.scan(subseq,s,true);
                            s.spleave();
                            tokens.push({type: "vaopt",vaind: this.pc-1,data: subseq});
                            if(closed){
                                s.add(")");
                            }else{
                                s.err( " ","right parenthesis expected to close __VA_OPT__");
                            }
                            s.spleave();
                        }else{
                            s.spleave();
                            s.errnext("left parenthesis expected after __VA_OPT__");
                        }
                        continue tokproc;
                    }else{
                        s.add(idt);
                    }
                    break;
                }
                case "punctuator":
                    switch(pptok.token.data){
                        case (this.func ? "#" : ""): case "%:":
                            s.spenter("ms");
                            s.add(pptok.token.data);
                            s.skipwspc();
                            const idt = s.rdident_raw();
                            if(idt.length === 0){
                                s.errall("Parameter expected after #");
                            }else if(idt === "__VA_ARGS__"){
                                if(this.vari){
                                    s.add(idt);
                                    tokens.push({type: "stringize",data: this.pc-1});
                                }else{
                                    s.err(idt,"__VA_ARGS__ in non-variadic macro");
                                }
                            }else{
                                const par = this.parv.get(idt);
                                if(par !== undefined){
                                    tokens.push({type: "stringize",data: par});
                                    s.add(idt);
                                }else{
                                    s.back_n(idt.length);
                                    s.errnext(`${idt} is not the name of a parameter`);
                                }
                            }
                            s.spleave();
                            continue tokproc;
                        case "(":
                            s.spn(pptok.token.data,"punct");
                            ++paren;
                            break;
                        case ")":
                            if(--paren < 0 && nested) return true;
                            s.spn(pptok.token.data,"punct");
                            break;
                        default:
                            s.spn(pptok.token.data,"punct");
                            break;
                    }
                    break;
                case "paste":
                    s.spn(pptok.token.data,"tp");
                    if(tokens.length !== 0 && tokens[tokens.length-1].type === "parameter"){
                        tokens[tokens.length-1].type = "raw-parameter";
                        this.pseq.pop();
                    }
                    break;
                case "miscellaneous":
                    s.add(pptok.token.data);
                    break;
                case "number":
                    s.spn(pptok.token.data,"num");
                    break;
                case "text-literal":
                    s.spn(pptok.token.data,"tlit");
                    break;
            }
            tokens.push(pptok.token);
        }
    }
};
class DummyHead{
    next: RowInfo;
    constructor(ri: RowInfo){
        this.next = ri;
        ri.prev = this;
    }
};
class RowInfo{
    private el: HTMLTableRowElement;
    private inp: HTMLInputElement;
    private outp: HTMLDivElement;
    private err: HTMLDivElement;
    private elab: HTMLDivElement;
    prev!: RowInfo | DummyHead;
    next: RowInfo | null;
    constructor(el: HTMLTableRowElement, i: HTMLInputElement,o: HTMLDivElement,e: HTMLDivElement,l: HTMLDivElement){
        this.el = el;
        this.inp = i;
        this.outp = o;
        this.err = e;
        this.elab = l;
        this.next = null;
    }
    after(nri: RowInfo){
        this.el.after(nri.el);
        nri.next = this.next;
        if(this.next !== null){
            this.next.prev = nri;
        }
        this.next = nri;
        nri.prev = this;
    }
    before(nri: RowInfo){
        this.el.before(nri.el);
        nri.prev = this.prev;
        if(this.prev !== null){
            this.prev.next = nri;
        }
        this.prev = nri;
        nri.next = this;
    }
    remove(){
        if(this.prev !== null){
            this.prev.next = this.next;
        }
        if(this.next !== null){
            this.next.prev = this.prev;
        }
        this.el.remove();
    }
    get input(){
        return this.inp;
    }
    get output(){
        return this.outp;
    }
    get error(){
        return this.err;
    }
    get elaboration(){
        return this.elab;
    }
    get outer(){
        return this.el;
    }
};
function render_srcpptok(tok: SourceToken,to: Formatter){
    switch(tok.type){
        case "identifier":
        case "miscellaneous":
            to.add(tok.data);
            break;
        case "number":
            to.spn(tok.data,"num");
            break;
        case "punctuator":
            to.spn(tok.data,"punct");
            break;
        case "paste":
            to.spn(tok.data,"tp");
            break;
        case "text-literal":
            to.spn(tok.data,"tlit");
            break;
        case "blue":
            to.spn(tok.data,"mx");
            break;
    }
}
function render_pptok(tok: SourceToken,to: HTMLElement){
    switch(tok.type){
        case "identifier":
        case "miscellaneous":
            rdspn(to,tok.data);
            break;
        case "number":
            rdspn(to,tok.data,"num");
            break;
        case "punctuator":
            rdspn(to,tok.data,"punct");
            break;
        case "paste":
            rdspn(to,tok.data,"tp");
            break;
        case "text-literal":
            rdspn(to,tok.data,"tlit");
            break;
        case "blue":
            rdspn(to,tok.data,"mx");
            break;
    }
}
function render_replist(replist: readonly SourceToken[],to: HTMLElement){
    const el = document.createElement("span");
    el.classList.add("me");
    for(const reptok of replist){
        render_pptok(reptok,el);
    }
    to.append(el);
}
type TSStackFrame = {tokens: SourceToken[],pos: number,blue: string};
class TokenScanner{
    private stack: TSStackFrame[];
    constructor(seq: SourceToken[]){
        this.stack = [{tokens: seq,pos: 0,blue: ""}];
    }
    private top(): TSStackFrame{
        return this.stack[this.stack.length-1];
    }
    push(toks: SourceToken[],blue: string){
        if(toks.length > 0){
            this.stack.push({tokens: toks,pos: 0,blue});
        }
    }
    is_blue(tok: string): boolean{
        for(const f of this.stack){
            if(f.blue === tok) return true;
        }
        return false;
    }
    rest(): SourceToken[]{
        const arr: SourceToken[] = [];
        for(let y=this.stack.length;y--;){
            const frame = this.stack[y];
            for(let x=frame.pos;x<frame.tokens.length;++x){
                arr.push(frame.tokens[x]);
            }
        }
        return arr;
    }
    peek(): SourceToken | undefined{
        return this.top().tokens[this.top().pos] as SourceToken | undefined;
    }
    next(): SourceToken | undefined{
        const tok = this.peek();
        this.skip();
        return tok;
    }
    skip(){
        const top = this.top();
        ++top.pos;
        while(this.top().pos >= this.top().tokens.length && this.stack.length > 1) this.stack.pop();
    }
};
function stringize(seq: SourceToken[]){
    let s = "";
    for(const tok of seq){
        s += tok.data;
    }
    return `"${s.replaceAll(/[\\"]/g,"\\$&")}"`;
}
function placemark(dst: SourceToken[],toks: SourceToken[]){
    if(toks.length === 0){
        dst.push({type: "placemark",data: ""});
    }else{
        dst.push(...toks);
    }
}
function expandargs(sseq: Token[],args: PPSteppedArg[]){
    const dst: SourceToken[] = [];
    let paste_at: number = -1;
    for(let i=0;i<sseq.length;++i){
        const tok = sseq[i];
        switch(tok.type){
            case "vaopt":
                if(args[tok.vaind].expanded.length > 0){
                    placemark(dst,expandargs(tok.data,args));
                }else{
                    dst.push({type: "placemark",data: ""});
                }
                break;
            case "parameter":
                placemark(dst,args[tok.data].expanded);
                break;
            case "raw-parameter":
                placemark(dst,args[tok.data].unexpanded);
                break;
            case "stringize":
                dst.push({type: "text-literal",data: stringize(args[tok.data].unexpanded)});
                break;
            case "paste":
                if(paste_at !== -1) throw new ExpansionError("This interpreter does not support ## ##. Note that its real behavior is also implementation-defined.");
                if(dst.length === 0) throw new ExpansionError("Missing left operand to ##");
                paste_at = dst.length - 1;
                continue;
            default:
                dst.push(tok);
                break;
        }
        if(paste_at !== -1){
            const before = dst[paste_at];
            const after = dst[paste_at+1];
            if(before.type === "placemark" && after.type === "placemark"){
                dst.splice(paste_at,2,before);
            }else{
                const scn = new Scanner(before.data + after.data);
                const pptok = scan_pptok(scn);
                if(pptok === null) throw new Error("internal error");
                if(pptok.error !== null) throw new ExpansionError(`Token pasting did not produce a valid token: ${pptok.error}`);
                if(scn.peek() !== undefined) throw new ExpansionError(`Token pasting did not produce a single token, trailing "${scn.rest()}" in "${scn.src}"`);
                dst.splice(paste_at,2,pptok.token);
            }
            paste_at = -1;
        }
    }
    let j = 0;
    for(let i=0;i<dst.length;++i){
        if(dst[i].type !== "placemark"){
            dst[j++] = dst[i];
        }
    }
    dst.length = j;
    return dst;
}
type PPSteppedArg = {
    expanded: SourceToken[],
    unexpanded: SourceToken[],
    steps: HTMLElement,
    useful: boolean,
    error?: ExpansionError
};
class ExpansionError{
    private what: string;
    constructor(what: string){
        this.what = what;
    }
    toString(){
        return this.what;
    }
};
function render_error(what: string,elab: HTMLElement){
    const row = document.createElement("div");
    const spn = rdspn(row,what,"errmsg");
    elab.append(row);
    return spn;
}
function preprocess_pparg(seq: SourceToken[],env: ExpansionEnv,ind: number,useful: boolean): PPSteppedArg{
    const prevctr = env.counter;
    const elab = document.createElement("details");
    const summ = document.createElement("summary");
    summ.textContent = `Expansion of argument #${ind+1}`;
    elab.append(summ);
    const l1 = document.createElement("div");
    render_pptoks(seq,l1);
    elab.append(l1);
    try{
        const exp = step_pptoks(new TokenScanner(seq),env,elab);
        if(!useful) env.counter = prevctr;
        return {expanded: exp,unexpanded: seq,useful,steps: elab};
    }catch(e){
        if(e instanceof ExpansionError){
            const err = render_error(e.toString(),elab);
            if(!useful){
                err.classList.add("details","expr-unused");
                err.append("*");
                err.title = "errors in unexpanded arguments are ignored";
            }
            if(!useful) env.counter = prevctr;
            return {expanded: [{type: "miscellaneous",data: "<error>"}],unexpanded: seq,steps: elab,useful,error: e};
        }else{
            if(!useful) env.counter = prevctr;
            throw e;
        }
    }
}
function scan_ppargs(pptoks: TokenScanner,mref: MacroDefinition,env: ExpansionEnv){
    const parcm1 = mref.parc-1;
    const args: {data: SourceToken[],processed: boolean}[] = [];
    for(let i=0;i<mref.parc;++i){
        args.push({data: [],processed: false});
    }
    if(args.length === 0 && pptoks.peek()?.data !== ")") throw new ExpansionError("Parameter passed to niladic macro");
    let argi = 0;
    let paren = 0;
    while(true){
        const pptok = pptoks.next();
        if(pptok === undefined) throw new ExpansionError("Unexpected end of input when scanning macro argument list");
        if(pptok.type === "punctuator"){
            switch(pptok.data){
                case ",":
                    if(paren > 0){
                        args[argi].data.push(pptok);
                    }else if(argi < parcm1){
                        ++argi;
                    }else{
                        if(!mref.isva){
                            throw new ExpansionError("Too many macro arguments");
                        }
                        args[argi].data.push(pptok);
                    }
                    continue;
                case "(":
                    ++paren;
                    break;
                case ")":
                    if(--paren < 0){
                        const rparc = mref.isva?parcm1:mref.parc;
                        if(argi+1 < rparc) throw new ExpansionError(`Too few arguments (${argi+1} is below the minimum of ${rparc})`);
                        let hasva = false;
                        let rseq: PPSteppedArg[] = Array.from({length: args.length});
                        for(const roe of mref.resorder){
                            if(roe.vaopt && !hasva) continue;
                            if(!args[roe.ind].processed){
                                args[roe.ind].processed = true;
                                const result = preprocess_pparg(args[roe.ind].data,env,roe.ind,true);
                                rseq[roe.ind] = result;
                                if(roe.ind === rparc && (result.error !== undefined || result.expanded.length !== 0)){
                                    hasva = true;
                                }
                            }
                        }
                        for(let i=0;i<args.length;++i){
                            if(!args[i].processed){
                                rseq[i] = preprocess_pparg(args[i].data,env,i,false);
                            }
                        }
                        return rseq;
                    }
                    break;
            }
        }
        args[argi].data.push(pptok);
    }
}
type StepToken = SourceToken | {type: "arg",data: SourceToken[],useful: boolean} | {type: "expanded",data: SourceToken[]} | {type: "replacing",data: StepToken[]};
function render_step(step: StepToken[],elab: HTMLElement){
    const row = document.createElement("div");
    render_pptoks(step,row);
    elab.append(row);
}
function render_step_dets(step: StepToken[],elab: HTMLElement){
    const row = document.createElement("details");
    const summ = document.createElement("summary");
    render_pptoks(step,summ);
    row.append(summ);
    elab.append(row);
    return row;
}
type ExpansionEnv = {map: Map<string,MacroDefinition>,counter: bigint};
// sequence-modifying
function step_pptoks(pptoks: TokenScanner,env: ExpansionEnv,elab: HTMLElement): SourceToken[]{
    const dst: SourceToken[] = [];
    for(let expstep=600;expstep--;){
        let pptok = pptoks.peek();
        if(pptok === undefined){
            render_step(dst,elab);
            return dst;
        }
        if(pptok.type === "identifier"){
            if(pptok.data === "__COUNTER__"){
                pptoks.skip();
                const rest = pptoks.rest();
                const replist: SourceToken[] = [{type: "number",data: (env.counter++).toString()}];
                render_step((dst as StepToken[]).concat({type: "replacing",data: [pptok]},rest),elab);
                render_step((dst as StepToken[]).concat({type: "expanded",data: replist},rest),elab);
                pptoks.push(replist,"");
                continue;
            }else{
                const sad = pptoks.is_blue(pptok.data);
                pptoks.skip();
                const mref = env.map.get(pptok.data);
                if(mref !== undefined){
                    if(sad){
                        pptok = {type: "blue",data: pptok.data};
                    }else if(mref.is_func){
                        const lp = pptoks.peek();
                        if(lp !== undefined && lp.type === "punctuator" && lp.data === "("){
                            pptoks.skip();
                            const ppargv = scan_ppargs(pptoks,mref,env);
                            const rest = pptoks.rest();
                            const replist = expandargs(mref.replist,ppargv);
                            pptoks.push(replist,pptok.data);
                            const ral: StepToken[] = [pptok,lp];
                            const ppargtoks = ppargv.map((a,i) => ({type: "arg",data: a.expanded,useful: ppargv[i].useful} satisfies StepToken));
                            for(let i=0;i<ppargtoks.length;++i){
                                if(i !== 0) ral.push({type: "punctuator",data: ","});
                                ral.push(ppargtoks[i]);
                            }
                            ral.push({type: "punctuator",data: ")"});
                            const arg_scanning_step = (dst as StepToken[]).concat({type: "replacing",data: ral},...rest);
                            
                            let error: ExpansionError | undefined = undefined;
                            if(ppargv.length !== 0){
                                const dets = render_step_dets(arg_scanning_step,elab);
                                for(let i=0;i<ppargv.length;++i){
                                    const pparg = ppargv[i];
                                    if(pparg.useful && pparg.error !== undefined){
                                        render_error(`In argument #${i+1}: ${pparg.error.toString()}`,elab);
                                        error = pparg.error;
                                    }
                                    dets.append(pparg.steps);
                                    if(!pparg.useful) pparg.steps.classList.add("det-unused");
                                }
                            }else{
                                render_step(arg_scanning_step,elab);
                            }
                            if(error !== undefined){
                                throw error;
                            }
                            render_step((dst as StepToken[]).concat({type: "expanded",data: replist},...rest),elab);
                            continue;
                        }
                    }else{
                        const rest = pptoks.rest();
                        const replist = expandargs(mref.replist,[]);
                        pptoks.push(replist,pptok.data);
                        render_step((dst as StepToken[]).concat({type: "replacing",data: [pptok]},rest),elab);
                        render_step((dst as StepToken[]).concat({type: "expanded",data: replist},rest),elab);
                        continue;
                    }
                }
            }
        }else{
            pptoks.skip();
        }
        dst.push(pptok);
    }
    const result: SourceToken[] = [{type: "miscellaneous",data: "TooComplex["},...dst,{type: "miscellaneous",data: "]"}];
    render_step(result,elab);
    return result;
}
function render_spptoks(toks: SourceToken[],to: HTMLElement){
    for(const tok of toks){
        render_pptok(tok,to);
    }
}
function rblnk(){
    const el = document.createElement("span");
    el.textContent = " ";
    return el;
}
function render_pptoks(toks: StepToken[],to: HTMLElement){
    for(const st of toks){
        switch(st.type){
            case "arg": {
                const al = document.createElement("span");
                al.classList.add("ma");
                if(!st.useful) al.classList.add("expr-unused");
                render_spptoks(st.data,al);
                to.append(rblnk(),al);
                break;
            }
            case "expanded": {
                const el = document.createElement("span");
                el.classList.add("me");
                render_spptoks(st.data,el);
                to.append(rblnk(),el);
                break;
            }
            case "replacing": {
                const el = document.createElement("span");
                el.classList.add("mr");
                render_pptoks(st.data,el);
                to.append(rblnk(),el);
                break;
            }
            default:
                render_pptok(st,to);
                break;
        }
    }
}
function maceval(s: Formatter,map: Map<string,MacroDefinition>,elab: HTMLElement){
    const pptoks: SourceToken[] = [];
    while(true){
        s.skipwspc();
        const pptok = scan_pptok(s.scanner);
        if(pptok === null) break;
        if(pptok.error !== null) s.errnext(pptok.error);
        if(pptok.token.data === "__VA_ARGS__" || pptok.token.data === "__VA_OPT__") s.errnext(`${pptok.token.data} not allowed outside macro definition`);
        pptoks.push(pptok.token);
        render_srcpptok(pptok.token,s);
    }
    try{
        step_pptoks(new TokenScanner(pptoks),{map,counter: 0n},elab);
    }catch(e){
        if(e instanceof ExpansionError){
            render_error(e.toString(),elab);
        }else throw e;
    }
}
function reparse_all(){
    const map = new Map<string,MacroDefinition>();
    let ri: RowInfo | null = first.next;
    const coll: string[] = [];
    do{
        const tc = ri.input.value;
        coll.push(ri.input.value);
        ri.output.replaceChildren();
        ri.error.replaceChildren();
        ri.elaboration.replaceChildren();
        const fmt = new Formatter(tc,ri.output,ri.error);
        fmt.skipwspc();
        const ppintro = fmt.scan(/(?:#|%:)(?!#|%:)/y);
        if(ppintro !== null){
            fmt.spenter("pp");
            fmt.add(ppintro);
            fmt.skipwspc();
            let idt: string;
            if((idt = fmt.rdident_raw()) === "define"){
                fmt.add(idt);
                fmt.skipwspc();
                const mname = fmt.rdident_raw();
                if(mname.length === 0){
                    fmt.errnext("Expected macro name");
                }else{
                    if(map.has(mname)){
                        fmt.err(mname,"Duplicate macro name");
                    }else{
                        fmt.add(mname);
                    }
                    map.set(mname,new MacroDefinition(fmt));
                }
            }else if(idt.length > 0){
                fmt.err(idt,"Unrecognized preprocessing directive");
            }else{
                fmt.errnext("Unrecognized preprocessing directive");
            }
        }else{
            maceval(fmt,map,ri.elaboration);
        }
        fmt.rdgarbage();
        ri = ri.next;
    }while(ri !== null);
    localStorage.setItem("macroint_state",JSON.stringify(coll));
}
function create_line(): RowInfo{
    const el = document.createElement("tr");
    el.classList.add("mrow");
    const td1 = document.createElement("td");
    const scrollwrap = document.createElement("div");
    scrollwrap.classList.add("mline-wrapper");
    const inner = document.createElement("div");
    inner.classList.add("mline");
    const i = document.createElement("input");
    i.type = "text";
    i.spellcheck = false;
    i.autocomplete = "off";
    i.autocapitalize = "none";
    i.addEventListener("input",reparse_all);
    const ovr = document.createElement("div");
    inner.append(i,ovr);
    const elab = document.createElement("div");
    elab.classList.add("elab");
    scrollwrap.append(inner,elab);
    td1.append(scrollwrap);
    const td2 = document.createElement("td");
    const errs = document.createElement("div");
    errs.classList.add("merrs");
    td2.append(errs);
    el.append(td1,td2);
    const rowinfo = new RowInfo(el,i,ovr,errs,elab);
    i.addEventListener("keydown",(e) => {
        switch(e.key){
            case "Enter":
                const nri = create_line();
                rowinfo.after(nri);
                nri.input.focus();
                e.preventDefault();
                break;
            case "Backspace":
                if(i.value.length === 0 && rowinfo.prev !== first){
                    (rowinfo.prev as RowInfo).input.focus();
                    rowinfo.remove();
                    e.preventDefault();
                }
                break;
            case "ArrowLeft":
                if(i.selectionStart !== 0 || i.selectionEnd !== 0){
                    break;
                }
                // else fall through
            case "ArrowUp":
                if(rowinfo.prev !== first){
                    if(e.altKey){
                        const prev = rowinfo.prev as RowInfo;
                        rowinfo.remove();
                        prev.before(rowinfo);
                        rowinfo.input.focus();
                    }else{
                        (rowinfo.prev as RowInfo).input.focus();
                    }
                    e.preventDefault();
                }
                break;
            case "ArrowRight": {
                const n = i.value.length;
                if(i.selectionStart !== n || i.selectionEnd !== n){
                    break;
                }
                // else fall through
            }
            case "ArrowDown":
                if(rowinfo.next !== null){
                    if(e.altKey){
                        const after = rowinfo.next;
                        rowinfo.remove();
                        after.after(rowinfo);
                        rowinfo.input.focus();
                    }else{
                        rowinfo.next.input.focus();
                        e.preventDefault();
                    }
                }
                break;
        }
    });
    return rowinfo;
}
const first = new DummyHead(create_line());
macbox.append(first.next.outer);

const mis = localStorage.getItem("macroint_state");
load: if(mis !== null){
    let data: string[];
    try{
        data = JSON.parse(mis) as string[];
    }catch(_){ break load; }
    let ri = first.next;
    if(data.length !== 0){
        ri.input.value = data[0];
        for(let i = 1;i < data.length;++i){
            const nri = create_line();
            ri.after(nri);
            ri = nri;
            ri.input.value = data[i];
        }
    }
    reparse_all();
}

/*
Preserved just in case

function evaluate_pptoks(pptoks: TokenScanner,map: Map<string,MacroDefinition>): SourceToken[]{
    const dst: SourceToken[] = [];
    for(let expstep=500;expstep--;){
        let pptok = pptoks.peek();
        if(pptok === undefined) return dst;
        if(pptok.type === "identifier"){
            const sad = pptoks.is_blue(pptok.data);
            pptoks.skip();
            const mref = map.get(pptok.data);
            if(mref !== undefined){
                if(mref.is_func){
                    const lp = pptoks.peek();
                    if(lp !== undefined && lp.type === "punctuator" && lp.data === "("){
                        if(sad){
                            pptok = {type: "blue",data: pptok.data};
                        }else{
                            pptoks.skip();
                            pptoks.push(expandargs(mref.replist,scan_ppargs(pptoks,mref.parc,mref.isva,map)),pptok.data);
                            continue;
                        }
                    }
                }else{
                    if(sad){
                        pptok = {type: "blue",data: pptok.data};
                    }else{
                        pptoks.push(mref.replist as SourceToken[],pptok.data);
                        continue;
                    }
                }
            }
        }else{
            pptoks.skip();
        }
        dst.push(pptok);
    }
    return [{type: "miscellaneous",data: "TooComplex["},...dst,{type: "miscellaneous",data: "]"}];
}
*/
