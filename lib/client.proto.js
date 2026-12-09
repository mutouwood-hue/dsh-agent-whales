/* dsh-agent-whales · client.proto.js —— 由 tools/flow-chunk/build-proto.mjs 生成，勿手改。
 * 原型帧预览 / 组件库节点 / 内置组件包。内置包按 shadcn/ui（MIT）的类名与 CSS 变量复刻外观，
 * 样式由 Tailwind CSS 3.4.19（MIT）生成。 */
window.__ModuleLoader__.load({ id: "dsh-agent-whales", chunk: "client.proto.js", factory: function (require) {
var module = { exports: {} }; var exports = module.exports;
var Tt=Object.create;var we=Object.defineProperty;var jt=Object.getOwnPropertyDescriptor;var Et=Object.getOwnPropertyNames;var It=Object.getPrototypeOf,Dt=Object.prototype.hasOwnProperty;var Lt=(e,t)=>{for(var r in t)we(e,r,{get:t[r],enumerable:!0})},et=(e,t,r,o)=>{if(t&&typeof t=="object"||typeof t=="function")for(let a of Et(t))!Dt.call(e,a)&&a!==r&&we(e,a,{get:()=>t[a],enumerable:!(o=jt(t,a))||o.enumerable});return e};var xe=(e,t,r)=>(r=e!=null?Tt(It(e)):{},et(t||!e||!e.__esModule?we(r,"default",{value:e,enumerable:!0}):r,e)),Bt=e=>et(we({},"__esModule",{value:!0}),e);var pr={};Lt(pr,{LibraryNode:()=>ar,PROJECT_ISLAND_MAX:()=>De,ProjectIsland:()=>vt,PrototypeEditor:()=>cr,PrototypeFrame:()=>ze,PrototypeNode:()=>or,PuckData:()=>Ct,VOCAB_NAMES:()=>Jt,__setSandboxSrcdoc:()=>er,buildPuckConfig:()=>He,loadPack:()=>bt,packCoverage:()=>xt,setWhalesControls:()=>tt});module.exports=Bt(pr);var A={Button:"button",Select:"select",ActionMenu:null};function tt(e){A=e}var D=xe(require("react"),1),Fe=xe(require("react-dom"),1),Gt=xe(require("react/jsx-runtime"),1),i=require("react/jsx-runtime");var Re={Heading:{label:"\u6807\u9898",fields:{text:{type:"text"},level:{type:"select",options:["1","2","3"]}},defaults:{text:"\u9875\u9762\u6807\u9898",level:"2"}},Text:{label:"\u6BB5\u843D",fields:{text:{type:"textarea"},tone:{type:"select",options:["default","muted"]}},defaults:{text:"\u4E00\u6BB5\u8BF4\u660E\u6587\u5B57",tone:"default"}},Button:{label:"\u6309\u94AE",fields:{label:{type:"text"},variant:{type:"select",options:["primary","secondary","outline","ghost","destructive"]}},defaults:{label:"\u786E\u5B9A",variant:"primary"}},Input:{label:"\u8F93\u5165\u6846",fields:{label:{type:"text"},placeholder:{type:"text"}},defaults:{label:"\u540D\u79F0",placeholder:"\u8BF7\u8F93\u5165"}},Textarea:{label:"\u591A\u884C\u8F93\u5165",fields:{label:{type:"text"},placeholder:{type:"text"}},defaults:{label:"\u5907\u6CE8",placeholder:"\u8BF7\u8F93\u5165"}},Select:{label:"\u4E0B\u62C9\u9009\u62E9",fields:{label:{type:"text"},options:{type:"text"}},defaults:{label:"\u7C7B\u578B",options:"\u9009\u9879\u4E00,\u9009\u9879\u4E8C"}},Checkbox:{label:"\u590D\u9009\u6846",fields:{label:{type:"text"},checked:{type:"radio",options:["true","false"]}},defaults:{label:"\u6211\u5DF2\u9605\u8BFB",checked:"false"}},Switch:{label:"\u5F00\u5173",fields:{label:{type:"text"},checked:{type:"radio",options:["true","false"]}},defaults:{label:"\u542F\u7528",checked:"true"}},Badge:{label:"\u6807\u7B7E",fields:{text:{type:"text"},variant:{type:"select",options:["default","secondary","outline","destructive"]}},defaults:{text:"\u8FDB\u884C\u4E2D",variant:"default"}},Alert:{label:"\u63D0\u793A\u6761",fields:{title:{type:"text"},description:{type:"text"},variant:{type:"select",options:["info","success","warning","error"]}},defaults:{title:"\u63D0\u793A",description:"\u8FD9\u91CC\u662F\u63D0\u793A\u5185\u5BB9",variant:"info"}},Upload:{label:"\u4E0A\u4F20\u533A",fields:{label:{type:"text"},hint:{type:"text"}},defaults:{label:"\u4E0A\u4F20\u6587\u4EF6",hint:"\u652F\u6301 .xlsx / .json\uFF0C\u62D6\u5230\u8FD9\u91CC\u6216\u70B9\u51FB\u9009\u62E9"}},Table:{label:"\u8868\u683C",fields:{columns:{type:"text"},rows:{type:"number"}},defaults:{columns:"\u540D\u79F0,\u72B6\u6001,\u66F4\u65B0\u65F6\u95F4",rows:3}},Tabs:{label:"\u9875\u7B7E",fields:{tabs:{type:"text"},active:{type:"number"}},defaults:{tabs:"\u5168\u90E8,\u8FDB\u884C\u4E2D,\u5DF2\u5B8C\u6210",active:0}},Stat:{label:"\u6307\u6807\u5361",fields:{label:{type:"text"},value:{type:"text"}},defaults:{label:"\u4ECA\u65E5\u65B0\u589E",value:"128"}},Navbar:{label:"\u9876\u680F",fields:{brand:{type:"text"},links:{type:"text"}},defaults:{brand:"\u4EA7\u54C1\u540D",links:"\u9996\u9875,\u5217\u8868,\u8BBE\u7F6E"}},Sidebar:{label:"\u4FA7\u8FB9\u5BFC\u822A",fields:{items:{type:"text"},active:{type:"number"}},defaults:{items:"\u6982\u89C8,\u8868\u5355,\u6D41\u7A0B,\u8BBE\u7F6E",active:0}},Divider:{label:"\u5206\u9694\u7EBF",fields:{},defaults:{}},Image:{label:"\u56FE\u7247\u5360\u4F4D",fields:{alt:{type:"text"},height:{type:"number"}},defaults:{alt:"\u56FE\u7247",height:120}},Card:{label:"\u5361\u7247",fields:{title:{type:"text"},description:{type:"text"},content:{type:"slot"}},defaults:{title:"\u5361\u7247\u6807\u9898",description:"",content:[]}},Section:{label:"\u533A\u5757",fields:{title:{type:"text"},content:{type:"slot"}},defaults:{title:"",content:[]}},Columns:{label:"\u4E24\u680F",fields:{left:{type:"slot"},right:{type:"slot"}},defaults:{left:[],right:[]}},Dialog:{label:"\u5F39\u7A97",fields:{title:{type:"text"},description:{type:"text"},content:{type:"slot"},confirmLabel:{type:"text"},cancelLabel:{type:"text"}},defaults:{title:"\u5F39\u7A97\u6807\u9898",description:"",content:[],confirmLabel:"\u786E\u5B9A",cancelLabel:"\u53D6\u6D88"}}},de=Object.keys(Re);var n=require("react/jsx-runtime"),x=(...e)=>e.filter(Boolean).join(" "),ue=e=>String(e||"").split(/[,，]/).map(t=>t.trim()).filter(Boolean),he=e=>typeof e=="function"?(0,n.jsx)(e,{}):null,ye={primary:"bg-primary text-primary-foreground shadow hover:bg-primary/90",secondary:"bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",outline:"border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",ghost:"hover:bg-accent hover:text-accent-foreground",destructive:"bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90"},ke={default:"border-transparent bg-primary text-primary-foreground shadow",secondary:"border-transparent bg-secondary text-secondary-foreground",outline:"text-foreground",destructive:"border-transparent bg-destructive text-destructive-foreground shadow"},Ne={info:"bg-background text-foreground",success:"border-emerald-500/50 text-emerald-700 bg-emerald-50",warning:"border-amber-500/50 text-amber-800 bg-amber-50",error:"border-destructive/50 text-destructive bg-red-50"},me="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",ve="text-sm font-medium leading-none",ot={Heading:({text:e,level:t})=>{let r=t==="1"?"text-3xl":t==="3"?"text-lg":"text-2xl";return(0,n.jsx)("h"+(t||"2"),{className:x("font-semibold tracking-tight text-foreground",r),children:e})},Text:({text:e,tone:t})=>(0,n.jsx)("p",{className:x("text-sm leading-7",t==="muted"?"text-muted-foreground":"text-foreground"),children:e}),Button:({label:e,variant:t})=>(0,n.jsx)("button",{type:"button",className:x("inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-medium transition-colors",ye[t]||ye.primary),children:e}),Input:({label:e,placeholder:t})=>(0,n.jsxs)("div",{className:"grid w-full gap-1.5",children:[e?(0,n.jsx)("label",{className:ve,children:e}):null,(0,n.jsx)("input",{className:me,placeholder:t})]}),Textarea:({label:e,placeholder:t})=>(0,n.jsxs)("div",{className:"grid w-full gap-1.5",children:[e?(0,n.jsx)("label",{className:ve,children:e}):null,(0,n.jsx)("textarea",{className:x(me,"min-h-[72px] h-auto py-2"),placeholder:t})]}),Select:({label:e,options:t})=>(0,n.jsxs)("div",{className:"grid w-full gap-1.5",children:[e?(0,n.jsx)("label",{className:ve,children:e}):null,(0,n.jsxs)("div",{className:"flex h-9 w-full items-center justify-between whitespace-nowrap rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm",children:[(0,n.jsx)("span",{children:ue(t)[0]||"\u8BF7\u9009\u62E9"}),(0,n.jsx)("span",{className:"text-muted-foreground",children:"\u25BE"})]})]}),Checkbox:({label:e,checked:t})=>(0,n.jsxs)("label",{className:"flex items-center gap-2 text-sm",children:[(0,n.jsx)("span",{className:x("flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-primary text-[10px] shadow",t==="true"?"bg-primary text-primary-foreground":""),children:t==="true"?"\u2713":""}),e]}),Switch:({label:e,checked:t})=>(0,n.jsxs)("label",{className:"flex items-center gap-2 text-sm",children:[(0,n.jsx)("span",{className:x("inline-flex h-5 w-9 shrink-0 items-center rounded-full border-2 border-transparent shadow-sm",t==="true"?"bg-primary":"bg-input"),children:(0,n.jsx)("span",{className:x("block h-4 w-4 rounded-full bg-background shadow-lg transition-transform",t==="true"?"translate-x-4":"translate-x-0")})}),e]}),Badge:({text:e,variant:t})=>(0,n.jsx)("span",{className:x("inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold",ke[t]||ke.default),children:e}),Alert:({title:e,description:t,variant:r})=>(0,n.jsxs)("div",{role:"alert",className:x("relative w-full rounded-lg border px-4 py-3 text-sm",Ne[r]||Ne.info),children:[(0,n.jsx)("h5",{className:"mb-1 font-medium leading-none tracking-tight",children:e}),t?(0,n.jsx)("div",{className:"text-sm opacity-90",children:t}):null]}),Upload:({label:e,hint:t})=>(0,n.jsxs)("div",{className:"flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-input bg-muted/40 px-4 py-6 text-center",children:[(0,n.jsx)("div",{className:"text-sm font-medium",children:e}),(0,n.jsx)("div",{className:"text-xs text-muted-foreground",children:t})]}),Table:({columns:e,rows:t})=>{let r=ue(e),o=Math.max(0,Math.min(20,Number(t)||0));return(0,n.jsx)("div",{className:"w-full overflow-auto rounded-md border",children:(0,n.jsxs)("table",{className:"w-full caption-bottom text-sm",children:[(0,n.jsx)("thead",{children:(0,n.jsx)("tr",{className:"border-b",children:r.map(a=>(0,n.jsx)("th",{className:"h-10 px-3 text-left align-middle font-medium text-muted-foreground",children:a},a))})}),(0,n.jsx)("tbody",{children:Array.from({length:o},(a,s)=>(0,n.jsx)("tr",{className:"border-b last:border-0",children:r.map((d,l)=>(0,n.jsx)("td",{className:"p-3 align-middle",children:l===0?d+" "+(s+1):(0,n.jsx)("span",{className:"inline-block h-2.5 w-16 rounded bg-muted"})},d))},s))})]})})},Tabs:({tabs:e,active:t})=>(0,n.jsx)("div",{className:"inline-flex h-9 items-center rounded-lg bg-muted p-1 text-muted-foreground",children:ue(e).map((r,o)=>(0,n.jsx)("span",{className:x("inline-flex items-center whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium",o===(Number(t)||0)?"bg-background text-foreground shadow":""),children:r},r))}),Stat:({label:e,value:t})=>(0,n.jsxs)("div",{className:"rounded-xl border bg-card p-4 text-card-foreground shadow",children:[(0,n.jsx)("div",{className:"text-sm text-muted-foreground",children:e}),(0,n.jsx)("div",{className:"mt-1 text-2xl font-bold",children:t})]}),Navbar:({brand:e,links:t})=>(0,n.jsxs)("div",{className:"flex h-12 w-full items-center gap-6 border-b px-4",children:[(0,n.jsx)("span",{className:"font-semibold",children:e}),(0,n.jsx)("nav",{className:"flex gap-4 text-sm text-muted-foreground",children:ue(t).map((r,o)=>(0,n.jsx)("span",{className:o===0?"text-foreground":"",children:r},r))})]}),Sidebar:({items:e,active:t})=>(0,n.jsx)("div",{className:"flex w-48 flex-col gap-1 border-r p-2",children:ue(e).map((r,o)=>(0,n.jsx)("span",{className:x("rounded-md px-3 py-2 text-sm",o===(Number(t)||0)?"bg-accent font-medium text-accent-foreground":"text-muted-foreground"),children:r},r))}),Divider:()=>(0,n.jsx)("div",{className:"my-2 h-px w-full shrink-0 bg-border"}),Image:({alt:e,height:t})=>(0,n.jsx)("div",{className:"flex w-full items-center justify-center rounded-md bg-muted text-xs text-muted-foreground",style:{height:Math.max(40,Math.min(600,Number(t)||120))},children:e||"\u56FE\u7247"}),Card:({title:e,description:t,content:r})=>(0,n.jsxs)("div",{className:"rounded-xl border bg-card text-card-foreground shadow",children:[(0,n.jsxs)("div",{className:"flex flex-col space-y-1.5 p-5",children:[(0,n.jsx)("h3",{className:"font-semibold leading-none tracking-tight",children:e}),t?(0,n.jsx)("p",{className:"text-sm text-muted-foreground",children:t}):null]}),(0,n.jsx)("div",{className:"flex flex-col gap-3 p-5 pt-0",children:he(r)})]}),Section:({title:e,content:t})=>(0,n.jsxs)("section",{className:"flex w-full flex-col gap-3",children:[e?(0,n.jsx)("h3",{className:"text-base font-semibold",children:e}):null,(0,n.jsx)("div",{className:"flex flex-col gap-3",children:he(t)})]}),Columns:({left:e,right:t})=>(0,n.jsxs)("div",{className:"grid w-full grid-cols-2 gap-4",children:[(0,n.jsx)("div",{className:"flex flex-col gap-3",children:he(e)}),(0,n.jsx)("div",{className:"flex flex-col gap-3",children:he(t)})]}),Dialog:({title:e,description:t,content:r,confirmLabel:o,cancelLabel:a})=>(0,n.jsxs)("div",{className:"mx-auto grid w-full max-w-lg gap-4 rounded-lg border bg-background p-6 shadow-lg",children:[(0,n.jsxs)("div",{className:"flex flex-col space-y-1.5",children:[(0,n.jsx)("h2",{className:"text-lg font-semibold leading-none tracking-tight",children:e}),t?(0,n.jsx)("p",{className:"text-sm text-muted-foreground",children:t}):null]}),(0,n.jsx)("div",{className:"flex flex-col gap-3",children:he(r)}),(0,n.jsxs)("div",{className:"flex justify-end gap-2",children:[(0,n.jsx)("button",{type:"button",className:x("inline-flex h-9 items-center rounded-md px-4 text-sm font-medium",ye.outline),children:a}),(0,n.jsx)("button",{type:"button",className:x("inline-flex h-9 items-center rounded-md px-4 text-sm font-medium",ye.primary),children:o})]})]})},at="flex min-h-full flex-col gap-4 bg-background p-5 text-foreground antialiased",rt={default:"bg-primary text-primary-foreground shadow hover:bg-primary/90",primary:"bg-primary text-primary-foreground shadow hover:bg-primary/90",secondary:"bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",outline:"border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",ghost:"hover:bg-accent hover:text-accent-foreground",destructive:"bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90"},Ft="rounded-lg border bg-background text-foreground shadow-sm",Ut=({className:e,children:t,header:r,footer:o,...a})=>(0,n.jsxs)("div",{className:x(Ft,e),...a,children:[r?(0,n.jsx)("div",{className:"flex flex-col gap-1 p-5 pb-2",children:r}):null,(0,n.jsx)("div",{className:"p-5",children:t}),o?(0,n.jsx)("div",{className:"flex items-center p-5 pt-0",children:o}):null]}),nt={Button:({variant:e="default",className:t,children:r,...o})=>(0,n.jsx)("button",{type:"button",className:x("inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-medium transition-colors",rt[e]||rt.default,t),...o,children:r}),Input:({className:e,...t})=>(0,n.jsx)("input",{className:x(me,e),...t}),Textarea:({className:e,rows:t=3,...r})=>(0,n.jsx)("textarea",{rows:t,className:x(me,"min-h-[72px] h-auto py-2",e),...r}),Select:({options:e,className:t,...r})=>{let o=(Array.isArray(e)?e:[]).map(a=>{let s=a&&a.value!==void 0?a.value:a,d=a&&a.label!==void 0?a.label:String(s);return{value:String(s),text:String(d)}});return(0,n.jsx)("select",{className:x(me,t),...r,children:o.map(a=>(0,n.jsx)("option",{value:a.value,children:a.text},a.value))})},Label:({className:e,children:t,...r})=>(0,n.jsx)("label",{className:x(ve,e),...r,children:t}),Badge:({variant:e="default",className:t,children:r,...o})=>(0,n.jsx)("span",{className:x("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",ke[e]||ke.default,t),...o,children:r}),Card:Ut,CardHeader:({className:e,children:t})=>(0,n.jsx)("div",{className:x("flex flex-col gap-1 p-5 pb-2",e),children:t}),CardTitle:({className:e,children:t})=>(0,n.jsx)("div",{className:x("text-lg font-semibold leading-none tracking-tight",e),children:t}),CardDescription:({className:e,children:t})=>(0,n.jsx)("div",{className:x("text-sm text-muted-foreground",e),children:t}),CardContent:({className:e,children:t})=>(0,n.jsx)("div",{className:x("p-5",e),children:t}),Separator:({className:e})=>(0,n.jsx)("hr",{className:x("my-2 border-border",e)}),Alert:({tone:e="info",title:t,children:r,className:o})=>(0,n.jsxs)("div",{role:"alert",className:x("relative w-full rounded-lg border p-4 text-sm",Ne[e]||Ne.info,o),children:[t?(0,n.jsx)("div",{className:"mb-1 font-medium",children:t}):null,r?(0,n.jsx)("div",{children:r}):null]}),Table:({columns:e,rows:t,rowKey:r})=>(0,n.jsx)("div",{className:"w-full overflow-auto rounded-lg border",children:(0,n.jsxs)("table",{className:"w-full caption-bottom text-sm",children:[(0,n.jsx)("thead",{children:(0,n.jsx)("tr",{className:"border-b bg-muted/50",children:(e||[]).map(o=>(0,n.jsx)("th",{className:"h-10 px-3 text-left align-middle font-medium text-muted-foreground",children:o.header},o.key))})}),(0,n.jsx)("tbody",{children:(t||[]).map((o,a)=>(0,n.jsx)("tr",{className:"border-b transition-colors hover:bg-muted/50",children:(e||[]).map(s=>(0,n.jsx)("td",{className:"p-3 align-middle",children:typeof s.render=="function"?s.render(o):String(o[s.key]===void 0?"":o[s.key])},s.key))},typeof r=="function"?r(o,a):a))})]})}),Tabs:({items:e,value:t,onChange:r})=>(0,n.jsxs)("div",{className:"flex flex-col gap-3",children:[(0,n.jsx)("div",{className:"flex gap-1 border-b",children:(e||[]).map(o=>(0,n.jsx)("button",{type:"button",onClick:()=>{typeof r=="function"&&r(o.key)},className:x("px-3 py-2 text-sm font-medium",o.key===t?"border-b-2 border-primary text-foreground":"text-muted-foreground hover:text-foreground"),children:o.label},o.key))}),(0,n.jsx)("div",{children:(e||[]).filter(o=>o.key===t).map(o=>(0,n.jsx)("div",{children:o.content},o.key))})]}),Switch:({checked:e,onChange:t,className:r})=>(0,n.jsx)("button",{type:"button",role:"switch","aria-checked":!!e,onClick:()=>{typeof t=="function"&&t(!e)},className:x("relative inline-flex h-5 w-9 items-center rounded-full transition-colors",e?"bg-primary":"bg-input",r),children:(0,n.jsx)("span",{className:x("block size-4 rounded-full bg-background shadow transition-transform",e?"translate-x-4":"translate-x-0.5")})}),Checkbox:({checked:e,onChange:t,className:r,...o})=>(0,n.jsx)("input",{type:"checkbox",checked:!!e,onChange:a=>{typeof t=="function"&&t(a.target.checked)},className:x("size-4 rounded border-input accent-primary",r),...o}),EmptyState:({title:e="\u8FD8\u6CA1\u6709\u6570\u636E",hint:t,className:r})=>(0,n.jsxs)("div",{className:x("flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-8 text-center",r),children:[(0,n.jsx)("div",{className:"text-sm font-medium text-foreground",children:e}),t?(0,n.jsx)("div",{className:"text-xs text-muted-foreground",children:t}):null]}),Progress:({value:e=0,className:t})=>(0,n.jsx)("div",{className:x("h-2 w-full overflow-hidden rounded-full bg-muted",t),children:(0,n.jsx)("div",{className:"h-full bg-primary transition-all",style:{width:Math.max(0,Math.min(100,Number(e)||0))+"%"}})}),Avatar:({name:e="",className:t})=>(0,n.jsx)("span",{className:x("inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground",t),children:String(e).trim().slice(0,1)||"?"}),Title:({level:e=2,className:t,children:r})=>(0,n.jsx)("h"+(Number(e)>=1&&Number(e)<=6?e:2),{className:x("font-semibold tracking-tight",t),children:r}),Text:({tone:e="default",className:t,children:r})=>(0,n.jsx)("p",{className:x("text-sm leading-7",e==="muted"?"text-muted-foreground":"text-foreground",t),children:r}),Stack:({gap:e=3,className:t,children:r})=>(0,n.jsx)("div",{className:x("flex flex-col",e===1?"gap-1":e===2?"gap-2":e===4?"gap-4":"gap-3",t),children:r}),Row:({gap:e=2,className:t,children:r})=>(0,n.jsx)("div",{className:x("flex flex-row items-center",e===1?"gap-1":e===3?"gap-3":e===4?"gap-4":"gap-2",t),children:r})};var it=`*, ::before, ::after {
  --tw-border-spacing-x: 0;
  --tw-border-spacing-y: 0;
  --tw-translate-x: 0;
  --tw-translate-y: 0;
  --tw-rotate: 0;
  --tw-skew-x: 0;
  --tw-skew-y: 0;
  --tw-scale-x: 1;
  --tw-scale-y: 1;
  --tw-pan-x:  ;
  --tw-pan-y:  ;
  --tw-pinch-zoom:  ;
  --tw-scroll-snap-strictness: proximity;
  --tw-gradient-from-position:  ;
  --tw-gradient-via-position:  ;
  --tw-gradient-to-position:  ;
  --tw-ordinal:  ;
  --tw-slashed-zero:  ;
  --tw-numeric-figure:  ;
  --tw-numeric-spacing:  ;
  --tw-numeric-fraction:  ;
  --tw-ring-inset:  ;
  --tw-ring-offset-width: 0px;
  --tw-ring-offset-color: #fff;
  --tw-ring-color: rgb(59 130 246 / 0.5);
  --tw-ring-offset-shadow: 0 0 #0000;
  --tw-ring-shadow: 0 0 #0000;
  --tw-shadow: 0 0 #0000;
  --tw-shadow-colored: 0 0 #0000;
  --tw-blur:  ;
  --tw-brightness:  ;
  --tw-contrast:  ;
  --tw-grayscale:  ;
  --tw-hue-rotate:  ;
  --tw-invert:  ;
  --tw-saturate:  ;
  --tw-sepia:  ;
  --tw-drop-shadow:  ;
  --tw-backdrop-blur:  ;
  --tw-backdrop-brightness:  ;
  --tw-backdrop-contrast:  ;
  --tw-backdrop-grayscale:  ;
  --tw-backdrop-hue-rotate:  ;
  --tw-backdrop-invert:  ;
  --tw-backdrop-opacity:  ;
  --tw-backdrop-saturate:  ;
  --tw-backdrop-sepia:  ;
  --tw-contain-size:  ;
  --tw-contain-layout:  ;
  --tw-contain-paint:  ;
  --tw-contain-style:  ;
}

::backdrop {
  --tw-border-spacing-x: 0;
  --tw-border-spacing-y: 0;
  --tw-translate-x: 0;
  --tw-translate-y: 0;
  --tw-rotate: 0;
  --tw-skew-x: 0;
  --tw-skew-y: 0;
  --tw-scale-x: 1;
  --tw-scale-y: 1;
  --tw-pan-x:  ;
  --tw-pan-y:  ;
  --tw-pinch-zoom:  ;
  --tw-scroll-snap-strictness: proximity;
  --tw-gradient-from-position:  ;
  --tw-gradient-via-position:  ;
  --tw-gradient-to-position:  ;
  --tw-ordinal:  ;
  --tw-slashed-zero:  ;
  --tw-numeric-figure:  ;
  --tw-numeric-spacing:  ;
  --tw-numeric-fraction:  ;
  --tw-ring-inset:  ;
  --tw-ring-offset-width: 0px;
  --tw-ring-offset-color: #fff;
  --tw-ring-color: rgb(59 130 246 / 0.5);
  --tw-ring-offset-shadow: 0 0 #0000;
  --tw-ring-shadow: 0 0 #0000;
  --tw-shadow: 0 0 #0000;
  --tw-shadow-colored: 0 0 #0000;
  --tw-blur:  ;
  --tw-brightness:  ;
  --tw-contrast:  ;
  --tw-grayscale:  ;
  --tw-hue-rotate:  ;
  --tw-invert:  ;
  --tw-saturate:  ;
  --tw-sepia:  ;
  --tw-drop-shadow:  ;
  --tw-backdrop-blur:  ;
  --tw-backdrop-brightness:  ;
  --tw-backdrop-contrast:  ;
  --tw-backdrop-grayscale:  ;
  --tw-backdrop-hue-rotate:  ;
  --tw-backdrop-invert:  ;
  --tw-backdrop-opacity:  ;
  --tw-backdrop-saturate:  ;
  --tw-backdrop-sepia:  ;
  --tw-contain-size:  ;
  --tw-contain-layout:  ;
  --tw-contain-paint:  ;
  --tw-contain-style:  ;
}/*
! tailwindcss v3.4.19 | MIT License | https://tailwindcss.com
*//*
1. Prevent padding and border from affecting element width. (https://github.com/mozdevs/cssremedy/issues/4)
2. Allow adding a border to an element by just adding a border-width. (https://github.com/tailwindcss/tailwindcss/pull/116)
*/

*,
::before,
::after {
  box-sizing: border-box; /* 1 */
  border-width: 0; /* 2 */
  border-style: solid; /* 2 */
  border-color: #e5e7eb; /* 2 */
}

::before,
::after {
  --tw-content: '';
}

/*
1. Use a consistent sensible line-height in all browsers.
2. Prevent adjustments of font size after orientation changes in iOS.
3. Use a more readable tab size.
4. Use the user's configured \`sans\` font-family by default.
5. Use the user's configured \`sans\` font-feature-settings by default.
6. Use the user's configured \`sans\` font-variation-settings by default.
7. Disable tap highlights on iOS
*/

html,
:host {
  line-height: 1.5; /* 1 */
  -webkit-text-size-adjust: 100%; /* 2 */
  -moz-tab-size: 4; /* 3 */
  tab-size: 4; /* 3 */
  font-family: ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"; /* 4 */
  font-feature-settings: normal; /* 5 */
  font-variation-settings: normal; /* 6 */
  -webkit-tap-highlight-color: transparent; /* 7 */
}

/*
1. Remove the margin in all browsers.
2. Inherit line-height from \`html\` so users can set them as a class directly on the \`html\` element.
*/

body {
  margin: 0; /* 1 */
  line-height: inherit; /* 2 */
}

/*
1. Add the correct height in Firefox.
2. Correct the inheritance of border color in Firefox. (https://bugzilla.mozilla.org/show_bug.cgi?id=190655)
3. Ensure horizontal rules are visible by default.
*/

hr {
  height: 0; /* 1 */
  color: inherit; /* 2 */
  border-top-width: 1px; /* 3 */
}

/*
Add the correct text decoration in Chrome, Edge, and Safari.
*/

abbr:where([title]) {
  text-decoration: underline dotted;
}

/*
Remove the default font size and weight for headings.
*/

h1,
h2,
h3,
h4,
h5,
h6 {
  font-size: inherit;
  font-weight: inherit;
}

/*
Reset links to optimize for opt-in styling instead of opt-out.
*/

a {
  color: inherit;
  text-decoration: inherit;
}

/*
Add the correct font weight in Edge and Safari.
*/

b,
strong {
  font-weight: bolder;
}

/*
1. Use the user's configured \`mono\` font-family by default.
2. Use the user's configured \`mono\` font-feature-settings by default.
3. Use the user's configured \`mono\` font-variation-settings by default.
4. Correct the odd \`em\` font sizing in all browsers.
*/

code,
kbd,
samp,
pre {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; /* 1 */
  font-feature-settings: normal; /* 2 */
  font-variation-settings: normal; /* 3 */
  font-size: 1em; /* 4 */
}

/*
Add the correct font size in all browsers.
*/

small {
  font-size: 80%;
}

/*
Prevent \`sub\` and \`sup\` elements from affecting the line height in all browsers.
*/

sub,
sup {
  font-size: 75%;
  line-height: 0;
  position: relative;
  vertical-align: baseline;
}

sub {
  bottom: -0.25em;
}

sup {
  top: -0.5em;
}

/*
1. Remove text indentation from table contents in Chrome and Safari. (https://bugs.chromium.org/p/chromium/issues/detail?id=999088, https://bugs.webkit.org/show_bug.cgi?id=201297)
2. Correct table border color inheritance in all Chrome and Safari. (https://bugs.chromium.org/p/chromium/issues/detail?id=935729, https://bugs.webkit.org/show_bug.cgi?id=195016)
3. Remove gaps between table borders by default.
*/

table {
  text-indent: 0; /* 1 */
  border-color: inherit; /* 2 */
  border-collapse: collapse; /* 3 */
}

/*
1. Change the font styles in all browsers.
2. Remove the margin in Firefox and Safari.
3. Remove default padding in all browsers.
*/

button,
input,
optgroup,
select,
textarea {
  font-family: inherit; /* 1 */
  font-feature-settings: inherit; /* 1 */
  font-variation-settings: inherit; /* 1 */
  font-size: 100%; /* 1 */
  font-weight: inherit; /* 1 */
  line-height: inherit; /* 1 */
  letter-spacing: inherit; /* 1 */
  color: inherit; /* 1 */
  margin: 0; /* 2 */
  padding: 0; /* 3 */
}

/*
Remove the inheritance of text transform in Edge and Firefox.
*/

button,
select {
  text-transform: none;
}

/*
1. Correct the inability to style clickable types in iOS and Safari.
2. Remove default button styles.
*/

button,
input:where([type='button']),
input:where([type='reset']),
input:where([type='submit']) {
  -webkit-appearance: button; /* 1 */
  background-color: transparent; /* 2 */
  background-image: none; /* 2 */
}

/*
Use the modern Firefox focus style for all focusable elements.
*/

:-moz-focusring {
  outline: auto;
}

/*
Remove the additional \`:invalid\` styles in Firefox. (https://github.com/mozilla/gecko-dev/blob/2f9eacd9d3d995c937b4251a5557d95d494c9be1/layout/style/res/forms.css#L728-L737)
*/

:-moz-ui-invalid {
  box-shadow: none;
}

/*
Add the correct vertical alignment in Chrome and Firefox.
*/

progress {
  vertical-align: baseline;
}

/*
Correct the cursor style of increment and decrement buttons in Safari.
*/

::-webkit-inner-spin-button,
::-webkit-outer-spin-button {
  height: auto;
}

/*
1. Correct the odd appearance in Chrome and Safari.
2. Correct the outline style in Safari.
*/

[type='search'] {
  -webkit-appearance: textfield; /* 1 */
  outline-offset: -2px; /* 2 */
}

/*
Remove the inner padding in Chrome and Safari on macOS.
*/

::-webkit-search-decoration {
  -webkit-appearance: none;
}

/*
1. Correct the inability to style clickable types in iOS and Safari.
2. Change font properties to \`inherit\` in Safari.
*/

::-webkit-file-upload-button {
  -webkit-appearance: button; /* 1 */
  font: inherit; /* 2 */
}

/*
Add the correct display in Chrome and Safari.
*/

summary {
  display: list-item;
}

/*
Removes the default spacing and border for appropriate elements.
*/

blockquote,
dl,
dd,
h1,
h2,
h3,
h4,
h5,
h6,
hr,
figure,
p,
pre {
  margin: 0;
}

fieldset {
  margin: 0;
  padding: 0;
}

legend {
  padding: 0;
}

ol,
ul,
menu {
  list-style: none;
  margin: 0;
  padding: 0;
}

/*
Reset default styling for dialogs.
*/
dialog {
  padding: 0;
}

/*
Prevent resizing textareas horizontally by default.
*/

textarea {
  resize: vertical;
}

/*
1. Reset the default placeholder opacity in Firefox. (https://github.com/tailwindlabs/tailwindcss/issues/3300)
2. Set the default placeholder color to the user's configured gray 400 color.
*/

input::placeholder,
textarea::placeholder {
  opacity: 1; /* 1 */
  color: #9ca3af; /* 2 */
}

/*
Set the default cursor for buttons.
*/

button,
[role="button"] {
  cursor: pointer;
}

/*
Make sure disabled buttons don't get the pointer cursor.
*/
:disabled {
  cursor: default;
}

/*
1. Make replaced elements \`display: block\` by default. (https://github.com/mozdevs/cssremedy/issues/14)
2. Add \`vertical-align: middle\` to align replaced elements more sensibly by default. (https://github.com/jensimmons/cssremedy/issues/14#issuecomment-634934210)
   This can trigger a poorly considered lint error in some tools but is included by design.
*/

img,
svg,
video,
canvas,
audio,
iframe,
embed,
object {
  display: block; /* 1 */
  vertical-align: middle; /* 2 */
}

/*
Constrain images and videos to the parent width and preserve their intrinsic aspect ratio. (https://github.com/mozdevs/cssremedy/issues/14)
*/

img,
video {
  max-width: 100%;
  height: auto;
}

/* Make elements with the HTML hidden attribute stay hidden by default */
[hidden]:where(:not([hidden="until-found"])) {
  display: none;
}
	:root {
		--background: 0 0% 100%;
		--foreground: 240 10% 3.9%;
		--card: 0 0% 100%;
		--card-foreground: 240 10% 3.9%;
		--primary: 240 5.9% 10%;
		--primary-foreground: 0 0% 98%;
		--secondary: 240 4.8% 95.9%;
		--secondary-foreground: 240 5.9% 10%;
		--muted: 240 4.8% 95.9%;
		--muted-foreground: 240 3.8% 46.1%;
		--accent: 240 4.8% 95.9%;
		--accent-foreground: 240 5.9% 10%;
		--destructive: 0 84.2% 60.2%;
		--destructive-foreground: 0 0% 98%;
		--border: 240 5.9% 90%;
		--input: 240 5.9% 90%;
		--ring: 240 10% 3.9%;
		--radius: 0.5rem;
	}
	* {
  border-color: hsl(var(--border));
}
	body {
  background-color: hsl(var(--background));
  color: hsl(var(--foreground)); font-family: "Inter", "Noto Sans SC", system-ui, -apple-system, sans-serif;
}
.relative {
  position: relative;
}
.mx-auto {
  margin-left: auto;
  margin-right: auto;
}
.my-2 {
  margin-top: 0.5rem;
  margin-bottom: 0.5rem;
}
.mb-1 {
  margin-bottom: 0.25rem;
}
.mt-1 {
  margin-top: 0.25rem;
}
.block {
  display: block;
}
.inline-block {
  display: inline-block;
}
.flex {
  display: flex;
}
.inline-flex {
  display: inline-flex;
}
.table {
  display: table;
}
.grid {
  display: grid;
}
.size-4 {
  width: 1rem;
  height: 1rem;
}
.size-8 {
  width: 2rem;
  height: 2rem;
}
.h-10 {
  height: 2.5rem;
}
.h-12 {
  height: 3rem;
}
.h-2 {
  height: 0.5rem;
}
.h-2\\.5 {
  height: 0.625rem;
}
.h-4 {
  height: 1rem;
}
.h-5 {
  height: 1.25rem;
}
.h-9 {
  height: 2.25rem;
}
.h-auto {
  height: auto;
}
.h-full {
  height: 100%;
}
.h-px {
  height: 1px;
}
.min-h-\\[72px\\] {
  min-height: 72px;
}
.min-h-full {
  min-height: 100%;
}
.w-16 {
  width: 4rem;
}
.w-4 {
  width: 1rem;
}
.w-48 {
  width: 12rem;
}
.w-9 {
  width: 2.25rem;
}
.w-full {
  width: 100%;
}
.max-w-lg {
  max-width: 32rem;
}
.shrink-0 {
  flex-shrink: 0;
}
.caption-bottom {
  caption-side: bottom;
}
.translate-x-0 {
  --tw-translate-x: 0px;
  transform: translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y));
}
.translate-x-0\\.5 {
  --tw-translate-x: 0.125rem;
  transform: translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y));
}
.translate-x-4 {
  --tw-translate-x: 1rem;
  transform: translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) skewX(var(--tw-skew-x)) skewY(var(--tw-skew-y)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y));
}
.grid-cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.flex-row {
  flex-direction: row;
}
.flex-col {
  flex-direction: column;
}
.items-center {
  align-items: center;
}
.justify-end {
  justify-content: flex-end;
}
.justify-center {
  justify-content: center;
}
.justify-between {
  justify-content: space-between;
}
.gap-1 {
  gap: 0.25rem;
}
.gap-1\\.5 {
  gap: 0.375rem;
}
.gap-2 {
  gap: 0.5rem;
}
.gap-3 {
  gap: 0.75rem;
}
.gap-4 {
  gap: 1rem;
}
.gap-6 {
  gap: 1.5rem;
}
.space-y-1\\.5 > :not([hidden]) ~ :not([hidden]) {
  --tw-space-y-reverse: 0;
  margin-top: calc(0.375rem * calc(1 - var(--tw-space-y-reverse)));
  margin-bottom: calc(0.375rem * var(--tw-space-y-reverse));
}
.overflow-auto {
  overflow: auto;
}
.overflow-hidden {
  overflow: hidden;
}
.whitespace-nowrap {
  white-space: nowrap;
}
.rounded {
  border-radius: 0.25rem;
}
.rounded-full {
  border-radius: 9999px;
}
.rounded-lg {
  border-radius: var(--radius);
}
.rounded-md {
  border-radius: calc(var(--radius) - 2px);
}
.rounded-sm {
  border-radius: calc(var(--radius) - 4px);
}
.rounded-xl {
  border-radius: 0.75rem;
}
.border {
  border-width: 1px;
}
.border-2 {
  border-width: 2px;
}
.border-b {
  border-bottom-width: 1px;
}
.border-b-2 {
  border-bottom-width: 2px;
}
.border-r {
  border-right-width: 1px;
}
.border-dashed {
  border-style: dashed;
}
.border-amber-500\\/50 {
  border-color: rgb(245 158 11 / 0.5);
}
.border-border {
  border-color: hsl(var(--border));
}
.border-destructive\\/50 {
  border-color: hsl(var(--destructive) / 0.5);
}
.border-emerald-500\\/50 {
  border-color: rgb(16 185 129 / 0.5);
}
.border-input {
  border-color: hsl(var(--input));
}
.border-primary {
  border-color: hsl(var(--primary));
}
.border-transparent {
  border-color: transparent;
}
.bg-accent {
  background-color: hsl(var(--accent));
}
.bg-amber-50 {
  --tw-bg-opacity: 1;
  background-color: rgb(255 251 235 / var(--tw-bg-opacity, 1));
}
.bg-background {
  background-color: hsl(var(--background));
}
.bg-border {
  background-color: hsl(var(--border));
}
.bg-card {
  background-color: hsl(var(--card));
}
.bg-destructive {
  background-color: hsl(var(--destructive));
}
.bg-emerald-50 {
  --tw-bg-opacity: 1;
  background-color: rgb(236 253 245 / var(--tw-bg-opacity, 1));
}
.bg-input {
  background-color: hsl(var(--input));
}
.bg-muted {
  background-color: hsl(var(--muted));
}
.bg-muted\\/40 {
  background-color: hsl(var(--muted) / 0.4);
}
.bg-muted\\/50 {
  background-color: hsl(var(--muted) / 0.5);
}
.bg-primary {
  background-color: hsl(var(--primary));
}
.bg-red-50 {
  --tw-bg-opacity: 1;
  background-color: rgb(254 242 242 / var(--tw-bg-opacity, 1));
}
.bg-secondary {
  background-color: hsl(var(--secondary));
}
.bg-transparent {
  background-color: transparent;
}
.p-1 {
  padding: 0.25rem;
}
.p-2 {
  padding: 0.5rem;
}
.p-3 {
  padding: 0.75rem;
}
.p-4 {
  padding: 1rem;
}
.p-5 {
  padding: 1.25rem;
}
.p-6 {
  padding: 1.5rem;
}
.p-8 {
  padding: 2rem;
}
.px-2\\.5 {
  padding-left: 0.625rem;
  padding-right: 0.625rem;
}
.px-3 {
  padding-left: 0.75rem;
  padding-right: 0.75rem;
}
.px-4 {
  padding-left: 1rem;
  padding-right: 1rem;
}
.py-0\\.5 {
  padding-top: 0.125rem;
  padding-bottom: 0.125rem;
}
.py-1 {
  padding-top: 0.25rem;
  padding-bottom: 0.25rem;
}
.py-2 {
  padding-top: 0.5rem;
  padding-bottom: 0.5rem;
}
.py-3 {
  padding-top: 0.75rem;
  padding-bottom: 0.75rem;
}
.py-6 {
  padding-top: 1.5rem;
  padding-bottom: 1.5rem;
}
.pb-2 {
  padding-bottom: 0.5rem;
}
.pt-0 {
  padding-top: 0px;
}
.text-left {
  text-align: left;
}
.text-center {
  text-align: center;
}
.align-middle {
  vertical-align: middle;
}
.text-2xl {
  font-size: 1.5rem;
  line-height: 2rem;
}
.text-3xl {
  font-size: 1.875rem;
  line-height: 2.25rem;
}
.text-\\[10px\\] {
  font-size: 10px;
}
.text-base {
  font-size: 1rem;
  line-height: 1.5rem;
}
.text-lg {
  font-size: 1.125rem;
  line-height: 1.75rem;
}
.text-sm {
  font-size: 0.875rem;
  line-height: 1.25rem;
}
.text-xs {
  font-size: 0.75rem;
  line-height: 1rem;
}
.font-bold {
  font-weight: 700;
}
.font-medium {
  font-weight: 500;
}
.font-semibold {
  font-weight: 600;
}
.leading-7 {
  line-height: 1.75rem;
}
.leading-none {
  line-height: 1;
}
.tracking-tight {
  letter-spacing: -0.025em;
}
.text-accent-foreground {
  color: hsl(var(--accent-foreground));
}
.text-amber-800 {
  --tw-text-opacity: 1;
  color: rgb(146 64 14 / var(--tw-text-opacity, 1));
}
.text-card-foreground {
  color: hsl(var(--card-foreground));
}
.text-destructive {
  color: hsl(var(--destructive));
}
.text-destructive-foreground {
  color: hsl(var(--destructive-foreground));
}
.text-emerald-700 {
  --tw-text-opacity: 1;
  color: rgb(4 120 87 / var(--tw-text-opacity, 1));
}
.text-foreground {
  color: hsl(var(--foreground));
}
.text-muted-foreground {
  color: hsl(var(--muted-foreground));
}
.text-primary-foreground {
  color: hsl(var(--primary-foreground));
}
.text-secondary-foreground {
  color: hsl(var(--secondary-foreground));
}
.antialiased {
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
.accent-primary {
  accent-color: hsl(var(--primary));
}
.opacity-90 {
  opacity: 0.9;
}
.shadow {
  --tw-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1);
  --tw-shadow-colored: 0 1px 3px 0 var(--tw-shadow-color), 0 1px 2px -1px var(--tw-shadow-color);
  box-shadow: var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow);
}
.shadow-lg {
  --tw-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1);
  --tw-shadow-colored: 0 10px 15px -3px var(--tw-shadow-color), 0 4px 6px -4px var(--tw-shadow-color);
  box-shadow: var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow);
}
.shadow-sm {
  --tw-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --tw-shadow-colored: 0 1px 2px 0 var(--tw-shadow-color);
  box-shadow: var(--tw-ring-offset-shadow, 0 0 #0000), var(--tw-ring-shadow, 0 0 #0000), var(--tw-shadow);
}
.outline {
  outline-style: solid;
}
.filter {
  filter: var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow);
}
.transition-all {
  transition-property: all;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  transition-duration: 150ms;
}
.transition-colors {
  transition-property: color, background-color, border-color, text-decoration-color, fill, stroke;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  transition-duration: 150ms;
}
.transition-transform {
  transition-property: transform;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  transition-duration: 150ms;
}

/* shadcn/ui \xB7 new-york \xB7 zinc\uFF08\u6D45\u8272\uFF09\u3002\u53EA\u5728\u539F\u578B iframe \u91CC\u751F\u6548\uFF0C\u4E0D\u4F1A\u6C61\u67D3 DSH \u9875\u9762\u3002 */

.placeholder\\:text-muted-foreground::placeholder {
  color: hsl(var(--muted-foreground));
}

.last\\:border-0:last-child {
  border-width: 0px;
}

.hover\\:bg-accent:hover {
  background-color: hsl(var(--accent));
}

.hover\\:bg-destructive\\/90:hover {
  background-color: hsl(var(--destructive) / 0.9);
}

.hover\\:bg-muted\\/50:hover {
  background-color: hsl(var(--muted) / 0.5);
}

.hover\\:bg-primary\\/90:hover {
  background-color: hsl(var(--primary) / 0.9);
}

.hover\\:bg-secondary\\/80:hover {
  background-color: hsl(var(--secondary) / 0.8);
}

.hover\\:text-accent-foreground:hover {
  color: hsl(var(--accent-foreground));
}

.hover\\:text-foreground:hover {
  color: hsl(var(--foreground));
}

.focus-visible\\:outline-none:focus-visible {
  outline: 2px solid transparent;
  outline-offset: 2px;
}

.focus-visible\\:ring-1:focus-visible {
  --tw-ring-offset-shadow: var(--tw-ring-inset) 0 0 0 var(--tw-ring-offset-width) var(--tw-ring-offset-color);
  --tw-ring-shadow: var(--tw-ring-inset) 0 0 0 calc(1px + var(--tw-ring-offset-width)) var(--tw-ring-color);
  box-shadow: var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow, 0 0 #0000);
}

.focus-visible\\:ring-ring:focus-visible {
  --tw-ring-color: hsl(var(--ring));
}
`;var st=`.daw-proto-editor {
  --proto-surface: var(--daw-surface, #fff);
  --proto-stage: var(--daw-bg, #eef2f8);
  --proto-text: var(--daw-text, #162133);
  --proto-muted: var(--daw-text-secondary, #52637c);
  --proto-rule: var(--daw-border, #dbe3ef);
  --proto-accent: var(--daw-brand, #3849e6);
  --proto-selection: color-mix(in srgb, var(--proto-accent) 10%, var(--proto-surface));
  --proto-shadow: 0 2px 5px #12203a0b, 0 12px 30px #12203a12;
  position: absolute;
  inset: 0;
  z-index: 40;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  container: prototype / inline-size;
  background: var(--proto-stage);
  color: var(--proto-text);
  font: inherit;
}

.daw-proto-workspace-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  min-height: 52px;
  padding: 6px 14px;
  background: var(--proto-surface);
  border-bottom: 1px solid var(--proto-rule);
}

.daw-proto-workspace-title { flex: 1; min-width: 0; }

.daw-proto-workspace-title h2 {
  margin: 0;
  overflow: hidden;
  color: inherit;
  font-size: 14px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.daw-proto-workspace-title span,
.daw-proto-workspace-status { color: var(--proto-muted); font-size: 11px; }
.daw-proto-workspace-status[data-error="true"] { color: var(--daw-danger, #b62e40); }

.daw-proto-workspace-bar button,
.daw-proto-panel-head button,
.daw-proto-stage-tools button,
.daw-proto-candidate-bar button,
.daw-proto-dock-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 30px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
}

.daw-proto-editor button:focus-visible { outline: 2px solid var(--proto-accent); outline-offset: 2px; }
.daw-proto-editor button:disabled { cursor: default; opacity: .45; }
.daw-proto-workspace-bar .daw-proto-workspace-back { border-color: var(--proto-rule); }

.daw-proto-workspace-bar button:not(:disabled):hover,
.daw-proto-panel-head button:hover,
.daw-proto-stage-tools button:not(:disabled):hover,
.daw-proto-candidate-bar button:hover { background: var(--proto-selection); }

.daw-proto-workspace-bar .daw-proto-workspace-save,
.daw-proto-candidate-bar .daw-proto-accent {
  border-color: var(--proto-accent);
  background: var(--proto-accent);
  color: var(--daw-on-brand, #fff);
  font-weight: 600;
}
.daw-proto-workspace-bar .daw-proto-workspace-save:not(:disabled):hover,
.daw-proto-candidate-bar .daw-proto-accent:hover {
  background: color-mix(in srgb, var(--proto-accent) 85%, #162133);
}

.daw-proto-workspace-body,
.daw-proto-workspace-puck { min-width: 0; min-height: 0; height: 100%; }
.daw-proto-workspace-state { padding: 20px; }
.daw-proto-workspace-puck .Puck {
  --puck-color-surface: var(--proto-surface);
  --puck-color-surface-subtle: var(--proto-stage);
  --puck-color-border: var(--proto-rule);
  --puck-color-text: var(--proto-text);
  --puck-color-text-secondary: var(--proto-muted);
  --puck-font-family: inherit;
  --puck-drawer-item-space: 6px 8px;
  --puck-drawer-item-radius: 7px;
  --puck-drawer-item-font-size: 12px;
  --puck-drawer-item-border-width: 0;
  --puck-drawer-item-color-bg: transparent;
}

.daw-proto-layout {
  position: relative;
  display: grid;
  grid-template-columns: clamp(156px, 17cqi, 220px) minmax(0, 1fr) clamp(206px, 23cqi, 278px);
  height: 100%;
  overflow: hidden;
  background: radial-gradient(color-mix(in srgb, var(--proto-muted) 25%, transparent) .75px, transparent .75px) 0 0 / 18px 18px var(--proto-stage);
  color: var(--proto-text);
}

.daw-proto-library,
.daw-proto-inspector {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  min-height: 0;
  min-width: 0;
}

.daw-proto-library {
  z-index: 2;
  margin: 12px 0 12px 12px;
  border: 1px solid var(--proto-rule);
  border-radius: 13px;
  background: var(--daw-glass-panel, var(--proto-surface));
  box-shadow: var(--proto-shadow);
}

.daw-proto-inspector {
  z-index: 2;
  background: var(--proto-surface);
  border-inline-start: 1px solid var(--proto-rule);
}

.daw-proto-panel-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 9px;
  border-bottom: 1px solid var(--proto-rule);
}
.daw-proto-inspector .daw-proto-panel-head { min-height: 58px; padding: 9px 14px; }
.daw-proto-panel-head strong,
.daw-proto-panel-head small { display: block; font-size: 12px; }
.daw-proto-panel-head small { margin-top: 3px; color: var(--proto-muted); overflow-wrap: anywhere; }

.daw-proto-tabs {
  display: grid;
  flex: 1;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--proto-muted) 8%, transparent);
}
.daw-proto-panel-head [role="tab"] { min-height: 26px; padding-inline: 4px; color: var(--proto-muted); }
.daw-proto-panel-head [aria-selected="true"] {
  background: var(--proto-surface);
  color: var(--proto-accent);
  box-shadow: 0 1px 3px #12203a14;
  font-weight: 600;
}

.daw-proto-library-body,
.daw-proto-inspector-body { min-height: 0; overflow: auto; overscroll-behavior: contain; }
.daw-proto-library-body { padding: 7px; }
.daw-proto-library-body [class*="_Drawer_"] { gap: 2px; }
.daw-proto-library-body [class*="_OutlineHeader_"] { padding: 0 0 4px; justify-content: flex-end; }
.daw-proto-library-body [class*="_OutlineHeader_"] > h2 { display: none; }
.daw-proto-library-body [class*="_OutlineWrapper-layers_"] { padding: 0; }
.daw-proto-inspector-body [class*="_PuckFields-rows_"] > * { padding: 9px 14px; }
.daw-proto-library-body [class*="_DrawerItem-draggable_"] svg { width: 15px; height: 15px; flex: none; }

.daw-proto-stage { position: relative; min-width: 0; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); }
.daw-proto-stage-tools {
  position: absolute;
  z-index: 1;
  inset: 12px 12px auto auto;
  display: flex;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--proto-rule);
  border-radius: 10px;
  background: var(--proto-surface);
  box-shadow: 0 2px 4px #12203a08;
}
.daw-proto-stage-tools .daw-proto-history { min-height: 27px; width: 29px; padding: 0; font-size: 17px; }
.daw-proto-panel-head .daw-proto-narrow-close,
.daw-proto-stage-tools .daw-proto-drawer-toggle { display: none; }

.daw-proto-native-canvas { height: 100%; min-width: 0; min-height: 0; }
.daw-proto-editor .daw-proto-layout .daw-proto-native-canvas [class*="_PuckLayout-inner_"] {
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  grid-template-areas: "editor";
  background: transparent;
}
.daw-proto-native-canvas [class*="_PuckLayout-header_"],
.daw-proto-native-canvas [class*="_PuckLayout-nav_"],
.daw-proto-native-canvas [class*="_Sidebar_"],
.daw-proto-native-canvas [class*="_Sidebar-resizeHandle_"] { display: none !important; }
.daw-proto-native-canvas [class*="_PuckCanvas_"] {
  grid-area: editor;
  background: transparent;
  padding: 12px 16px 76px;
}
.daw-proto-native-canvas [class*="_PuckCanvas-controls_"] { padding: 0 78px 14px 0; }
.daw-proto-native-canvas [class*="_PuckCanvas-root_"] { box-shadow: 0 6px 21px #12203a15; }

.daw-proto-dock {
  position: absolute;
  z-index: 1;
  inset: auto 10px 14px;
  display: grid;
  justify-items: center;
  gap: 6px;
  pointer-events: none;
}
.daw-proto-dock[hidden],
.daw-proto-dock-chat[hidden] { display: none; }
.daw-proto-dock-trigger,
.daw-proto-dock-chat { pointer-events: auto; }
.daw-proto-dock-trigger {
  min-height: 34px;
  padding: 0 12px;
  border-color: var(--proto-rule);
  border-radius: 11px;
  background: var(--proto-surface);
  box-shadow: var(--proto-shadow);
  font-weight: 620;
}
.daw-proto-dock-trigger:hover,
.daw-proto-dock-trigger[aria-expanded="true"] { background: var(--proto-selection); }
.daw-proto-dock-trigger > span { color: var(--proto-accent); }
.daw-proto-dock-trigger > small {
  max-width: 130px;
  overflow: hidden;
  padding-inline-start: 7px;
  border-inline-start: 1px solid var(--proto-rule);
  color: var(--proto-muted);
  text-overflow: ellipsis;
}
.daw-proto-dock-chat {
  width: min(540px, 100%);
  max-height: min(390px, 46vh);
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--proto-rule);
  border-radius: 13px;
  background: var(--proto-surface);
  box-shadow: var(--proto-shadow);
}
.daw-proto-dock[data-open="true"] .daw-proto-dock-trigger { display: none; }

.daw-proto-candidate {
  position: absolute;
  inset: 0;
  z-index: 3;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  background: var(--proto-stage);
}
.daw-proto-candidate-bar {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 7px 10px;
  border-bottom: 1px solid var(--proto-rule);
  background: var(--proto-surface);
  font-size: 12px;
}
.daw-proto-candidate-bar strong { flex: 1; }
.daw-proto-candidate-page { display: grid; align-content: start; justify-items: center; overflow: auto; margin: 14px; }

@container prototype (max-width: 820px) {
  .daw-proto-layout { grid-template-columns: minmax(0, 1fr); }
  .daw-proto-library,
  .daw-proto-inspector {
    display: none;
    position: absolute;
    inset-block: 56px 12px;
    margin: 0;
    width: min(250px, calc(100% - 24px));
    border: 1px solid var(--proto-rule);
    border-radius: 13px;
    box-shadow: var(--proto-shadow);
  }
  .daw-proto-library { inset-inline-start: 12px; }
  .daw-proto-inspector { inset-inline-end: 12px; }
  .daw-proto-layout[data-drawer="library"] .daw-proto-library,
  .daw-proto-layout[data-drawer="inspector"] .daw-proto-inspector { display: grid; }
  .daw-proto-panel-head .daw-proto-narrow-close,
  .daw-proto-stage-tools .daw-proto-drawer-toggle { display: inline-flex; }
  .daw-proto-stage-tools .daw-proto-drawer-toggle { min-height: 27px; padding-inline: 7px; }
  .daw-proto-stage-tools { inset-inline-end: 8px; }
  .daw-proto-native-canvas [class*="_PuckCanvas_"] { padding: 59px 10px 66px; }
  .daw-proto-native-canvas [class*="_PuckCanvas-controls_"] { padding: 0 0 12px; }
}

@container prototype (max-width: 445px) {
  .daw-proto-workspace-bar { gap: 7px; padding-inline: 8px; }
  .daw-proto-workspace-title span { display: none; }
  .daw-proto-workspace-status { max-width: 26%; overflow: auto; }
  .daw-proto-dock-chat { max-height: 56vh; }
}

.daw-proto-workspace-bar { background: var(--daw-glass-chrome, var(--proto-surface)); backdrop-filter: var(--daw-glass-filter, none); }
.daw-proto-library,
.daw-proto-inspector,
.daw-proto-dock-chat {
  background: var(--daw-glass-panel, var(--proto-surface));
  backdrop-filter: var(--daw-glass-filter, none);
}
.daw-proto-stage-tools,
.daw-proto-dock-trigger {
  background: var(--daw-glass-chrome, var(--proto-surface));
  backdrop-filter: var(--daw-glass-filter, none);
}

.daw-proto-palette { display: grid; gap: 2px; }
.daw-proto-palette > button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  min-height: 29px;
  padding: 4px 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--proto-text);
  font: inherit;
  text-align: start;
  cursor: grab;
}
.daw-proto-palette > button:hover { background: var(--proto-selection); }
.daw-proto-palette > button > :first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.daw-proto-palette > button > :last-child { color: var(--proto-muted); }

.daw-proto-free-stage,
.daw-proto-free { min-width: 0; min-height: 0; height: 100%; }
.daw-proto-free { position: relative; }
.daw-proto-free-viewport {
  height: 100%;
  padding: 58px 22px 64px;
  overflow: auto;
  overscroll-behavior: contain;
}
.daw-proto-paper {
  width: max-content;
  margin-inline: auto;
  outline: 1px solid var(--proto-rule);
  box-shadow: 0 7px 28px #12203a19;
}
.daw-proto-free-view-controls {
  position: absolute;
  inset: auto 12px 14px auto;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--proto-rule);
  border-radius: 9px;
  background: var(--daw-glass-chrome, var(--proto-surface));
  backdrop-filter: var(--daw-glass-filter, none);
  box-shadow: 0 2px 5px #12203a0b;
}
.daw-proto-free-view-controls button {
  min-height: 28px;
  min-width: 26px;
  padding: 0 4px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.daw-proto-free-view-controls button:hover { background: var(--proto-selection); }
.daw-proto-free-view-controls button:nth-child(2) { min-width: 48px; font-variant-numeric: tabular-nums; }

.daw-proto-geometry {
  display: grid;
  gap: 9px;
  padding: 11px 14px;
  border-bottom: 1px solid var(--proto-rule);
}
.daw-proto-coordinate-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.daw-proto-coordinate-grid > label {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding-inline: 7px 1px;
  border: 1px solid var(--proto-rule);
  border-radius: 6px;
  background: var(--proto-surface);
  color: var(--proto-muted);
}
.daw-proto-geometry :is(input, select) {
  min-width: 0;
  width: 100%;
  padding: 4px;
  border: 0;
  background: var(--proto-surface);
  color: var(--proto-text);
  font: inherit;
  font-variant-numeric: tabular-nums;
}
.daw-proto-geometry select { border: 1px solid var(--proto-rule); border-radius: 6px; }
.daw-proto-coordinate-grid > label:focus-within { border-color: var(--proto-accent); }
.daw-proto-coordinate-grid input:focus { outline: none; }

@container prototype (max-width: 820px) {
  .daw-proto-free-viewport { padding-top: 62px; }
}
@container prototype (max-width: 445px) {
  .daw-proto-free-view-controls { inset: 49px 10px auto auto; }
  .daw-proto-free-viewport { padding-top: 90px; }
  .daw-proto-stage-tools { max-width: calc(100% - 12px); flex-wrap: wrap; justify-content: end; }
}
`;var je=xe(require("react"),1),S=require("react/jsx-runtime");var Y={mobile:390,desktop:1024},O="free",ce="auto",le=12,Yt=16e3;function oe(e){if(!e||![e.x,e.y,e.w,e.h].every(Number.isFinite))return null;let t=(r,o)=>Math.round(Math.min(Yt,Math.max(o,r)));return{x:t(e.x,0),y:t(e.y,0),w:t(e.w,le),h:t(e.h,le)}}var Xt={Heading:[420,40],Text:[560,58],Button:[128,38],Input:[320,62],Textarea:[440,104],Select:[260,62],Checkbox:[220,28],Switch:[210,32],Badge:[116,30],Alert:[540,76],Upload:[430,116],Table:[610,184],Tabs:[310,40],Stat:[240,100],Navbar:[600,54],Sidebar:[200,210],Divider:[450,24],Image:[320,128],Card:[460,224],Section:[540,240],Columns:[540,240],Dialog:[500,310]};function _e(e,t,r,o){let[a,s]=Xt[e]||[340,152];return oe({x:r,y:o,w:Math.min(a,Math.max(160,t-r-20)),h:s})}function te(e,t,r=0){let o=r;return(e||[]).map(a=>{var d;let s=oe((d=a==null?void 0:a.props)==null?void 0:d.dshFrame)||_e(a==null?void 0:a.type,t,r,o);return o=Math.max(o,s.y+s.h+14),s})}function Me(e,t){return Math.max(160,e==="Columns"?(t-16)/2:t-24)}function ie(e,t){return te(e==null?void 0:e.content,t,24).reduce((r,o)=>({width:Math.max(r.width,o.x+o.w+20),height:Math.max(r.height,o.y+o.h+28)}),{width:t,height:t===Y.mobile?720:640})}var{useEffect:qt,useRef:dt,useState:Te}=je.default,Ee="application/x-dsh-prototype-component",lt=e=>{var t;return Array.from(((t=e.dataTransfer)==null?void 0:t.types)||[]).includes(Ee)};function pt({components:e,onInsert:t}){return(0,S.jsx)("div",{className:"daw-proto-palette",children:Object.entries(e).map(([r,o])=>(0,S.jsxs)(A.Button,{type:"button",title:o.label,draggable:!0,onDragStart:a=>{a.dataTransfer.setData(Ee,r),a.dataTransfer.effectAllowed="copy"},onClick:()=>t(r),children:[(0,S.jsx)("span",{children:o.label}),(0,S.jsx)("span",{"aria-hidden":!0,children:"\u283F"})]},r))})}function Vt({field:e,value:t,onChange:r}){return(0,S.jsxs)("label",{children:[(0,S.jsx)("span",{children:e.toUpperCase()}),(0,S.jsx)("input",{type:"number","aria-label":e.toUpperCase(),min:e==="w"||e==="h"?le:0,step:1,defaultValue:t,onBlur:o=>{let a=o.currentTarget.valueAsNumber;if(!Number.isFinite(a)||a===t){o.currentTarget.value=t;return}r(a)},onKeyDown:o=>{o.key==="Enter"&&o.currentTarget.blur()}})]})}function ut({selection:e,zone:t,width:r,labels:o,onUpdate:a}){if(!e)return null;let{item:s,index:d,items:l,layout:y}=e,h=y===O?te(l,r,t==="root:default-zone"?24:0)[d]:null,b=e.hasSlots;return(0,S.jsxs)(je.default.Fragment,{children:[h?(0,S.jsxs)("section",{className:"daw-proto-geometry","aria-label":o.geometry,children:[(0,S.jsx)("strong",{children:o.geometry}),(0,S.jsx)("div",{className:"daw-proto-coordinate-grid",children:["x","y","w","h"].map(c=>(0,S.jsx)(Vt,{field:c,value:h[c],onChange:p=>a(s.props.id,{dshFrame:oe({...h,[c]:p})})},s.props.id+":"+c+":"+h[c]))})]}):null,b?(0,S.jsxs)("label",{className:"daw-proto-geometry",children:[(0,S.jsx)("strong",{children:o.containerLayout}),(0,S.jsx)(A.Select,{value:s.props.dshLayout===O?O:ce,onChange:c=>a(s.props.id,{dshLayout:c.currentTarget.value}),children:[(0,S.jsx)("option",{value:O,children:o.free}),(0,S.jsx)("option",{value:ce,children:o.auto})]})]}):null]})}var Zt={nw:[-1,-1],ne:[1,-1],sw:[-1,1],se:[1,1]};function ct(e,t){let r=t.clientX-e.x,o=t.clientY-e.y,a=e.rect,s=Zt[e.corner];if(!s)return oe({...a,x:a.x+r,y:a.y+o});let d=s[0]<0?Math.max(0,Math.min(a.x+r,a.x+a.w-le)):a.x,l=s[1]<0?Math.max(0,Math.min(a.y+o,a.y+a.h-le)):a.y;return oe({x:d,y:l,w:s[0]<0?a.x+a.w-d:a.w+r,h:s[1]<0?a.y+a.h-l:a.h+o})}function ht({Frame:e,pack:t,data:r,width:o,pageWidth:a,projectComponents:s,labels:d,selectedId:l,onSelect:y,onUpdate:h,onInsert:b}){let c=dt(null),p=dt(null),[w,m]=Te(null),[k,v]=Te(null),[U,_]=Te(a),L=ie(r,a),N=Math.min(1,Math.max(.12,(U-44)/L.width)),z=k!=null?k:N;qt(()=>{let g=c.current,P=()=>_(g.clientWidth);if(P(),typeof ResizeObserver!="function")return;let M=new ResizeObserver(P);return M.observe(g),()=>M.disconnect()},[]);function f(g,P,M,H){g.button!==0||!g.isPrimary||(g.preventDefault(),g.stopPropagation(),y(P),M&&(g.currentTarget.setPointerCapture&&g.currentTarget.setPointerCapture(g.pointerId),p.current={id:P,rect:M,corner:H,pointer:g.pointerId,x:g.clientX,y:g.clientY}))}function V(g){let P=p.current;(P==null?void 0:P.pointer)===g.pointerId&&(g.stopPropagation(),m({id:P.id,rect:ct(P,g)}))}function E(g,P){let M=p.current;if((M==null?void 0:M.pointer)!==g.pointerId||(p.current=null,m(null),!P))return;let H=ct(M,g);Object.keys(H).some(B=>H[B]!==M.rect[B])&&h(M.id,{dshFrame:H})}function I(g){lt(g)&&(g.preventDefault(),g.stopPropagation(),g.dataTransfer.dropEffect="copy")}function T(g,P,M){if(!lt(g))return;g.preventDefault(),g.stopPropagation();let H=g.currentTarget.getBoundingClientRect(),B=M===O?{x:g.clientX-H.left,y:g.clientY-H.top,width:H.width}:null;b(g.dataTransfer.getData(Ee),P,B)}return(0,S.jsxs)("div",{className:"daw-proto-free",children:[(0,S.jsx)("div",{className:"daw-proto-free-viewport",ref:c,children:(0,S.jsx)("div",{className:"daw-proto-paper",children:(0,S.jsx)(e,{pack:t,data:r,width:o,scale:z,maxHeight:1/0,projectComponents:s,interaction:{selectedId:l,draft:w,labels:d,pointerDown:f,pointerMove:V,pointerEnd:E,dragOver:I,drop:T,clear:()=>y(null)}})})}),(0,S.jsxs)("div",{className:"daw-proto-free-view-controls",children:[(0,S.jsx)(A.Button,{type:"button",title:d.zoomOut,"aria-label":d.zoomOut,disabled:z<=.12,onClick:()=>v(Math.max(.12,z-.1)),children:"\u2212"}),(0,S.jsx)(A.Button,{type:"button",title:d.fit,onClick:()=>v(null),children:Math.round(z*100)+"%"}),(0,S.jsx)(A.Button,{type:"button",title:d.zoomIn,"aria-label":d.zoomIn,disabled:z>=2,onClick:()=>v(Math.min(2,z+.1)),children:"+"})]})]})}var Jt=de,Kt="/agent-whales/api",{useEffect:fe,useMemo:Ie,useRef:$,useState:q}=D,gt={id:"shadcn",name:"shadcn/ui\uFF08\u5185\u7F6E\uFF09",builtin:!0,components:ot,raw:nt,css:it,rootClass:at},Ce=new Map([["shadcn",Promise.resolve(gt)]]),mt={react:D,"react-dom":Fe,"react/jsx-runtime":Gt};function Qt(e,t,r){let o={exports:{}},a=l=>{if(mt[l])return mt[l];throw new Error("\u7EC4\u4EF6\u5305 "+e.id+" \u53EA\u80FD require react / react-dom / react/jsx-runtime\uFF0C\u51FA\u73B0\u4E86 "+l)};new Function("module","exports","require",t)(o,o.exports,a);let s=o.exports&&o.exports.default?o.exports.default:o.exports;typeof s=="function"&&(s=s(D));let d=s&&s.components?s.components:s;if(!d||typeof d!="object")throw new Error("\u7EC4\u4EF6\u5305 "+e.id+" \u6CA1\u6709\u5BFC\u51FA\u7EC4\u4EF6\u8868");return{id:e.id,name:e.name||e.id,builtin:!1,components:d,raw:s&&s.raw||null,css:r||"",rootClass:s&&s.rootClass||e.rootClass||""}}function bt(e){let t=e&&typeof e.id=="string"?e.id:"shadcn";if(Ce.has(t))return Ce.get(t);let r=Kt+"/component-packs/"+encodeURIComponent(t),o=Promise.all([fetch(r+"/bundle.js").then(a=>{if(!a.ok)throw new Error("bundle.js "+a.status);return a.text()}),fetch(r+"/styles.css").then(a=>a.ok?a.text():"",()=>"")]).then(([a,s])=>Qt(e,a,s));return o.catch(()=>Ce.delete(t)),Ce.set(t,o),o}function Ue(e){let t=e&&e.id?e.id:"shadcn",[r,o]=q(()=>t==="shadcn"?{pack:gt,error:""}:{pack:null,error:""});return fe(()=>{let a=!0;return bt(e||{id:t}).then(s=>{a&&o({pack:s,error:""})},s=>{a&&o({pack:null,error:String(s&&s.message||s)})}),()=>{a=!1}},[t]),r}function wt(e){return function(){return(0,i.jsx)("div",{style:{border:"1px dashed #c4c4c4",borderRadius:6,padding:"8px 10px",fontSize:12,color:"#888",background:"#fafafa"},children:"\uFF08\u5F53\u524D\u7EC4\u4EF6\u5305\u6CA1\u6709\u300C"+e+"\u300D\uFF09"})}}function xt(e){let t=de.filter(r=>e&&e.components&&typeof e.components[r]=="function");return{covered:t.length,total:de.length,missing:de.filter(r=>t.indexOf(r)<0)}}var De=30;function $t(e,t){return function(){return(0,i.jsx)("div",{style:{border:"1px dashed #c4c4c4",borderRadius:6,padding:"8px 10px",fontSize:12,color:"#888",background:"#fafafa"},children:"\uFF08\u9879\u76EE\u7EC4\u4EF6\u300C"+e+"\u300D"+(t||"\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301\u6C99\u7BB1\u6E32\u67D3")+"\uFF09"})}}var yt=function(){let e=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<meta name="whales-boot-id" content="">
<title>puck-island</title>
<style>
html,body{margin:0;padding:0;background:#fff}
body{font:14px/1.5 var(--whales-host-font,system-ui),sans-serif;color:#18181b}
button,input,textarea,select{font-family:inherit}
#root{padding:0}
.wds-error{border:1px solid #dc2626;background:#fef2f2;color:#991b1b;border-radius:8px;padding:10px 12px;margin:8px;font:12px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-word}
.wds-pick *{cursor:crosshair !important}
.wds-pick-hover{outline:2px solid #2563eb !important;outline-offset:1px !important}
.wds-empty{display:flex;align-items:center;justify-content:center;height:100%;color:#9ca3af;font-size:12px}
</style>
</head><body><div id="root"></div>
<script>
(function () {
  "use strict";
  var parentWin = window.parent;
  var nonce = "";
  var rootEl = document.getElementById("root");
  var state = {
    pack: null,
    packTable: null,
    components: {},   // name -> \u7F16\u8BD1\u4EA7\u7269\u5BFC\u51FA\u7684\u7EC4\u4EF6
    compiled: {},     // name -> \u7F16\u8BD1\u4EA7\u7269\u6E90\u7801\uFF08\u9700\u8981\u65F6\u61D2\u52A0\u8F7D\uFF09
    mounts: {},       // mountId -> { root, options }
    consoleErrors: [],
    pickMode: false,
    pickTarget: null
  };

  function report(msg) {
    msg.nonce = nonce;
    try { parentWin.postMessage(msg, "*"); } catch (error) { /* \u7236\u9875\u9762\u4E0D\u53EF\u8FBE\u65F6\u53EA\u80FD\u9759\u9ED8 */ }
  }

  window.onerror = function (message, source, line, column) {
    report({ type: "error", phase: "onerror", message: String(message), line: line, column: column });
    return false;
  };
  window.addEventListener("unhandledrejection", function (event) {
    report({ type: "error", phase: "unhandledrejection", message: String(event.reason && event.reason.message || event.reason) });
  });
  var origError = console.error;
  console.error = function () {
    var parts = Array.prototype.slice.call(arguments).map(function (value) { return String(value); });
    state.consoleErrors.push(parts.join(" "));
    if (state.consoleErrors.length > 30) state.consoleErrors.shift();
    try { origError.apply(console, arguments); } catch (error) { /* \u5FFD\u7565 */ }
  };

  // \u2500\u2500 \u6A21\u5757\u6620\u5C04\uFF08P0 \u4E09\u6761\u5751\u90FD\u5728\u8FD9\u91CC\uFF09\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
  function makeRequire(spec) {
    if (spec === "@cds") {
      if (!state.packTable) throw new Error("\u5F53\u524D\u7EC4\u4EF6\u5305\u6CA1\u6709 raw \u5BFC\u51FA\uFF1A\u4E0D\u80FD import @cds");
      return state.packTable;
    }
    if (spec.indexOf("@project/") === 0) {
      var name = spec.slice("@project/".length);
      if (!state.components[name]) throw new Error("\u6C99\u7BB1\uFF1A@project/" + name + " \u8FD8\u6CA1\u52A0\u8F7D");
      // components[name] \u73B0\u5728\u662F { component, code }\uFF08\u89C1 ensureComponent \u7684\u7F13\u5B58\u6539\u9020\uFF09
      return { __esModule: true, default: state.components[name].component };
    }
    if (window.__whalesRequire) return window.__whalesRequire(spec);
    throw new Error("\u6C99\u7BB1\uFF1A\u6CA1\u6709\u8FD0\u884C\u65F6\uFF0C\u65E0\u6CD5\u52A0\u8F7D\u6A21\u5757 " + spec);
  }

  function defineCommonJs(code, name) {
    var module = { exports: {} };
    var fn = new Function("module", "exports", "require", code + "\\n//# sourceURL=whales-design/" + String(name || "module") + ".js");
    fn(module, module.exports, makeRequire);
    return module.exports;
  }

  function exportOf(moduleExports, name) {
    // \u5FC5\u987B\u662F\u51FD\u6570\uFF08\u7EC4\u4EF6\uFF09\u2014\u2014\u62FF\u5230 React \u5143\u7D20\u5BF9\u8C61\u4F1A\u5728 createElement \u65F6\u62A5 React #31
    const candidates = [
      moduleExports && moduleExports.default,
      moduleExports && moduleExports[name],
      moduleExports
    ];
    for (const candidate of candidates) {
      if (typeof candidate === "function") return candidate;
      // forwardRef / memo \u7ED3\u679C\u662F\u5BF9\u8C61\u4F46\u5E26 $$typeof\uFF0C\u4E5F\u662F\u5408\u6CD5\u7EC4\u4EF6\u7C7B\u578B
      if (candidate && typeof candidate === "object" && candidate.$$typeof) return candidate;
    }
    return null;
  }

  // \u2500\u2500 \u7EC4\u4EF6\u5305\uFF1ACommonJS\uFF0C\u5BFC\u51FA { components, raw, rootClass(-ish) } \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
  function installPack(code) {
    var exported = defineCommonJs(code, "pack");
    state.pack = exported;
    // \u5305\u7684\u5F62\u72B6\u4E24\u79CD\u90FD\u89C1\u5F97\u5230\uFF1Amodule.exports = { components, raw }\uFF08\u5185\u7F6E/\u672C\u5730 esbuild \u4EA7\u7269\uFF09\uFF0C
    // \u6216 esbuild \u52A0\u4E86 __esModule \u540E\u7684 { default: {\u2026}, \u2026 }\u3002**\u5148\u8BA4\u81EA\u5DF1\u8EAB\u4E0A\u7684 raw**\uFF0C\u518D\u9000\u56DE default\u3002
    var ns = exported;
    if (!(ns && ns.raw) && exported && exported.default && typeof exported.default === "object") {
      ns = Object.assign({}, exported.default, exported);
    }
    var rawNs = ns && ns.raw ? ns.raw : null;
    if (rawNs) {
      // \u644A\u5E73\u6210\u666E\u901A\u5BF9\u8C61\uFF1Asucrase \u7684 import { X } from "@cds" \u4F1A\u8D70 _interopRequireDefault\uFF0C
      // \u6CA1\u6709 __esModule \u5C31\u88AB\u5305\u6210 {default: obj}\uFF0C_cds.X \u53D6\u4E0D\u5230\u3002
      var table = {};
      Object.keys(rawNs).forEach(function (key) { table[key] = rawNs[key]; });
      table.__esModule = true;
      table.default = table;
      state.packTable = table;
    }
    return { rawCount: rawNs ? Object.keys(rawNs).length : 0 };
  }

  // \u2500\u2500 \u6E32\u67D3 \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
  function ensureComponent(entry) {
    // entry: { name, code }  \u2014\u2014 \u7F16\u8BD1\u4EA7\u7269\u5DF2\u7ECF\u662F CommonJS \u5F62\u6001
    // \u7F13\u5B58\u8981\u6309\u300C\u540D\u5B57 + \u4EE3\u7801\u300D\u5224\uFF08P2 \u5BA1\u8BA1 I3\uFF09\uFF1A\u53EA\u6309\u540D\u5B57\u5224\u4F1A\u8BA9\u7F16\u8F91\u5668\u91CC\u6539\u5B8C\u6E90\u7801\u540E\u4ECD\u7136\u6E32\u67D3\u65E7\u7EC4\u4EF6\u3002
    // \u4EE3\u7801\u53D8\u4E86\u5C31\u91CD\u65B0\u6C42\u503C\uFF08\u540C\u4E00\u4E2A\u540D\u5B57\u7684\u65B0\u65E7\u4E24\u4EFD\u4E0D\u4F1A\u4E92\u76F8\u6C61\u67D3\uFF0C\u65E7\u7684\u81EA\u7136\u88AB\u66FF\u6362\uFF09\u3002
    var cached = state.components[entry.name];
    if (cached && cached.code === entry.code) return cached.component;
    var exported = defineCommonJs(entry.code, entry.name);
    var component = exportOf(exported, entry.name);
    if (component === null) throw new Error("\u7EC4\u4EF6 " + entry.name + " \u6CA1\u6709 export default \u4E00\u4E2A React \u7EC4\u4EF6");
    state.components[entry.name] = {
      component: component,
      code: entry.code,
      projectCss: typeof exported.__whalesProjectCss === "string" ? exported.__whalesProjectCss : "",
      css: typeof exported.css === "string" ? exported.css : ""
    };
    if (exported && exported.jsxTable) state.jsxTable = state.jsxTable || {};
    return component;
  }

  // \u9519\u8BEF\u8FB9\u754C\uFF1A\u6E32\u67D3\u51FA\u9519\u663E\u793A\u7EA2\u6846\uFF0C\u4E0D\u767D\u5C4F
  function ErrorBox(props) {
    var React = window.__whalesRuntime.React;
    var bound = React.createElement("div", { className: "wds-error" }, props.message);
    return bound;
  }

  function renderInto(container, Component, props, label) {
    var runtime = window.__whalesRuntime;
    var React = runtime.React;
    var previous = state.mounts[label];
    if (previous) { previous.root.unmount(); delete state.mounts[label]; }
    var host = document.createElement("div");
    container.innerHTML = "";
    container.appendChild(host);
    var failed = null;
    // \u9519\u8BEF\u8FB9\u754C\uFF1A\u5FC5\u987B\u662F**\u7EC4\u4EF6\u7C7B\u578B**\uFF08\u51FD\u6570\uFF09\uFF0C\u4E0D\u80FD\u628A\u5DF2\u521B\u5EFA\u7684\u5143\u7D20\u5F53\u7C7B\u578B\u4F20\u2014\u2014
    // \u90A3\u6837\u4F1A\u76F4\u63A5\u629B React error #31\uFF08objects are not valid as a React child\uFF09\u3002
    // \u7528\u7C7B\u7EC4\u4EF6\u5199\u8FB9\u754C\uFF0Cchildren \u8D70 props\uFF08element \u53EA\u4F5C\u4E3A children \u53C2\u4E0E\u6E32\u67D3\uFF0C\u6C38\u8FDC\u4E0D\u5F53\u7C7B\u578B\uFF09\u3002
    var Class = React.Component;
    function Boundary(p) { Class.call(this, p); this.state = { err: null }; }
    Boundary.prototype = Object.create(Class.prototype);
    Boundary.prototype.constructor = Boundary;
    Boundary.getDerivedStateFromError = function (error) { failed = error; return { err: error }; };
    Boundary.prototype.render = function () {
      if (this.state.err) return React.createElement("div", { className: "wds-error" }, "\u6E32\u67D3\u51FA\u9519\uFF1A" + String(this.state.err && this.state.err.message || this.state.err));
      return this.props.children;
    };
    var element = null;
    try {
      element = React.createElement(Component, props || {});
    } catch (error) {
      failed = error;
    }
    try {
      var root = runtime.createRoot(host);
      var renderElement = failed
        ? React.createElement("div", { className: "wds-error" }, "\u6E32\u67D3\u51FA\u9519\uFF1A" + String(failed && failed.message || failed))
        : React.createElement(Boundary, null, element);
      if (runtime.ReactDOM && typeof runtime.ReactDOM.flushSync === "function") {
        runtime.ReactDOM.flushSync(function () { root.render(renderElement); });
      } else root.render(renderElement);
      state.mounts[label] = { root: root, host: host };
    } catch (error) {
      failed = error;
      container.innerHTML = "";
      var box = document.createElement("div");
      box.className = "wds-error";
      box.textContent = "\u6E32\u67D3\u51FA\u9519\uFF1A" + String(error && error.message || error);
      container.appendChild(box);
    }
    return { failed: failed };
  }

  function collectDomSummary(container) {
    var text = (container.textContent || "").replace(/\\s+/g, " ").trim();
    var el = container.querySelector("*");
    var box = el ? el.getBoundingClientRect() : { width: 0, height: 0 };
    var tags = {};
    var all = container.querySelectorAll("*");
    for (var i = 0; i < all.length; i += 1) {
      var key = all[i].tagName.toLowerCase();
      tags[key] = (tags[key] || 0) + 1;
    }
    var sources = container.querySelectorAll("[data-wsrc]");
    var wsrcSeen = [];
    for (var j = 0; j < sources.length && wsrcSeen.length < 60; j += 1) wsrcSeen.push(sources[j].getAttribute("data-wsrc"));
    return {
      textLength: text.length,
      textSample: text.slice(0, 240),
      nodeCount: all.length,
      tags: tags,
      width: Math.round(box.width || 0),
      height: Math.round(box.height || 0),
      scrollHeight: Math.round(container.scrollHeight || 0),
      empty: text.length === 0 && !Array.from(container.querySelectorAll("svg,img,canvas,video,input,select,textarea")).some(function (media) {
        var bounds = media.getBoundingClientRect();
        return bounds.width > 0 && bounds.height > 0 && window.getComputedStyle(media).visibility === "visible";
      }),
      wsrcCount: sources.length,
      wsrc: wsrcSeen,
      buttons: container.querySelectorAll("button").length,
      inputs: container.querySelectorAll("input,textarea,select").length,
      tables: container.querySelectorAll("table").length
    };
  }

  // Bounded, read-only diagnostics. Deliberate scrolling, truncation and hidden
  // states should not cause a failed review. DOM observations are advisory.
  function auditDesign(container) {
    var issues = [], styles = {};
    var root = container.getBoundingClientRect();
    var nodes = container.querySelectorAll("h1, h2, button, [role=button], input, textarea, select, a[href], [data-wsrc]");
    function flag(kind, el, detail) {
      if (issues.length >= 8) return;
      var source = el.closest("[data-wsrc]");
      issues.push({ kind: kind, anchor: source ? source.getAttribute("data-wsrc") : "", detail: detail });
    }
    if (container.scrollWidth > root.width + 2) flag("overflow", container, "\u753B\u677F\u6A2A\u5411\u8D85\u51FA " + Math.ceil(container.scrollWidth - root.width) + "px\uFF0C\u8BF7\u68C0\u67E5\u56FA\u5B9A\u5BBD\u5EA6\u548C\u6362\u884C");
    for (var i = 0; i < Math.min(nodes.length, 350); i++) {
      var el = nodes[i];
      var box = el.getBoundingClientRect();
      if (box.width < 4 || box.height < 4 || el.closest('[aria-hidden="true"],[hidden],[inert]')) continue;
      var css = window.getComputedStyle(el);
      if (css.visibility !== "visible" || css.opacity === "0") continue;
      var label = String(el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 32);
      if (!el.childElementCount && el.textContent.trim() && !el.matches("textarea,select") &&
          css.textOverflow !== "ellipsis" && (!css.webkitLineClamp || css.webkitLineClamp === "none") &&
          ((/^(hidden|clip)$/.test(css.overflowX) && el.scrollWidth > el.clientWidth + 2) ||
          (/^(hidden|clip)$/.test(css.overflowY) && el.scrollHeight > el.clientHeight + 2))) {
        flag("clipped", el, "\u300C" + label + "\u300D\u6587\u5B57\u53EF\u80FD\u88AB\u88C1\u5207\uFF0C\u8BF7\u68C0\u67E5\u5BB9\u5668\u5C3A\u5BF8");
      }
      var role = el.matches("h1") ? "heading" : el.matches("button,[role=button]") ? "button" : el.matches("input,select,textarea") ? "field" : "";
      if (role && !styles[role]) styles[role] = { fontSize: css.fontSize, borderRadius: css.borderTopLeftRadius, fontFamily: css.fontFamily.slice(0, 80) };
      if (!el.matches("button,[role=button],a[href],input,select,textarea") || css.pointerEvents === "none") continue;
      // Only report real hit-test occlusion by a sibling control. Exclude
      // intentional overlays, nested controls, and offscreen hit tests.
      var cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2;
      if (cx < 0 || cy < 0 || cx >= innerWidth || cy >= innerHeight) continue;
      var hit = document.elementFromPoint(cx, cy);
      var other = hit && hit.closest("button,[role=button],a[href],input,select,textarea");
      if (other && other !== el && !el.contains(other) && !other.contains(el) && other.parentElement === el.parentElement &&
          !el.closest('dialog,[role=dialog],[role=menu]')) {
        flag("overlap", el, "\u300C" + label + "\u300D\u4E2D\u5FC3\u88AB\u540C\u5C42\u63A7\u4EF6\u906E\u6321\uFF0C\u8BF7\u6838\u5BF9\u70B9\u51FB\u533A\u57DF");
      }
    }
    return { issues: issues, styles: styles, scanned: Math.min(nodes.length, 350), truncated: nodes.length > 350 };
  }

  // Check custom properties on the target element so scoped themes and
  // inherited definitions count. Pack utilities are not authored declarations.
  function requiredVariables(css) {
    var names = new Set();
    var tokens = /"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|var\\(\\s*(--[\\w-]{1,120})\\s*([,)])/g;
    var match;
    while ((match = tokens.exec(css))) {
      var name = match[1];
      if (!name) continue;
      if (match[2] === ")") {
        if (!name.startsWith("--tw-")) names.add(name);
        continue;
      }
      // An optional token has a fallback. Skip the whole argument, including
      // nested functions, instead of reporting names from an inactive branch.
      var fallback = /"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|[()]/g;
      fallback.lastIndex = tokens.lastIndex;
      var depth = 1;
      var part;
      while (depth > 0 && (part = fallback.exec(css))) {
        if (part[0] === "(") depth++;
        if (part[0] === ")") depth--;
      }
      tokens.lastIndex = depth === 0 ? fallback.lastIndex : css.length;
    }
    return names;
  }

  function missingCssVariables(container) {
    var missing = new Set();
    var limit = 8;
    var budget = 400;
    function inspect(element, names) {
      if (!names.size || budget-- <= 0 || missing.size >= limit) return;
      var computed = window.getComputedStyle(element);
      for (var name of names) {
        if (!computed.getPropertyValue(name).trim()) missing.add(name);
        if (missing.size >= limit) break;
      }
    }
    var inline = container.querySelectorAll("[style]");
    for (var i = 0; i < Math.min(inline.length, 400) && budget > 0 && missing.size < limit; i++) {
      inspect(inline[i], requiredVariables(inline[i].style.cssText));
    }
    function visit(rules) {
      for (var rule of rules) {
        if (budget <= 0 || missing.size >= limit) return;
        if (rule.selectorText && rule.style) {
          var names = requiredVariables(rule.style.cssText);
          if (names.size) {
            var targets = [];
            try { targets = container.querySelectorAll(rule.selectorText); } catch (error) { /* CSS nesting and pseudo-elements */ }
            for (var i = 0; i < Math.min(targets.length, 12) && budget > 0 && missing.size < limit; i++) inspect(targets[i], names);
          }
        }
        if (rule.cssRules?.length) {
          if (rule.media && !window.matchMedia(rule.conditionText).matches) continue;
          if (rule.conditionText && !rule.media && (rule.type !== 12 || !CSS.supports(rule.conditionText))) continue;
          visit(rule.cssRules);
        }
      }
    }
    var sheets = document.querySelectorAll("style");
    for (var sheet of sheets) {
      if (sheet.id === "whales-design-styles" || !sheet.sheet) continue;
      visit(sheet.sheet.cssRules);
    }
    return Array.from(missing);
  }

  var sizeObserver = null;
  function observeSize(container, runId) {
    if (sizeObserver) sizeObserver.disconnect();
    if (typeof ResizeObserver === "undefined") return;
    var lastHeight = 0;
    sizeObserver = new ResizeObserver(function () {
      var host = container.firstElementChild;
      if (!host) return;
      var height = Math.ceil(Math.max(host.scrollHeight, host.getBoundingClientRect().height));
      if (height > 0 && height !== lastHeight) {
        lastHeight = height;
        report({ type: "resize", runId: runId, height: height });
      }
    });
    sizeObserver.observe(container.firstElementChild || container);
  }

  function doRender(msg) {
    var started = performance.now();
    try {
      if (!window.__whalesRuntime) throw new Error("\u8FD0\u884C\u65F6\u8FD8\u6CA1\u5C31\u7EEA\uFF08\u7F3A init\uFF09");
      if (msg.packChanged && msg.packCode) installPack(msg.packCode);
      if (Array.isArray(msg.dependencies)) msg.dependencies.forEach(function (dep) { ensureComponent(dep); });
      var Component = ensureComponent({ name: msg.name, code: msg.code });
      var styles = document.getElementById("whales-design-module-styles");
      if (!styles) {
        styles = document.createElement("style");
        styles.id = "whales-design-module-styles";
        document.head.appendChild(styles);
      }
      var entries = (msg.dependencies || []).map(function (dep) { return state.components[dep.name]; });
      entries.push(state.components[msg.name]);
      var projectStyles = entries.map(function (entry) { return entry.projectCss; }).filter(Boolean);
      var ownStyles = entries.map(function (entry) { return entry.css; }).filter(Boolean);
      styles.textContent = Array.from(new Set(projectStyles)).concat(ownStyles).join("\\n");
      var slot = msg.mountId && msg.mountId !== "main" ? null : rootEl;
      if (msg.mountId && msg.mountId !== "main") {
        var mountHost = document.getElementById(msg.mountId) || (function () {
          var el = document.createElement("div");
          el.id = msg.mountId;
          document.body.appendChild(el);
          return el;
        })();
        slot = mountHost;
      }
      // \u753B\u677F\u7EA6\u5B9A Board({ navigate })\uFF08\u8BBE\u8BA1\u65B9\u6848 \xA76.2\uFF09\uFF1A\u6CE8\u5165 navigate \u540E\uFF0C\u6C99\u7BB1\u91CC\u70B9\u300C\u4E0B\u4E00\u6B65\u300D\u5C31\u53D1 navigate \u6D88\u606F\u8BA9\u7236\u9875\u9762\u5207\u9884\u89C8\u3002
      var props = msg.props || {};
      if (msg.isBoard) {
        props = Object.assign({}, props, {
          navigate: function (target) {
            report({ type: "navigate", runId: msg.runId, to: String(target || "").slice(0, 40) });
          }
        });
      }
      var result = renderInto(slot, Component, props, msg.mountId || "main");
      observeSize(slot, msg.runId);
      // React \u5DF2 flushSync \u63D0\u4EA4\u3002\u79BB\u5C4F iframe \u7684 rAF \u53EF\u80FD\u88AB\u6682\u505C\uFF0C\u8BA1\u65F6\u5668\u515C\u5E95\uFF0C\u4E14\u53EA\u56DE\u62A5\u4E00\u6B21\u3002
      var reported = false;
      var reportTimer = setTimeout(finishRender, 100);
      var reportNonce = nonce;
      var frameId = 0;
      function finishRender() {
          if (reported || nonce !== reportNonce) return;
          reported = true;
          clearTimeout(reportTimer);
          cancelAnimationFrame(frameId);
          var summary = collectDomSummary(slot);
          try { if (msg.isBoard) summary.audit = auditDesign(slot); } catch (error) {}
          // Diagnostics must never prevent the render acknowledgement.
          var missing = [];
          try { missing = missingCssVariables(slot); } catch (error) {}
          report(Object.assign({
            type: "rendered",
            runId: msg.runId,
            mountId: msg.mountId || "main",
            ok: !result.failed && !summary.empty,
            ms: Math.round(performance.now() - started),
            error: result.failed ? String(result.failed && result.failed.message || result.failed) : "",
            consoleErrors: state.consoleErrors.slice(-8),
            missingCssVariables: missing
          }, summary));
      }
      frameId = requestAnimationFrame(function () { frameId = requestAnimationFrame(finishRender); });
    } catch (error) {
      report({
        type: "rendered",
        runId: msg.runId,
        mountId: msg.mountId || "main",
        ok: false,
        ms: Math.round(performance.now() - started),
        error: String(error && error.message || error),
        stack: String(error && error.stack || "").slice(0, 600),
        consoleErrors: state.consoleErrors.slice(-8)
      });
    }
  }

  // \u2500\u2500 \u70B9\u9009\uFF08\u8BC4\u8BBA\u9489 / P3 \u76F4\u63A5\u6539\uFF09\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
  //
  // \u4E24\u7EA7\u5B9A\u4F4D\uFF08P0 \u5BA1\u8BA1\u7ED3\u8BBA\uFF09\uFF1Adata-wsrc \u53EA\u6CE8\u5165\u5230**\u539F\u751F DOM \u5143\u7D20**\u4E0A\uFF1B\u5927\u5199\u7EC4\u4EF6\u7684 DOM
  // \u7531\u7EC4\u4EF6\u81EA\u5DF1\u4EA7\u51FA\uFF08CDS \u91CC 274/282 \u4E2A\u7EC4\u4EF6\u4E0D ...props \u900F\u4F20\uFF09\uFF0C\u6240\u4EE5\u70B9\u5230\u4E00\u4E2A\u6CA1\u6709 data-wsrc \u7684
  // \u8282\u70B9\u65F6\uFF0C\u8981**\u5411\u4E0A\u627E\u6700\u8FD1\u7684\u5E26 data-wsrc \u7684\u7956\u5148**\uFF0C\u518D\u7528\u300C\u7956\u5148\u5185\u7684 DOM \u8DEF\u5F84 + \u7956\u5148\u7684 tag \u5E8F\u5217\u300D
  // \u8BA9\u7236\u9875\u9762\u7528\u9759\u6001\u8868\u53CD\u63A8\u3002\u7236\u9875\u9762\u62FF\u4E0D\u5230 DOM\uFF0C\u6240\u4EE5\u8FD9\u91CC\u628A\u8DEF\u5F84\u672C\u8EAB\u7B97\u597D\u4F20\u51FA\u53BB\u3002
  function domPathOf(el, root) {
    var path = [];
    var node = el;
    while (node && node !== root) {
      var parent = node.parentElement;
      if (!parent) break;
      var index = 0;
      for (var i = 0; i < parent.children.length; i += 1) {
        if (parent.children[i] === node) { index = i; break; }
        index = i + 1;
      }
      path.unshift({ tag: node.tagName.toLowerCase(), index: index });
      node = parent;
    }
    return path;
  }

  function pickOf(target) {
    var el = target;
    var anchor = null;
    while (el && el !== document.body) {
      if (el.getAttribute && el.getAttribute("data-wsrc")) { anchor = el; break; }
      el = el.parentElement;
    }
    if (!anchor) {
      // \u5B8C\u5168\u6CA1\u6709 data-wsrc\uFF08\u6574\u4E2A\u6811\u90FD\u662F\u7EC4\u4EF6\u4EA7\u51FA\u7684\uFF09\uFF1A\u53EA\u80FD\u7ED9\u300C\u70B9\u51FB\u4F4D\u7F6E\u5728\u9875\u9762\u91CC\u7684\u5C42\u7EA7\u8DEF\u5F84\u300D\uFF0C
      // \u7236\u9875\u9762\u65E0\u6CD5\u636E\u6B64\u5B9A\u4F4D\u6E90\u7801\uFF0C\u5982\u5B9E\u56DE\u62A5\u300C\u8FD9\u9897\u5B50\u6811\u6CA1\u6709\u6E90\u7801\u951A\u70B9\u300D\u3002
      return {
        wsrc: "",
        anchored: false,
        tag: target && target.tagName ? target.tagName.toLowerCase() : "",
        text: target ? String(target.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 120) : "",
        hint: "\u8FD9\u4E2A\u4F4D\u7F6E\u6240\u5728\u7684\u7EC4\u4EF6\u6CA1\u6709\u7ED9 DOM \u6253\u6E90\u7801\u951A\u70B9\uFF08\u7EC4\u4EF6\u5185\u90E8\u7ED3\u6784\uFF09\uFF0C\u53EA\u80FD\u6309\u300C\u6574\u5757\u300D\u63D0\u8BC4\u8BBA"
      };
    }
    var same = document.querySelectorAll('[data-wsrc="' + anchor.getAttribute("data-wsrc") + '"]');
    var nth = 0;
    for (var i = 0; i < same.length; i += 1) { if (same[i] === anchor) { nth = i; break; } }
    var box = anchor.getBoundingClientRect();
    // \u4ECE\u951A\u70B9\u5F80\u4E0B\u5230\u70B9\u51FB\u5904\u7684\u8DEF\u5F84\uFF1A\u7236\u9875\u9762\u7528\u5B83 + \u9759\u6001\u8868\u5224\u65AD\u70B9\u7684\u662F\u951A\u70B9\u672C\u8EAB\u8FD8\u662F\u5B83\u5185\u90E8\u67D0\u5C42
    var inner = target && target !== anchor ? domPathOf(target, anchor) : [];
    return {
      wsrc: anchor.getAttribute("data-wsrc"),
      anchored: true,
      tag: anchor.tagName.toLowerCase(),
      // \u70B9\u7684\u662F\u951A\u70B9\u5185\u90E8\u66F4\u6DF1\u7684\u4E00\u5C42\u65F6\uFF0C\u628A\u5185\u5C42\u8DEF\u5F84\u4E5F\u5E26\u4E0A\uFF08tag \u5E8F\u5217\u53EF\u7528\u4E8E\u300C\u7EC4\u4EF6\u7EA7\u300D\u5B9A\u4F4D\uFF09
      innerPath: inner,
      clickedTag: target && target.tagName ? target.tagName.toLowerCase() : "",
      nth: nth,
      count: same.length,
      text: (anchor.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 120),
      rect: { x: Math.round(box.left), y: Math.round(box.top), width: Math.round(box.width), height: Math.round(box.height) }
    };
  }

  function setPickMode(on) {
    state.pickMode = Boolean(on);
    document.body.classList.toggle("wds-pick", state.pickMode);
    if (!state.pickMode && state.pickTarget) {
      state.pickTarget.classList.remove("wds-pick-hover");
      state.pickTarget = null;
    }
  }

  document.addEventListener("mousemove", function (event) {
    if (!state.pickMode) return;
    var found = null;
    var node = event.target;
    while (node && node !== document.body) {
      if (node.getAttribute && node.getAttribute("data-wsrc")) { found = node; break; }
      node = node.parentElement;
    }
    if (found !== state.pickTarget) {
      if (state.pickTarget) state.pickTarget.classList.remove("wds-pick-hover");
      state.pickTarget = found;
      if (found) found.classList.add("wds-pick-hover");
    }
  }, true);

  document.addEventListener("click", function (event) {
    if (!state.pickMode) return;
    var hit = pickOf(event.target);
    if (!hit) return;
    event.preventDefault();
    event.stopPropagation();
    report({ type: "pick", runId: state.currentRunId, pick: hit });
  }, true);

  async function captureDesign(data) {
    var requestNonce = nonce;
    var hover = state.pickTarget;
    if (hover) hover.classList.remove("wds-pick-hover");
    try {
      if (!globalThis.__whalesCapture) new Function(data.code)();
      await document.fonts.ready;
      var width = document.documentElement.clientWidth;
      var height = Math.ceil(Math.max(rootEl.getBoundingClientRect().height, rootEl.scrollHeight, document.body.scrollHeight));
      if (width < 1 || height < 1 || width * height > 32000000 || height > 20000) throw new Error("\u753B\u677F\u5C3A\u5BF8\u8D85\u51FA\u56FE\u7247\u5BFC\u51FA\u8303\u56F4");
      var scale = Math.min(data.review ? 1 : 2, 16384 / width, 16384 / height, Math.sqrt(32000000 / (width * height)));
      var url = await globalThis.__whalesCapture(document.body, { width: width, height: height, scale: scale, backgroundColor: "#fff", timeout: 3500, features: { restoreScrollPosition: true } });
      if (nonce === requestNonce) report({ type: "captured", requestId: data.requestId, url: url, width: width, height: height });
    } catch (error) {
      if (nonce === requestNonce) report({ type: "captured", requestId: data.requestId, error: String(error && error.message || error) });
    } finally {
      if (state.pickMode && hover && hover === state.pickTarget) hover.classList.add("wds-pick-hover");
    }
  }

  // \u2500\u2500 \u6D88\u606F\u5206\u53D1 \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
  window.addEventListener("message", function (event) {
    var data = event.data || {};
    if (data.type === "init") nonce = String(data.nonce || "");
    if (data.type === "render" || data.type === "renderBatch") nonce = String(data.nonce || "");
    if (data.type === "pick-mode" || data.type === "measure") nonce = String(data.nonce || "");
    try {
      if (data.type === "init") {
        var t0 = performance.now();
        if (typeof data.fontFamily === "string" && data.fontFamily) document.documentElement.style.setProperty("--whales-host-font",data.fontFamily);
        if (data.runtime) new Function(data.runtime + "\\n//# sourceURL=whales-design/runtime.js")();
        var runtimeMs = Math.round(performance.now() - t0);
        if (data.styles) {
          var style = document.createElement("style");
          style.id = "whales-design-styles";
          style.textContent = String(data.styles);
          document.head.appendChild(style);
        }
        if (data.extraCss) {
          var extra = document.createElement("style");
          extra.id = "whales-design-extra";
          extra.textContent = String(data.extraCss);
          document.head.appendChild(extra);
        }
        var packInfo = data.packCode ? installPack(data.packCode) : { rawCount: 0 };
        report({
          type: "ready",
          info: {
            runtimeMs: runtimeMs,
            packMs: 0,
            rawCount: packInfo.rawCount,
            hasRuntime: Boolean(window.__whalesRuntime),
            jsxRuntimeOk: Boolean(window.__whalesRequire && typeof window.__whalesRequire("react/jsx-runtime").jsx === "function"),
            stylesApplied: Boolean(document.getElementById("whales-design-styles")),
            security: securityProbe()
          }
        });
        return;
      }
      if (data.type === "render") { state.currentRunId = data.runId; doRender(data); return; }
      if (data.type === "capture" && event.source === parentWin && data.nonce === nonce) { captureDesign(data); return; }
      if (data.type === "pick-mode") { setPickMode(data.enabled); report({ type: "pick-mode-ack", enabled: Boolean(data.enabled) }); return; }
      if (data.type === "measure") {
        var mount = state.mounts[data.mountId || "main"];
        var container = mount ? mount.host : rootEl;
        report({ type: "measured", runId: data.runId, mountId: data.mountId || "main", summary: collectDomSummary(container) });
        return;
      }
      if (data.type === "mounted") { return; }
    } catch (error) {
      report({ type: "error", phase: data.type, message: String(error && error.message || error), stack: String(error && error.stack || "").slice(0, 400) });
    }
  });

  function securityProbe() {
    var probe = {};
    try { probe.parentIsSelf = window.parent === window; } catch (error) { probe.parentIsSelf = "blocked"; }
    try { probe.parentTokenReadable = typeof parentWin.__whalesToken !== "undefined"; } catch (error) { probe.parentTokenReadable = "blocked"; }
    try { probe.parentDocReadable = Boolean(parentWin.document); } catch (error) { probe.parentDocReadable = "blocked"; }
    try { probe.parentStorageReadable = Boolean(parentWin.localStorage); } catch (error) { probe.parentStorageReadable = "blocked"; }
    return probe;
  }

  parentWin.postMessage({ type: "booted", bootId: document.querySelector('meta[name="whales-boot-id"]').content }, "*");
})();
<\/script>
</body></html>`;return e!==""?e:'<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div></body></html>'};function er(e){typeof e=="function"&&(yt=e)}function vt({name:e,code:t,dependencies:r,props:o,title:a}){let s=$(null),[d,l]=q({status:"loading",error:"",height:160});return fe(()=>{let y=s.current;if(!y)return;let h=!0,b="island-"+Math.random().toString(16).slice(2)+"-"+Date.now(),c=w=>{if(w.origin!=="null")return;let m=w.data||{};if(m.type==="ready"){if(m.nonce!==b)return;y.contentWindow.postMessage({type:"render",nonce:b,runId:"island",name:e,code:t||"",props:o||{},dependencies:r||[]},"*");return}if(m.nonce===b){if(m.type==="rendered"){if(!h)return;l({status:m.ok?"ok":"error",error:m.error||"",height:Math.max(80,Math.min(1200,(m.height||0)+8))});return}m.type==="error"&&h&&l({status:"error",error:String(m.message||"")})}};window.addEventListener("message",c);let p=!1;return(async()=>{try{let w=await fetch("/agent-whales/api/design/runtime.js"),m=w.ok?await w.text():"";if(p||!h)return;y.contentWindow.postMessage({type:"init",nonce:b,runtime:m,packCode:"",styles:""},"*")}catch(w){h&&l({status:"error",error:String(w&&w.message||w)})}})(),()=>{p=!0,h=!1,window.removeEventListener("message",c)}},[e,t,o]),(0,i.jsxs)("div",{style:{position:"relative",width:"100%",minHeight:120},children:[(0,i.jsx)("iframe",{ref:s,title:a||e,sandbox:"allow-scripts",srcDoc:yt({title:a||e}),style:{width:"100%",height:d.height,border:"0",display:"block"}}),d.status==="error"?(0,i.jsx)("div",{style:{position:"absolute",inset:"auto 0 0 0",background:"#fef2f2",color:"#991b1b",border:"1px solid #dc2626",borderRadius:6,padding:"4px 6px",fontSize:11}},"\u9879\u76EE\u7EC4\u4EF6\u6E32\u67D3\u51FA\u9519\uFF1A"+String(d.error).slice(0,200)):null]})}function He(e,t,r={}){let o={};for(let a of de){let s=Re[a],d={};for(let y of Object.keys(s.fields)){let h=s.fields[y],b=r[y]||y;d[y]=h.type==="select"||h.type==="radio"?{type:h.type,label:b,options:h.options.map(c=>({label:c,value:c}))}:{type:h.type,label:b}}let l=e&&e.components&&typeof e.components[a]=="function"?e.components[a]:wt(a);o[a]={label:s.label+" \xB7 "+a,fields:d,defaultProps:s.defaults,render:y=>(0,i.jsx)(l,y)}}if(t&&typeof t=="object"){let a=0;for(let s of Object.keys(t)){let d=t[s]||{},l=d.propsSchema&&typeof d.propsSchema=="object"?d.propsSchema:{},y={};for(let c of Object.keys(l)){let p=l[c]||{};if(p.type==="select"||p.type==="radio"){let w=Array.isArray(p.options)?p.options:[];y[c]={type:p.type,label:p.label||c,options:w.map(m=>({label:m,value:m}))}}else y[c]={type:p.type==="slot"?"slot":p.type||"text",label:p.label||c}}let h=Array.isArray(d.examples)&&d.examples.length>0&&d.examples[0]&&typeof d.examples[0]=="object"?d.examples[0]:{},b=a<De;b&&(a+=1),o["project:"+s]={label:"\u9879\u76EE \xB7 "+(d.title||s),fields:y,defaultProps:h,render:b?c=>(0,i.jsx)(vt,{name:s,title:d.title,code:d.compiled,dependencies:d.dependencies,props:c}):$t(s,"\u8D85\u51FA\u5355\u5E27 "+De+" \u4E2A\u6C99\u7BB1\u5C9B\u7684\u4E0A\u9650")}}}return{components:o,root:{render:({children:a})=>(0,i.jsx)("div",{className:e&&e.rootClass||"",style:e&&e.rootClass?void 0:{padding:20,display:"flex",flexDirection:"column",gap:16},children:a})}}}function Le(e,t,r){if(!e||!r||e.getElementById(t))return;let o=e.createElement("style");o.id=t,o.textContent=r,(e.head||e.documentElement).appendChild(o)}var re="root:default-zone",kt=D.createContext({}),ft=new WeakMap;function tr(e,t){let r=ft.get(e);return r||(r=new Map,ft.set(e,r)),r.has(t)||r.set(t,()=>D.useContext(kt)[t]),r.get(t)}function Nt(e,t,r){return e?{onDragOver:e.dragOver,onDrop:o=>e.drop(o,t,r)}:{}}function Se(e,t,r,o){let a=Array.isArray(t)?t:[],{layout:s,width:d,interaction:l,inset:y}=o||{},h=s===O?te(a,d,y):null;return a.map((b,c)=>{var z;if(!b||typeof b.type!="string")return null;let p=e.components[b.type],w=(z=b.props)==null?void 0:z.id,m=w||r+"-"+c,k=h==null?void 0:h[c];k&&(l!=null&&l.draft)&&l.draft.id===w&&(k=l.draft.rect);let v={...p==null?void 0:p.defaultProps,...b.props},U={};for(let[f,V]of Object.entries((p==null?void 0:p.fields)||{})){if(V.type!=="slot")continue;let E=Array.isArray(v[f])?v[f]:[];if(v[f]=tr(p,f),!o){U[f]=(0,i.jsx)(D.Fragment,{children:Se(e,E,m+"-"+f)});continue}let I=v.dshLayout===O?O:ce,T=Me(b.type,(k==null?void 0:k.w)||d),K=I===O?te(E,T).reduce((g,P)=>Math.max(g,P.y+P.h),44):void 0;U[f]=(0,i.jsx)("div",{className:"dsh-proto-slot","data-dsh-slot":w+":"+f,style:{height:K},...Nt(l,w+":"+f,I),children:Se(e,E,m+"-"+f,{layout:I,width:T,interaction:l})})}delete v.dshFrame,delete v.dshLayout;let _=(0,i.jsx)(kt.Provider,{value:U,children:p?p.render(v):(0,i.jsx)(wt(b.type),{})});if(!o)return(0,i.jsx)(D.Fragment,{children:_},m);let L=!!(w&&(l==null?void 0:l.selectedId)===w),N=f=>l==null?void 0:l.pointerDown(f,w,k,f.target.dataset.corner);return(0,i.jsxs)("div",{className:"dsh-proto-layer","data-dsh-layer":w,"data-selected":L||void 0,style:k?{position:"absolute",left:k.x,top:k.y,width:k.w,height:k.h}:void 0,onPointerDown:l?N:void 0,onPointerMove:l==null?void 0:l.pointerMove,onPointerUp:l?f=>l.pointerEnd(f,!0):void 0,onPointerCancel:l?f=>l.pointerEnd(f,!1):void 0,onLostPointerCapture:l?f=>l.pointerEnd(f,!1):void 0,children:[(0,i.jsx)("div",{className:"dsh-proto-layer-content","data-sized":!!k,"data-type":b.type,children:_}),L&&k?["nw","ne","sw","se"].map(f=>(0,i.jsx)("span",{"aria-hidden":!0,"data-corner":f},f)):null]},m)})}function Ct({config:e,data:t,pageWidth:r=Y.desktop,interaction:o}){var d,l,y;let a=((d=e.root)==null?void 0:d.render)||(({children:h})=>(0,i.jsx)("div",{children:h}));if(((y=(l=t==null?void 0:t.root)==null?void 0:l.props)==null?void 0:y.dshLayout)!==O)return a({children:Se(e,t==null?void 0:t.content,"c")});let s=ie(t,r);return a({children:(0,i.jsx)("div",{className:"dsh-proto-artboard","data-editing":!!o,style:{width:s.width,height:s.height},...Nt(o,re,O),onPointerDown:h=>{h.currentTarget===h.target&&(o==null||o.clear())},children:Se(e,t.content,"c",{layout:O,width:r,inset:24,interaction:o})})})}var rr=`
body:has(.dsh-proto-artboard)>div{padding:0!important;min-height:0!important;gap:0!important}
.dsh-proto-artboard,.dsh-proto-slot,.dsh-proto-layer{position:relative;box-sizing:border-box;min-width:0}
.dsh-proto-slot{display:flex;flex-direction:column;gap:12px}
.dsh-proto-layer-content[data-sized=true]{height:100%;overflow:clip}
.dsh-proto-layer-content[data-sized=true]>:is(button, [role=alert]){width:100%;height:100%;box-sizing:border-box}
.dsh-proto-layer-content[data-sized=true]:is([data-type=Input],[data-type=Textarea])>div{height:100%;grid-template-rows:auto minmax(0,1fr)}
.dsh-proto-layer-content[data-sized=true]:is([data-type=Input],[data-type=Textarea]) :is(input,textarea){height:100%;min-height:0;resize:none}
.dsh-proto-layer-content[data-sized=true][data-type=Image]>div{height:100%!important}
.dsh-proto-artboard[data-editing=true]{user-select:none;touch-action:none;--artboard-selection:#435af2}
.dsh-proto-artboard[data-editing=true] .dsh-proto-layer{cursor:move}
.dsh-proto-artboard[data-editing=true] :is(button,input,textarea,select,a,iframe){pointer-events:none}
.dsh-proto-layer[data-selected=true]{outline:2px solid var(--artboard-selection);outline-offset:-1px}
.dsh-proto-layer>[data-corner]{position:absolute;z-index:2;width:10px;height:10px;background:#fff;border:1.5px solid var(--artboard-selection)}
[data-corner=nw]{left:0;top:0;transform:translate(-50%,-50%);cursor:nwse-resize}
[data-corner=ne]{right:0;top:0;transform:translate(50%,-50%);cursor:nesw-resize}
[data-corner=sw]{left:0;bottom:0;transform:translate(-50%,50%);cursor:nesw-resize}
[data-corner=se]{right:0;bottom:0;transform:translate(50%,50%);cursor:nwse-resize}
`;function ze({pack:e,data:t,width:r,scale:o,maxHeight:a,projectComponents:s,interaction:d}){var _,L;let l=$(null),[y,h]=q(null),[b,c]=q(240),p=Ie(()=>He(e,s),[e,s]),w=Y[r]||Y.desktop,m=((L=(_=t==null?void 0:t.root)==null?void 0:_.props)==null?void 0:L.dshLayout)===O?ie(t,w):null,k=(m==null?void 0:m.width)||w,v=(m==null?void 0:m.height)||b;fe(()=>{let N=l.current;if(!N)return;let z=N.contentDocument;if(!z)return;z.open(),z.write('<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0"></body></html>'),z.close(),Le(z,"whales-pack-css",e&&e.css),Le(z,"whales-prototype-artboard",rr),h(z.body);let f=typeof ResizeObserver=="function"?new ResizeObserver(()=>c(Math.max(120,z.body.scrollHeight))):null;return f&&f.observe(z.body),()=>{f&&f.disconnect()}},[e&&e.id]);let U=Math.min(a||640,Math.ceil(v*o));return(0,i.jsxs)("div",{className:"nodrag nowheel",style:{position:"relative",width:Math.ceil(k*o),height:U,overflow:"hidden",background:"#fff"},children:[(0,i.jsx)("iframe",{ref:l,title:"prototype",style:{border:0,width:k,height:v,transform:"scale("+o+")",transformOrigin:"0 0",pointerEvents:d?"auto":"none",display:"block"}}),y?Fe.createPortal((0,i.jsx)(Ct,{config:p,data:t,pageWidth:w,interaction:d}),y):null]})}var X={card:{background:"var(--daw-glass-card, var(--daw-surface, #fff))",border:"1px solid var(--daw-border, #dce2ee)",borderRadius:12,boxShadow:"0 6px 18px rgba(0,0,0,.06)",overflow:"hidden"},head:{display:"flex",alignItems:"center",gap:8,padding:"8px 10px",borderBottom:"1px solid var(--daw-border, #dce2ee)",fontSize:12,cursor:"grab",whiteSpace:"nowrap"},tag:{fontSize:10,padding:"2px 6px",borderRadius:999,background:"var(--daw-accent-bg, #f9effa)",color:"var(--daw-accent, #c05bd0)",fontWeight:600},btn:{fontSize:11,padding:"3px 8px",borderRadius:6,border:"1px solid var(--daw-border, #dce2ee)",background:"var(--daw-surface, #fff)",cursor:"pointer"},muted:{color:"var(--daw-text-muted, #8a93a6)"}};function or(e){var h,b,c;let t=e&&e.data||{},r=t.labels||{},{pack:o,error:a}=Ue(t.packMeta),s=$(null),[d,l]=q(420);fe(()=>{let p=s.current;if(!p)return;function w(){p.clientWidth>0&&l(p.clientWidth)}if(w(),typeof ResizeObserver=="undefined")return;let m=new ResizeObserver(w);return m.observe(p),()=>m.disconnect()},[e==null?void 0:e.fit,o]);let y=e!=null&&e.fit?Math.min(1,d/(((c=(b=(h=t.puck)==null?void 0:h.root)==null?void 0:b.props)==null?void 0:c.dshLayout)===O?ie(t.puck,Y[t.width]||Y.desktop).width:Y[t.width]||Y.desktop)):t.width==="mobile"?.62:.42;return(0,i.jsxs)("div",{className:"daw-proto-node"+(e!=null&&e.readOnly?"":" daw-artifact-frame"),style:e!=null&&e.readOnly?X.card:{...X.card,borderColor:"var(--daw-frame-line)",borderRadius:6,background:"var(--daw-frame-fill)",boxShadow:"none"},children:[(0,i.jsxs)("div",{className:"daw-proto-head",style:e!=null&&e.readOnly?X.head:{...X.head,padding:"3px 8px",borderBottom:0},children:[(0,i.jsx)("span",{children:"\u25A3"}),(0,i.jsx)("b",{style:{overflow:"hidden",textOverflow:"ellipsis",maxWidth:220},children:t.title||"\u539F\u578B"}),t.ai?(0,i.jsx)("span",{style:X.tag,children:"AI"}):null,(0,i.jsx)("span",{style:Object.assign({flex:1},X.muted),children:t.packMeta&&t.packMeta.name||""}),e!=null&&e.readOnly?null:(0,i.jsx)(A.Button,{type:"button",className:"daw-artifact-actions nodrag",style:X.btn,onClick:()=>t.onEdit&&t.onEdit(),children:r.edit||"\u7F16\u8F91"})]}),o?(0,i.jsx)("div",{ref:e!=null&&e.fit?s:void 0,style:e!=null&&e.fit?{display:"grid",justifyItems:"center",minWidth:0,overflow:"hidden"}:void 0,children:(0,i.jsx)(ze,{pack:o,data:t.puck,width:t.width,scale:y,projectComponents:t.projectComponents})}):(0,i.jsx)("div",{style:Object.assign({padding:16,fontSize:12},X.muted),children:a?(r.packFailed||"\u7EC4\u4EF6\u5305\u52A0\u8F7D\u5931\u8D25\uFF1A")+a:r.loading||"\u7EC4\u4EF6\u5305\u52A0\u8F7D\u4E2D\u2026"})]})}function ar(e){let t=e&&e.data||{},r=t.labels||{},{pack:o,error:a}=Ue(t.packMeta),s=o?xt(o):null,d=Array.isArray(t.packs)?t.packs:[];return(0,i.jsxs)("div",{className:"daw-proto-node",style:Object.assign({width:260},X.card),children:[(0,i.jsxs)("div",{className:"daw-proto-head",style:X.head,children:[(0,i.jsx)("span",{children:"\u25EB"}),(0,i.jsx)("b",{children:r.title||"\u7EC4\u4EF6\u5E93"}),(0,i.jsx)("span",{style:Object.assign({flex:1,textAlign:"right"},X.muted),children:t.usedBy?(r.usedBy||"")+t.usedBy:""})]}),(0,i.jsxs)("div",{style:{padding:10,display:"flex",flexDirection:"column",gap:8,fontSize:12},children:[(0,i.jsx)(A.Select,{className:"nodrag",value:t.packMeta&&t.packMeta.id||"shadcn",onChange:l=>t.onSwitch&&t.onSwitch(l.target.value),style:{padding:"4px 6px",borderRadius:6,border:"1px solid var(--daw-border, #dce2ee)"},children:d.map(l=>(0,i.jsx)("option",{value:l.id,children:l.name+(l.builtin?"":" \xB7 "+(r.local||"\u672C\u5730"))},l.id))}),s?(0,i.jsx)("div",{children:(r.coverage||"\u8986\u76D6\u8BCD\u8868")+" "+s.covered+" / "+s.total+(s.missing.length>0?"\uFF08"+(r.missing||"\u7F3A")+"\uFF1A"+s.missing.join("\u3001")+"\uFF09":"")}):null,a?(0,i.jsx)("div",{style:{color:"var(--daw-danger, #d64545)"},children:a}):null,t.packMeta&&t.packMeta.license?(0,i.jsx)("div",{style:X.muted,children:"License: "+t.packMeta.license}):null,(0,i.jsx)("div",{style:Object.assign({wordBreak:"break-all"},X.muted),children:(r.importHint||"\u5BFC\u5165\u81EA\u5DF1\u7684\u7EC4\u4EF6\u5305\uFF1A")+(t.dir||"")})]})]})}var St=D.createContext(null),zt=()=>null,nr={enabled:!0,syncHostStyles:!1,waitForStyles:!1};function Be(e,t){function r(o){return JSON.stringify({root:o==null?void 0:o.root,content:(o==null?void 0:o.content)||[],zones:(o==null?void 0:o.zones)||{}},(a,s)=>s&&typeof s=="object"&&!Array.isArray(s)?Object.fromEntries(Object.keys(s).sort().map(d=>[d,s[d]])):s)}return r(e)===r(t)}var ir={text:"\u6587\u5B57",title:"\u6807\u9898",level:"\u6807\u9898\u7EA7\u522B",tone:"\u6587\u5B57\u989C\u8272",label:"\u6807\u7B7E",placeholder:"\u5360\u4F4D\u63D0\u793A",variant:"\u6837\u5F0F",options:"\u9009\u9879",checked:"\u9ED8\u8BA4\u72B6\u6001",description:"\u8BF4\u660E",hint:"\u4E0A\u4F20\u63D0\u793A",columns:"\u5217\u540D",rows:"\u884C\u6570",tabs:"\u9875\u7B7E",active:"\u9ED8\u8BA4\u9009\u4E2D\u9879",value:"\u6570\u503C",brand:"\u54C1\u724C\u540D",links:"\u5BFC\u822A\u94FE\u63A5",items:"\u5BFC\u822A\u9879",alt:"\u66FF\u4EE3\u6587\u672C",height:"\u9AD8\u5EA6",content:"\u5185\u5BB9",left:"\u5DE6\u680F",right:"\u53F3\u680F",confirmLabel:"\u786E\u8BA4\u6309\u94AE",cancelLabel:"\u53D6\u6D88\u6309\u94AE"},sr=["blocks","outline","fields"].map(e=>({name:e,mobileOnly:!1,render:zt}));function dr({candidate:e,pack:t,projectComponents:r,labels:o,onApply:a,onBack:s}){let d=e.data.width==="mobile"?"mobile":"desktop",l=$(null),[y,h]=q(.45);return fe(()=>{let b=l.current;function c(){var w,m,k;b.clientWidth>0&&h(Math.min(1,b.clientWidth/(((k=(m=(w=e.data.puck)==null?void 0:w.root)==null?void 0:m.props)==null?void 0:k.dshLayout)===O?ie(e.data.puck,Y[d]).width:Y[d])))}if(c(),typeof ResizeObserver!="function")return;let p=new ResizeObserver(c);return p.observe(b),()=>p.disconnect()},[d,e]),(0,i.jsxs)("section",{className:"daw-proto-candidate","aria-label":o.candidate,onKeyDown:b=>{b.key==="Escape"&&(b.stopPropagation(),s())},children:[(0,i.jsxs)("header",{className:"daw-proto-candidate-bar",children:[(0,i.jsx)("strong",{children:o.candidate}),(0,i.jsx)(A.Button,{type:"button",onClick:s,autoFocus:!0,children:o.original}),(0,i.jsx)(A.Button,{type:"button",className:"daw-proto-accent",onClick:a,children:o.apply})]}),(0,i.jsx)("div",{className:"daw-proto-candidate-page",ref:l,children:(0,i.jsx)(ze,{pack:t,projectComponents:r,data:e.data.puck,width:d,scale:y,maxHeight:1/0})})]})}function lr({children:e}){var Ye,Xe,qe,Ve,Ze,Ge,Je,Ke,Qe;let{Puck:t,usePuck:r,pack:o,projectComponents:a,width:s,text:d,chatId:l,renderChat:y,saved:h,dirty:b,chatOpen:c,chatMounted:p,toggleChat:w,closeChat:m}=D.useContext(St),{appState:k,selectedItem:v,config:U,dispatch:_,history:L,getSelectorForId:N,getItemById:z}=r(),[f,V]=q("components"),[E,I]=q(""),[T,K]=q(null),g=$(null),P=$(null),M=D.useId(),H=$(null),B=k.data,se=Y[s]||Y.desktop,C=((Ye=B.root.props)==null?void 0:Ye.dshLayout)===O,Z=v==null?void 0:v.props.id,ge=k.ui.itemSelector;function Oe(u=re){if(u===re)return{items:B.content,width:se,layout:O};let j=u.lastIndexOf(":"),R=u.slice(0,j),G=u.slice(j+1),F=z(R),ne=N(R),J=Oe(ne.zone),Q=J.layout===O?te(J.items,J.width,(ne.zone||re)===re?24:0)[ne.index]:null;return{items:F.props[G]||[],width:Me(F.type,(Q==null?void 0:Q.w)||J.width),layout:F.props.dshLayout===O?O:ce,parent:F,slot:G}}function Pe(u,j){let R=N(u);if(!R)return;let G=z(u);_({type:"replace",destinationIndex:R.index,destinationZone:R.zone||re,data:{...G,props:{...G.props,...j}}})}function We(u,j=re,R){var ee,be;let G=U.components[u];if(!G)return;let F=Oe(j),ne=u.replace(/[^a-zA-Z0-9-]/g,"-").slice(0,23)+"-"+crypto.randomUUID(),J={...G.defaultProps,id:ne};if(F.layout===O){let pe=j===re?24:0,_t=te(F.items,F.width,pe).reduce((Mt,$e)=>Math.max(Mt,$e.y+$e.h+14),pe);J.dshFrame=_e(u,(R==null?void 0:R.width)||F.width,Math.max(0,(ee=R==null?void 0:R.x)!=null?ee:pe),Math.max(0,(be=R==null?void 0:R.y)!=null?be:_t))}Object.values(G.fields||{}).some(W=>W.type==="slot")&&(J.dshLayout=O);let Q=[...F.items,{type:u,props:J}];F.parent?Pe(F.parent.props.id,{[F.slot]:Q}):_({type:"setData",data:{content:Q},recordHistory:!0}),_({type:"setUi",ui:{itemSelector:{zone:j,index:Q.length-1}},recordHistory:!1})}function Ot(){var J,Q;let u=(Q=(J=H.current)==null?void 0:J.querySelector("iframe"))==null?void 0:Q.contentDocument,j=(u==null?void 0:u.querySelector("[data-puck-entry]"))||(u==null?void 0:u.body),R=j==null?void 0:j.getBoundingClientRect(),G=new Map(Array.from((u==null?void 0:u.querySelectorAll("[data-puck-component]"))||[],ee=>[ee.getAttribute("data-puck-component"),ee.getBoundingClientRect()])),F=te(B.content,se,24),ne=B.content.map((ee,be)=>{let W=G.get(ee.props.id),pe=W!=null&&W.width&&(W!=null&&W.height)&&R?oe({x:W.left-R.left,y:W.top-R.top,w:W.width,h:W.height}):F[be];return{...ee,props:{...ee.props,dshFrame:pe}}});_({type:"setData",data:{content:ne,root:{...B.root,props:{...B.root.props,dshLayout:O}}},recordHistory:!0})}let Ae=C&&v&&ge?{...Oe(ge.zone),item:v,index:ge.index,hasSlots:Object.values(((Xe=U.components[v.type])==null?void 0:Xe.fields)||{}).some(u=>u.type==="slot")}:null,ae=v&&((qe=v.props)==null?void 0:qe.id)!=="root"?{id:(Ve=v.props)==null?void 0:Ve.id,type:v.type,title:((Ze=U.components[v.type])==null?void 0:Ze.label)||v.type,name:(Qe=[(Ge=v.props)==null?void 0:Ge.label,(Je=v.props)==null?void 0:Je.title,(Ke=v.props)==null?void 0:Ke.text].find(u=>typeof u=="string"&&u.trim()))==null?void 0:Qe.trim()}:null;function Pt(u){var j;V(u),(j=(u==="components"?g:P).current)==null||j.focus()}function At(){(b||!Be(T.base,h.current))&&!window.confirm(d.replaceDraft)||(_({type:"setData",data:{zones:{},...T.data.puck},recordHistory:!0}),_({type:"setUi",ui:{itemSelector:null},recordHistory:!1}),K(null))}function Rt(){I(""),w()}return(0,i.jsxs)("div",{className:"daw-proto-layout","data-drawer":E||void 0,children:[(0,i.jsxs)("aside",{className:"daw-proto-library","aria-label":d.library,inert:T?"":void 0,children:[(0,i.jsxs)("div",{className:"daw-proto-panel-head",children:[(0,i.jsxs)("div",{className:"daw-proto-tabs",role:"tablist","aria-label":d.library,onKeyDown:u=>{["ArrowLeft","ArrowRight","Home","End"].includes(u.key)&&(u.preventDefault(),Pt(u.key==="Home"?"components":u.key==="End"||f==="components"?"layers":"components"))},children:[["components",d.blocks,g],["layers",d.layers,P]].map(([u,j,R])=>(0,i.jsx)(A.Button,{type:"button",id:M+u,ref:R,role:"tab","aria-selected":f===u,tabIndex:f===u?0:-1,"aria-controls":M+"-panel",onClick:()=>V(u),children:j},u))}),(0,i.jsx)(A.Button,{type:"button",className:"daw-proto-narrow-close","aria-label":d.close,onClick:()=>I(""),children:"\xD7"})]}),(0,i.jsx)("div",{className:"daw-proto-library-body",id:M+"-panel",role:"tabpanel","aria-labelledby":M+f,children:f==="components"?C?(0,i.jsx)(pt,{components:U.components,onInsert:u=>{We(u),I("")}}):(0,i.jsx)(t.Components,{}):(0,i.jsx)(t.Outline,{})})]}),(0,i.jsxs)("section",{className:"daw-proto-stage","aria-label":d.stage,children:[(0,i.jsxs)("div",{className:"daw-proto-stage-tools",inert:T?"":void 0,children:[(0,i.jsx)(A.Button,{type:"button",className:"daw-proto-drawer-toggle","aria-expanded":E==="library",onClick:()=>I(E==="library"?"":"library"),children:d.library}),(0,i.jsx)(A.Button,{type:"button",className:"daw-proto-drawer-toggle","aria-expanded":E==="inspector",onClick:()=>I(E==="inspector"?"":"inspector"),children:d.fields}),C?null:(0,i.jsx)(A.Button,{type:"button",onClick:Ot,children:d.convert}),(0,i.jsx)(A.Button,{type:"button",className:"daw-proto-history","aria-label":d.undo,title:d.undo,disabled:!L.hasPast,onClick:L.back,children:"\u21B6"}),(0,i.jsx)(A.Button,{type:"button",className:"daw-proto-history","aria-label":d.redo,title:d.redo,disabled:!L.hasFuture,onClick:L.forward,children:"\u21B7"})]}),C?(0,i.jsx)("div",{className:"daw-proto-free-stage",inert:T?"":void 0,children:(0,i.jsx)(ht,{Frame:ze,pack:o,data:B,width:s,pageWidth:se,projectComponents:a,labels:d,selectedId:Z,onSelect:u=>_({type:"setUi",ui:{itemSelector:u?N(u):null},recordHistory:!1}),onUpdate:Pe,onInsert:We})}):(0,i.jsx)("div",{className:"daw-proto-native-canvas",ref:H,inert:T?"":void 0,children:e}),T?(0,i.jsx)(dr,{candidate:T,pack:o,projectComponents:a,labels:d,onApply:At,onBack:()=>{_({type:"setUi",ui:{itemSelector:T.selector},recordHistory:!1}),K(null)}}):null,y?(0,i.jsxs)("div",{className:"daw-proto-dock","data-open":c,hidden:!!T,children:[(0,i.jsx)(A.Button,{className:"daw-proto-dock-trigger",type:"button","aria-expanded":c,"aria-controls":l,onClick:Rt,children:(0,i.jsxs)(D.Fragment,{children:[(0,i.jsx)("span",{"aria-hidden":!0,children:"\u2726"}),d.chat,ae?(0,i.jsx)("small",{children:ae.name||ae.title}):null]})}),p?(0,i.jsx)("div",{className:"daw-proto-dock-chat",id:l,hidden:!c,children:y({scope:ae,onClose:m,onPreview:(u,j)=>{I(""),_({type:"setUi",ui:{itemSelector:null},recordHistory:!1}),K({data:u.data,base:j,selector:k.ui.itemSelector})}})}):null]}):null]}),(0,i.jsxs)("aside",{className:"daw-proto-inspector","aria-label":d.fields,inert:T?"":void 0,children:[(0,i.jsxs)("header",{className:"daw-proto-panel-head",children:[(0,i.jsxs)("div",{children:[(0,i.jsx)("strong",{children:d.fields}),(0,i.jsx)("small",{children:(ae==null?void 0:ae.title)||d.page})]}),(0,i.jsx)(A.Button,{type:"button",className:"daw-proto-narrow-close","aria-label":d.close,onClick:()=>I(""),children:"\xD7"})]}),(0,i.jsxs)("div",{className:"daw-proto-inspector-body",children:[Ae?(0,i.jsx)(ut,{selection:Ae,zone:ge.zone||re,width:Ae.width,labels:d,onUpdate:Pe}):null,(0,i.jsx)(t.Fields,{})]})]})]})}function cr({Puck:e,usePuck:t,title:r,width:o,packMeta:a,projectComponents:s,data:d,labels:l,onSave:y,onClose:h,renderChat:b}){let c=l||{},{pack:p,error:w}=Ue(a),[m,k]=q(!1),[v,U]=q(!1),[_,L]=q(!1),[N,z]=q(null),f=$(d),V=$(d),E=$(!1),I=D.useId(),T=c.locale,K=Ie(()=>p?He(p,s,T==="zh"?ir:void 0):null,[p,s,T]),g=Ie(()=>({iframe:({children:C,document:Z})=>(Le(Z,"whales-pack-css",p==null?void 0:p.css),C),headerActions:zt,...t?{puck:lr}:{}}),[p,t]),P=c.save||"\u4FDD\u5B58";function M(C=h){E.current||_&&!window.confirm(c.discard||"\u653E\u5F03\u5C1A\u672A\u4FDD\u5B58\u7684\u4FEE\u6539\uFF1F")||C==null||C()}function H(){U(!0),k(C=>!C)}function B(){k(!1),requestAnimationFrame(()=>{var C,Z;return(Z=(C=document.getElementById(I))==null?void 0:C.previousElementSibling)==null?void 0:Z.focus()})}async function se(C){if(!E.current){E.current=!0,V.current=C,z({busy:!0,message:c.saving||"\u4FDD\u5B58\u4E2D\u2026"});try{await y(C,f.current),f.current=C,L(!Be(V.current,C)),z({message:c.saved||"\u5DF2\u4FDD\u5B58"})}catch(Z){z({error:!0,message:Z.message})}finally{E.current=!1}}}return(0,i.jsxs)("section",{className:"daw-proto-editor","aria-label":r||c.prototype,onKeyDown:C=>{var Z;C.key==="Escape"&&m&&!C.defaultPrevented&&!((Z=C.nativeEvent)!=null&&Z.isComposing)&&(C.stopPropagation(),B())},children:[(0,i.jsx)("style",{children:st}),(0,i.jsxs)("header",{className:"daw-proto-workspace-bar",children:[(0,i.jsx)(A.Button,{type:"button",className:"daw-proto-workspace-back",onClick:()=>M(),children:c.back||"\u2190 \u8FD4\u56DE\u753B\u5E03"}),(0,i.jsxs)("div",{className:"daw-proto-workspace-title",children:[(0,i.jsx)("h2",{children:r||c.prototype||"\u539F\u578B\u5E27"}),(0,i.jsx)("span",{children:(a==null?void 0:a.name)||(p==null?void 0:p.name)})]}),(0,i.jsx)("span",{className:"daw-proto-workspace-status",role:N!=null&&N.error?"alert":"status","data-error":(N==null?void 0:N.error)||void 0,children:N!=null&&N.busy||N!=null&&N.error?N.message:_?c.dirty||"\u672A\u4FDD\u5B58":N==null?void 0:N.message}),(0,i.jsx)(A.Button,{type:"button",className:"daw-proto-workspace-save",disabled:!K||(N==null?void 0:N.busy),onClick:()=>se(V.current),children:P})]}),(0,i.jsx)("div",{className:"daw-proto-workspace-body",children:(0,i.jsx)("div",{className:"daw-proto-workspace-puck",children:K&&typeof e=="function"?(0,i.jsx)(St.Provider,{value:{Puck:e,usePuck:t,pack:p,projectComponents:s,width:o,text:c,chatId:I,renderChat:b,saved:f,dirty:_,chatOpen:m,chatMounted:v,toggleChat:H,closeChat:B},children:(0,i.jsx)(e,{config:K,data:d||{content:[],root:{props:{}}},headerTitle:c.tools||"\u9875\u9762\u7F16\u8F91",dictionary:{...c.dictionary,"header-publish":P},plugins:t?sr:void 0,onPublish:se,onChange:C=>{V.current=C,L(!Be(C,f.current))},overrides:g,iframe:nr,height:"100%"})}):(0,i.jsx)("div",{className:"daw-proto-workspace-state",role:w?"alert":"status",children:w?(c.packFailed||"\u7EC4\u4EF6\u5305\u52A0\u8F7D\u5931\u8D25\uFF1A")+w:c.loading||"\u7EC4\u4EF6\u5305\u52A0\u8F7D\u4E2D\u2026"})})})]})}

return module.exports;
} });
